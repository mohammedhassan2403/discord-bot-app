# AI Notes

## Tools used
I used Claude (Anthropic) throughout the entire build — from initial project scaffolding
(Next.js app structure, Prisma schema, the Discord interactions endpoint, auth, and
dashboard UI) through to deployment. I don't have a strong background in Next.js/Prisma,
so I worked interactively: Claude generated the code and I applied it step by step in
VS Code, running each command myself and reporting back exact terminal output, error
messages, and screenshots so we could debug together in real time. Roughly 90% of the
code was AI-written; my contribution was directing the process, testing every step live,
catching when something didn't behave as expected, and making the account/service setup
decisions (Discord app config, Neon project, Slack webhook, Vercel environment variables).

## Key decisions I made myself
1. **Slack over a second Discord channel for the mirror notification** — chose Slack's
   Incoming Webhooks because it was quick to set up and gave a clean, separate place to
   verify the mirror step worked independently of the main Discord flow.
2. **Vercel over Render for hosting** — picked Vercel for its tight Next.js integration
   and one-click GitHub import, prioritizing getting to a live URL fast.
3. **Kept the same Neon database for local dev and production** rather than provisioning
   a separate one, since this is a single-admin assessment project and it simplified
   testing — I could see local test data and Discord Deploy the same tables live.

## The hardest bug or wrong turn
The trickiest issue was a silent login bug: after signing in on the deployed app, the
login request returned a successful 200 response, but visiting `/dashboard` kept
redirecting back to `/login` every time — no error was shown anywhere, which made it
confusing at first.

The root cause: the session cookie was signed using the `jsonwebtoken` library inside
the login API route, but `middleware.js` (which checks that cookie on every `/dashboard`
request) runs on Next.js's Edge runtime, and `jsonwebtoken` depends on Node.js APIs that
don't exist there. So the cookie was being created correctly, but every verification
attempt in middleware was silently failing, and it just fell back to the login redirect
every time.

I noticed it because the terminal log clearly showed `POST /api/login 200` (proving
login itself worked) immediately followed by the browser still landing back on the
login page — a mismatch that pointed to the verification step, not the login step,
being the problem.

The fix was switching both the login route and the middleware to use `jose` instead of
`jsonwebtoken`, since `jose` is Edge-runtime compatible. A second, similar deploy-only
issue came up right after: the Vercel build failed with "Failed to collect page data for
/api/config" because Prisma's generated client wasn't available during the build step.
That was fixed by adding a `"postinstall": "prisma generate"` script to `package.json`
so Vercel regenerates the Prisma client automatically after every install.

## What I'd improve with more time
- Multi-server support, so each connected Discord server has isolated config instead of
  a single test server.
- The AI triage stretch goal — running `/report` text through an LLM (Groq/Gemini) to
  auto-tag or summarize reports, shown in both the reply and the dashboard.
- A visible retry/failure history in the dashboard rather than just a pass/fail pill,
  so a briefly-down mirror webhook is easier to audit after the fact.
- Interactive components (buttons/modals) as a second interaction type, per the stretch
  goals.

## Example prompt/transcript excerpt
> "after this localhost:3000/dashboard this is taking me to login page only"

This one line was the trigger that led to diagnosing the Edge-runtime/jsonwebtoken
mismatch above — a good example of how a plain, honest description of unexpected
behavior (rather than a guess at the cause) was enough to trace the actual bug.