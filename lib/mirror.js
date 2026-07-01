// Sends a copy of the interaction to a second channel — a Slack Incoming
// Webhook or a second Discord channel's webhook. Both accept a simple JSON
// POST, so one function handles either, based on which env var is set.

/**
 * @param {string} webhookUrl - a Slack Incoming Webhook URL, or a Discord
 *   channel webhook URL (https://discord.com/api/webhooks/...)
 * @param {string} text - the message to mirror
 */
export async function sendMirrorNotification(webhookUrl, text) {
  if (!webhookUrl) {
    throw new Error("No mirror webhook URL configured");
  }

  const isDiscordWebhook = webhookUrl.includes("discord.com/api/webhooks");
  const body = isDiscordWebhook ? { content: text } : { text };

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Mirror webhook failed: ${res.status} ${errText}`);
  }
}

/**
 * Retries a function a couple of times with a short delay, so a briefly-down
 * downstream (Slack hiccup, network blip) doesn't get treated as a hard failure.
 */
export async function withRetry(fn, attempts = 2, delayMs = 500) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}
