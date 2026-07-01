// Everything related to talking to Discord's API and verifying its requests.
import nacl from "tweetnacl";

const DISCORD_API = "https://discord.com/api/v10";

/**
 * Verifies that a request really came from Discord, using Ed25519.
 * Discord signs every interaction POST with your app's public key.
 * This must pass before you trust ANYTHING in the request body.
 *
 * @param {string} rawBody - the exact raw request body text (not parsed JSON)
 * @param {string} signature - the X-Signature-Ed25519 header
 * @param {string} timestamp - the X-Signature-Timestamp header
 * @returns {boolean}
 */
export function verifyDiscordRequest(rawBody, signature, timestamp) {
  const publicKey = process.env.DISCORD_PUBLIC_KEY;
  if (!publicKey || !signature || !timestamp) return false;

  try {
    return nacl.sign.detached.verify(
      Buffer.from(timestamp + rawBody),
      Buffer.from(signature, "hex"),
      Buffer.from(publicKey, "hex")
    );
  } catch {
    // Malformed hex, wrong lengths, etc. -> treat as invalid, never throw.
    return false;
  }
}

/**
 * Edits the original deferred reply once slow work (AI call, etc.) finishes.
 * Used after you've responded to Discord with type: 5 (deferred).
 */
export async function editOriginalResponse(interactionToken, content) {
  const appId = process.env.DISCORD_APPLICATION_ID;
  const url = `${DISCORD_API}/webhooks/${appId}/${interactionToken}/messages/@original`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord edit-original failed: ${res.status} ${text}`);
  }
}

/**
 * Posts a follow-up message (used e.g. for a second, separate confirmation
 * in the channel in addition to the direct reply).
 */
export async function sendFollowupMessage(interactionToken, content) {
  const appId = process.env.DISCORD_APPLICATION_ID;
  const url = `${DISCORD_API}/webhooks/${appId}/${interactionToken}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord follow-up failed: ${res.status} ${text}`);
  }
}

/** Registers (or overwrites) guild-scoped slash commands. Used by the setup script. */
export async function registerGuildCommands(guildId, commands) {
  const appId = process.env.DISCORD_APPLICATION_ID;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const url = `${DISCORD_API}/applications/${appId}/guilds/${guildId}/commands`;
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bot ${botToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Command registration failed: ${res.status} ${text}`);
  }
  return res.json();
}
