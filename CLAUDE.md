# Project context for AI coding assistants

## What this is
A Discord slash-command bot assessment: Next.js app, Discord interactions
endpoint, Postgres via Prisma, admin dashboard behind a hand-rolled JWT
session. Deployed on Vercel. Every service used must have a free tier
with no credit card.

## Non-negotiable requirements when touching `app/api/interactions/route.js`
- Every request must be Ed25519-verified against `DISCORD_PUBLIC_KEY`
  before its body is trusted. Never remove or bypass `verifyDiscordRequest`.
- `type: 1` (PING) must always be answered with `{ type: 1 }` before any
  other logic runs.
- Deduplicate on `Interaction.id` (Discord's interaction id), which is
  the Prisma primary key — rely on the unique constraint, don't add a
  separate "seen" cache.
- Never let a downstream failure (mirror webhook, future AI call) throw
  an unhandled error in this route — always catch, log to the DB row,
  and keep the user-facing Discord response intact.
- Stay inside Discord's ~3 second response window. If new logic could be
  slow, use the deferred-reply pattern (`type: 5`, then `editOriginalResponse`)
  rather than making the fast path block.

## Conventions
- Plain JavaScript (no TypeScript) throughout, App Router.
- No UI framework beyond plain CSS in `app/globals.css` — keep the
  dashboard dependency-light.
- Secrets only ever come from `process.env`, sourced from `.env` locally
  and Vercel's environment variable settings in production. Never hardcode
  or log a token/secret/webhook URL in full.
- DB access only through `lib/db.js`'s shared Prisma client.

## Things to leave alone unless asked
- The admin auth approach is intentionally minimal (signed JWT cookie,
  no NextAuth) — there's exactly one role and one login form, so keep it
  that way rather than adding a full auth library.
