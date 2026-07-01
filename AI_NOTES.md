# AI Notes

> Fill this in honestly based on your own build process — this is a
> starting template, not a finished submission. The reviewers read this
> section closely, especially the "hardest bug" part.

## Tools used
- e.g. Claude (Sonnet), used for scaffolding the interactions endpoint,
  Prisma schema, and dashboard UI. I wrote/adjusted: ___.

## Key decisions I made myself
1. **Auth approach** — chose a hand-rolled signed JWT cookie instead of
   NextAuth, because there's exactly one role (admin) and one login
   form; a full auth library felt like unnecessary surface area.
2. **Dedup strategy** — used Discord's own interaction id as the Prisma
   primary key rather than a separate "seen interactions" table, so
   deduplication falls out of the database's unique constraint for free.
3. *(add your own — e.g. why Neon vs Supabase, why Vercel vs Render,
   how you structured the mirror-failure handling)*

## The hardest bug or wrong turn
*(Be specific: what did the AI suggest that was wrong, how did you
notice, how did you fix it? e.g. "The first version fired the mirror
webhook without awaiting it before returning the response — worked
locally with `next dev`, but on Vercel's serverless runtime the function
froze right after the response was sent, so the mirror call sometimes
never actually ran. Noticed it because the dashboard showed 'pending'
forever on some rows. Fixed by awaiting the mirror call before
returning, since it's a single fast webhook POST and still comfortably
fits the 3-second window.")*

## What I'd improve with more time
- e.g. real background job queue instead of awaiting the mirror call inline
- multi-server support with per-guild OAuth connect flow from the dashboard
- the AI triage stretch goal (Groq/Gemini call on `/report` text)
- structured logging / a visible retry history in the dashboard

## Example prompt/transcript excerpt (optional)
*(one short excerpt, not a full log, if it's illuminating)*
