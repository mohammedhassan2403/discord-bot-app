// This is the single URL Discord POSTs to for every slash command, button
// click, and modal submit. It must: verify the request is really from
// Discord, answer PING with PONG, avoid double-processing a repeated
// interaction, respond within Discord's ~3 second window, and never lose
// a command even if the mirror channel or an external call is briefly down.
import { prisma } from "@/lib/db";
import { verifyDiscordRequest, editOriginalResponse } from "@/lib/discord";
import { sendMirrorNotification, withRetry } from "@/lib/mirror";

export const dynamic = "force-dynamic"; // never cache this route

const InteractionType = {
  PING: 1,
  APPLICATION_COMMAND: 2,
  MESSAGE_COMPONENT: 3,
  MODAL_SUBMIT: 5,
};

const InteractionResponseType = {
  PONG: 1,
  CHANNEL_MESSAGE_WITH_SOURCE: 4,
  DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE: 5,
};

export async function POST(req) {
  // We need the RAW body text (not parsed JSON) to verify the signature —
  // Discord signs the exact bytes it sent.
  const rawBody = await req.text();
  const signature = req.headers.get("x-signature-ed25519");
  const timestamp = req.headers.get("x-signature-timestamp");

  const isValid = verifyDiscordRequest(rawBody, signature, timestamp);
  if (!isValid) {
    // Discord (and our own tests) deliberately send bad signatures to make
    // sure we actually reject them. 401, no further processing.
    return new Response("invalid request signature", { status: 401 });
  }

  const body = JSON.parse(rawBody);

  // 1. The PING/PONG handshake — required before Discord will even save
  // this URL as your Interactions Endpoint.
  if (body.type === InteractionType.PING) {
    return Response.json({ type: InteractionResponseType.PONG });
  }

  if (body.type === InteractionType.APPLICATION_COMMAND) {
    return handleCommand(body);
  }

  // Buttons / modals (stretch goal) land here if you extend this route.
  return new Response("interaction type not handled", { status: 400 });
}

async function handleCommand(body) {
  const interactionId = body.id;
  const commandName = body.data?.name ?? "unknown";
  const guildId = body.guild_id ?? "dm";
  const channelId = body.channel_id ?? null;
  const user = body.member?.user ?? body.user ?? {};
  const options = body.data?.options ?? [];

  // --- Dedup: Discord (or a retry, or a replay) may deliver the same
  // interaction id more than once. The id is our primary key, so a repeat
  // insert throws a unique-constraint error, which we catch and treat as
  // "already handled" instead of doing the work twice.
  let record;
  try {
    record = await prisma.interaction.create({
      data: {
        id: interactionId,
        guildId,
        channelId,
        userId: user.id ?? "unknown",
        username: user.username ?? null,
        commandName,
        optionsJson: options,
        status: "received",
      },
    });
  } catch (err) {
    if (err.code === "P2002") {
      // Unique constraint on `id` -> we've seen this interaction before.
      const existing = await prisma.interaction.findUnique({ where: { id: interactionId } });
      if (existing?.responseSent && existing.responseText) {
        return Response.json({
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: { content: existing.responseText },
        });
      }
      // Already being processed elsewhere or response wasn't stored —
      // acknowledge quietly rather than reprocessing.
      return Response.json({ type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE });
    }
    console.error("Failed to record interaction:", err);
    // We couldn't even log it — still must answer Discord within 3s.
    return Response.json({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: { content: "Something went wrong recording that command. Please try again." },
    });
  }

  // --- Look up per-guild config for this command (stretch goal: configurable rules).
  const config = await prisma.commandConfig.findUnique({
    where: { guildId_commandName: { guildId, commandName } },
  }).catch(() => null);

  // --- Apply a simple rule and build the reply text.
  const responseText = buildResponseText(commandName, options, config);

  // --- Reply to Discord immediately (fast path). If your logic were slow
  // (e.g. an AI call), you'd return DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE
  // here instead, then call editOriginalResponse() below after the slow
  // work finishes — see README for the deferred-reply pattern.
  const discordResponse = Response.json({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: { content: responseText },
  });

  // Mark as responded before we do anything else, so even if the mirror
  // step fails below, we know for certain the user already got their answer.
  await prisma.interaction.update({
    where: { id: interactionId },
    data: { status: "processed", responseText, responseSent: true },
  });

  // --- Mirror to the second channel. We AWAIT this (rather than firing
  // it and returning immediately) because on serverless hosts (Vercel,
  // Netlify) the function is frozen the moment a response is returned —
  // any "background" work after that point may simply never run. Since
  // the mirror call is a single fast webhook POST, awaiting it still
  // comfortably fits inside Discord's 3-second window. It's wrapped so a
  // failure here is caught and recorded, never thrown back to the user
  // (who has already received their reply above).
  await mirrorInBackground(interactionId, guildId, commandName, user.username, responseText);

  return discordResponse;
}

function buildResponseText(commandName, options, config) {
  if (commandName === "status") {
    return "✅ Bot is online and processing commands.";
  }

  if (commandName === "report") {
    const text = options.find((o) => o.name === "text")?.value ?? "(no text provided)";
    const rule = config?.ruleJson ?? {};
    const flagKeyword = rule.flagKeyword;
    const flagLabel = rule.flagLabel ?? "Flagged";
    const isFlagged = flagKeyword && text.toLowerCase().includes(String(flagKeyword).toLowerCase());
    return isFlagged
      ? `📩 Report received: "${text}" — ${flagLabel}`
      : `📩 Report received: "${text}"`;
  }

  return `Command /${commandName} received.`;
}

async function mirrorInBackground(interactionId, guildId, commandName, username, responseText) {
  try {
    const guild = await prisma.connectedGuild.findUnique({ where: { guildId } });
    const webhookUrl = guild?.mirrorWebhookUrl || process.env.DEFAULT_MIRROR_WEBHOOK_URL;

    if (!webhookUrl) {
      await prisma.interaction.update({
        where: { id: interactionId },
        data: { mirrorSent: false, mirrorError: "No mirror webhook configured for this guild" },
      });
      return;
    }

    const text = `New /${commandName} from ${username ?? "unknown"} in guild ${guildId}: ${responseText}`;
    await withRetry(() => sendMirrorNotification(webhookUrl, text), 2, 500);

    await prisma.interaction.update({
      where: { id: interactionId },
      data: { mirrorSent: true, mirrorError: null },
    });
  } catch (err) {
    console.error("Mirror notification failed after retries:", err.message);
    await prisma.interaction.update({
      where: { id: interactionId },
      data: { mirrorSent: false, mirrorError: String(err.message).slice(0, 500) },
    }).catch(() => {});
  }
}

// Example of the deferred-reply pattern for slow work (kept here for
// reference / the AI stretch goal — not called by the fast path above):
//
// async function handleSlowCommand(body) {
//   // 1. Immediately tell Discord "we're working on it":
//   //    return Response.json({ type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE })
//   // 2. Do the slow work (e.g. call an LLM) in the background.
//   // 3. Call editOriginalResponse(body.token, finalText) once it's ready.
// }
