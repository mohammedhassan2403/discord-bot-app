# Discord Slash-Command Bot

A web app + bot that reacts to Discord slash commands, logs and acts on
them, mirrors a notification to a second channel, and shows a live
admin dashboard behind login.

## What it does

- `/report <text>` — logs the report, replies in Discord, and mirrors a
  notification to a Slack channel (or a second Discord channel).
  Optionally flags the report if it contains a configurable keyword.
- `/status` — replies with a simple bot health message.
- Every interaction is recorded with its status, whether it was replied
  to, and whether the mirror notification succeeded.
- `/dashboard` (behind login) shows the live command log and lets the
  admin edit the `/report` flagging rule per server, without touching code.
- Handles Discord's signature verification, the PING/PONG handshake,
  deduplication of repeated interactions, and graceful handling of a
  failed mirror call — see **Reliability notes** below.

## Tech stack

Next.js (App Router, JavaScript) · Prisma + Postgres (Neon) · a small
hand-rolled JWT session for admin login · deployed on Vercel.

---

## 1. Run it locally

### Prerequisites
- Node.js 18+
- A free Neon Postgres database (see step 2 below)
- A Discord application/bot (see step 3 below)

### Install
```bash
npm install
```

### Configure environment variables
```bash
cp .env.example .env
```
Fill in every value in `.env` — see **"Where each key comes from"** below
for exactly where to get each one.

### Set up the database
```bash
npx prisma migrate dev --name init
npm run seed-admin
```
`seed-admin` creates your throwaway admin login (from `SEED_ADMIN_EMAIL`
/ `SEED_ADMIN_PASSWORD` in `.env`) and, if `DISCORD_TEST_GUILD_ID` and
`DEFAULT_MIRROR_WEBHOOK_URL` are set, connects your test server so the
dashboard has something to configure.

### Register your slash commands
```bash
npm run register-commands
```
This registers `/report` and `/status` to your one test server
(instant), rather than globally (which can take up to an hour to show up).

### Run the dev server
```bash
npm run dev
```
Visit `http://localhost:3000/login`.

### Point Discord at your app
Discord **cannot** POST to `localhost`. To test the full flow locally,
tunnel your dev server with a tool like `ngrok`:
```bash
ngrok http 3000
```
Take the `https://...ngrok-free.app` URL it gives you, and paste
`https://<that-url>/api/interactions` into the Discord Developer Portal
→ your app → **General Information** → **Interactions Endpoint URL**.
Discord will immediately send a PING — if it says "Saved", the
signature verification and PONG handling are both working.

For your real submission, skip the tunnel and point Discord at your
**deployed** URL instead (see section 3).

---

## 2. Where each key comes from (all free, no card anywhere)

You need to either create your own free accounts for each of these, or
reuse existing ones — nothing here requires payment.

| Variable | Where to get it |
|---|---|
| `DISCORD_APPLICATION_ID` | https://discord.com/developers/applications → your app → **General Information** tab → "Application ID" |
| `DISCORD_PUBLIC_KEY` | Same page → "Public Key" |
| `DISCORD_BOT_TOKEN` | Same app → **Bot** tab → **Reset Token** (or **Copy**) — treat this like a password, never commit it |
| `DISCORD_TEST_GUILD_ID` | In Discord: User Settings → Advanced → enable **Developer Mode**, then right-click your test server's icon → **Copy Server ID** |
| `DATABASE_URL` | https://neon.tech → sign up free (no card) → New Project → copy the connection string shown (starts with `postgresql://`) |
| `SESSION_SECRET` | Generate your own random string: `openssl rand -hex 32` (or any long random string) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Make these up yourself — this becomes your dashboard login |
| `DEFAULT_MIRROR_WEBHOOK_URL` | Either: **Slack** → https://api.slack.com/apps → Create New App → From Scratch → pick/create a free workspace → **Incoming Webhooks** → activate → **Add New Webhook to Workspace** → copy the URL. **Or Discord**: create a second channel in your server → channel Settings → Integrations → Webhooks → **New Webhook** → copy URL |

### Creating the Discord app itself (if you haven't yet)
1. https://discord.com/developers/applications → **New Application**, name it anything.
2. **Bot** tab → **Add Bot**.
3. **OAuth2 → URL Generator** → check scopes `bot` and `applications.commands` →
   permission `Send Messages` → copy the generated URL → open it → add
   the bot to your test server (make a free personal server first if
   you don't have one).
4. Leave **Interactions Endpoint URL** blank until your app is either
   tunneled (local testing) or deployed (real submission) — Discord
   verifies it immediately and rejects a URL that isn't live yet.

---

## 3. Deploy it for real (Vercel, free, no card)

1. Push this repo to GitHub.
2. Go to https://vercel.com → sign in with GitHub → **Add New Project** → import this repo.
3. In **Environment Variables**, paste in every value from your local `.env` (same names).
4. Deploy. You'll get a URL like `https://your-app.vercel.app`.
5. Run the one-time setup commands against your **production** database
   (either run them locally pointed at the same `DATABASE_URL`, or via
   Vercel's CLI):
   ```bash
   npx prisma migrate deploy
   npm run seed-admin
   npm run register-commands
   ```
6. In the Discord Developer Portal, set **Interactions Endpoint URL** to:
   ```
   https://your-app.vercel.app/api/interactions
   ```
   Discord sends a PING immediately — it should say "Saved."
7. In your test Discord server, run `/report test message` and `/status`.
   Confirm: Discord replies, the row appears at `/dashboard`, and the
   mirror notification shows up in Slack/the second channel.

---

## 4. Reliability notes (how the quality bar is met)

- **Signature verification**: every request to `/api/interactions` is
  verified with `tweetnacl` against `DISCORD_PUBLIC_KEY` before any of
  its contents are trusted. Invalid signatures get a `401` and nothing
  is processed. See `lib/discord.js` → `verifyDiscordRequest`.
- **PING/PONG**: handled first, before any database or business logic.
- **Deduplication**: `Interaction.id` (Discord's own interaction id) is
  the primary key. A repeat delivery fails the insert with a unique
  constraint error, which is caught and treated as "already handled"
  instead of reprocessing. See `app/api/interactions/route.js` →
  `handleCommand`.
- **3-second window**: the fast path (log → build reply → respond)
  comfortably fits. For genuinely slow work (e.g. the AI stretch goal),
  the pattern is: respond immediately with a deferred acknowledgment,
  do the slow work, then `PATCH` the original message — see the
  commented example at the bottom of `route.js` and `editOriginalResponse`
  in `lib/discord.js`.
- **Never silently lose an interaction**: the DB row is written *before*
  any external call, and updated with the final status/error afterward.
  The mirror call is wrapped in `withRetry` (one retry after 500ms) and
  any failure is caught and recorded on the interaction row (visible on
  the dashboard as "mirror failed") rather than thrown or ignored.
- **No secrets exposed**: bot token, public key, and webhook URLs live
  only in environment variables (Vercel dashboard) and the database —
  never in the repo, never sent to the browser, never logged in full.

---

## 5. Project structure

```
app/
  api/interactions/route.js   Discord POSTs here — the core endpoint
  api/login/route.js          admin login
  api/logout/route.js         admin logout
  api/config/route.js         saves per-guild command config
  dashboard/page.js           the protected dashboard UI
  login/page.js                login form
lib/
  discord.js                  signature verification + Discord API calls
  db.js                       Prisma client
  mirror.js                   Slack/Discord webhook sender + retry
  auth.js                     session cookie helpers
prisma/schema.prisma          database schema
scripts/register-commands.js  one-time slash command registration
scripts/seed-admin.js         one-time admin user + test guild setup
middleware.js                 protects /dashboard routes
```
