# Kalima (كليمة)

AI-powered platform for learning and practicing spoken Arabic through voice-first lessons, interactive AI conversation partners, pronunciation feedback, and dialect customization.

## Features

- **Google OAuth & Onboarding**: PKCE OAuth via Supabase SSR (`@supabase/ssr`), first-time profile setup (display name, proficiency level, preferred Arabic dialect, learning goals), and `/settings` preferences management.
- **Curricula & Syllabus Review**: Browse, search, filter, and enroll in structured curricula (`/curricula`), inspect lesson-by-lesson scores and attempts (`/curricula/[curriculumId]`), and review completed lessons.
- **Voice-First Lesson Practice (`/learn`)**: Displays Arabic phrases with English meanings and transliteration, Arabic audio playback (`window.speechSynthesis` + OpenAI TTS fallback via `/api/tts`), multi-turn AI tutor replies (`translation`, `teaching` actions, starter prompts), and Arabic-aware pronunciation scoring.
- **Interactive Unauthenticated Demo (`/demo`) & Waitlist (`/api/waitlist`)**: Try starter Arabic phrases, voice recording with self-playback preview, and simulated tutor feedback without signing in (`/api/demo`), or join the beta waitlist from the landing page.
- **Progress Dashboard (`/dashboard`)**: Displays streaks, recent completed lessons, and curriculum completion bars via Supabase Postgres RPCs.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4
- **Auth & Database**: Supabase (Google OAuth, Postgres, RLS, RPCs, CLI migrations)
- **AI & Speech**: Google Gemini Flash (free tier LLM), Groq Whisper (`whisper-large-v3-turbo` STT), optional OpenAI fallback, Web Speech API (`SpeechRecognition` & `SpeechSynthesis`), `MediaRecorder`
- **Testing & CI**: Jest (`ts-jest`), Playwright (`@playwright/test`), ESLint, TypeScript (`tsc --noEmit`), GitHub Actions

## Quick Start

1. **Install dependencies** (in Windows PowerShell use `npm.cmd` / `npx.cmd` if `.ps1` execution policy is restricted):

   ```bash
   npm install
   ```

2. **Configure environment variables**:

   Copy [.env.example](.env.example) to `.env.local` and fill in your credentials:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   NEXT_PUBLIC_AI_MODE=mock
   AI_DAILY_TURN_LIMIT=15
   GEMINI_API_KEY=your-google-ai-studio-key
   GROQ_API_KEY=your-groq-api-key
   ```

   - Keep `NEXT_PUBLIC_AI_MODE=mock` for offline local testing without external API calls.
   - Switch to `NEXT_PUBLIC_AI_MODE=real` with free `GEMINI_API_KEY` and `GROQ_API_KEY` (no card required) — or optional `OPENAI_API_KEY` — for live chat and Arabic voice transcription.

3. **Database schema & migrations**:

   Database migrations live under `supabase/migrations/` (and full schema/RPC reference is in [Consolidated SQL Scripts.txt](Consolidated%20SQL%20Scripts.txt)):

   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   npx supabase db push --remote
   ```

   Ensure your Supabase Auth **Redirect URLs** include `http://localhost:3000/auth/callback` (and your production `/auth/callback` URL). Avoid running `npx supabase config push` without first reconciling [supabase/config.jsonc](supabase/config.jsonc) against your remote Auth/OAuth settings.

4. **Run the development server**:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Run strict production build (`next build`) |
| `npm run start` | Serve production build (`next start`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm test` | Run Jest unit tests (`lib/**/*.test.ts`) |
| `npm run test:e2e` | Run Playwright E2E suite against isolated `.next-e2e` + local mock Supabase (`npx playwright install chromium` required once) |
| `npm run test:e2e:ui` | Launch Playwright interactive test runner UI |
| `npx tsc --noEmit` | Run TypeScript type check |

## Documentation

- [docs/PROJECT.md](docs/PROJECT.md) — Architecture, flows, data model, deployment notes, and versioned changelog
- [docs/Structure.md](docs/Structure.md) — Repository directory and file reference
- [Consolidated SQL Scripts.txt](Consolidated%20SQL%20Scripts.txt) — Consolidated Postgres schema, RLS policies, grants, and RPC definitions
