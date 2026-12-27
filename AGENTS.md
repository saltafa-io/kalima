# Kalima — Repository Guidelines

## Documentation Sync (Required on Every Change)

Before finishing any code, schema, env, audio-catalog, or deployment change, audit and update every affected doc in the same commit:

- `README.md`: user-facing features, scripts, setup, and env vars.
- `docs/Structure.md`: added/removed/renamed files and changed module responsibilities.
- `docs/PROJECT.md`:
  - Data model, client/server flows, TTS/AI provider behavior, and roadmap status.
  - **Testing & Quality Gates** (exact Jest suite count and Playwright spec list).
  - **Deployment Configuration (Vercel)** (latest verified deployment ID and commit SHA once deployed).
  - **Changelog** entry with files changed, reason, and a `Notes:` line summarizing verification results.
- `.env.example`: any newly introduced or changed default environment variables.
- `Consolidated SQL Scripts.txt`: any migration added under `supabase/migrations/`.

Always verify exact field names, counts, and byte sizes directly from source files or command output before writing them into docs — never estimate or rely on memory. For pure doc edits, `git diff --stat` is sufficient (skip rebuilding/E2E unless code changed).

## Product & UX North Star

- Prioritize **fast Arabic speaking and listening comprehension** over pronunciation grading (calm `Understood!` status with scores tucked under **Details**, tap-to-peek translations, chunk breakdowns, audio-first drills, reusable sentence frames).
- Design **mobile-first** (`390×844`): keep top headers single-line without clipping, avoid nested inner scroll traps on chat views, release `MediaStream` tracks on stop, and preserve synchronous tap-gesture audio playback for iOS Safari.

## Repo Conventions & Verification

- **Database & Security**: `anon`/`PUBLIC` intentionally have zero table/RPC grants (`20261208002000`) — never add unauthenticated table/RPC access or anon-key keep-alive queries. When adding Supabase queries used by `/learn`, `/listen`, or `/practice`, prefer flat queries + `.in(...)` over PostgREST `!inner` joins because `e2e/support/mockSupabaseServer.mjs` does not support `!inner`.
- **Secrets**: Never print secret values from `.env.local` or `supabase projects api-keys`.
- **Windows PowerShell 5.1**: Use `npm.cmd` / `npx.cmd`, chain with `;` and check `$LASTEXITCODE` (no `&&` / `||`), and put complex Node one-offs in scratch `.mjs` files instead of inline `node -e`.
- **Quality Gates (code changes)**: `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, and `npm.cmd run test:e2e`.
