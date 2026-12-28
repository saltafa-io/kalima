# Kalima (كليمة)

AI-powered platform for learning and practicing spoken Arabic through voice-first lessons, interactive AI conversation partners, pronunciation feedback, and dialect customization.

## Features

- **Google OAuth & Onboarding**: PKCE OAuth via Supabase SSR (`@supabase/ssr`), GCC-focused setup (`visitor | expat` track, GCC country & midnight streak timezone, `gulf` / `omani` / `msa` / `egyptian` / `levantine` dialect, proficiency level, learning goals), and `/settings` preferences management.
- **Curricula & Syllabus Review**: Browse via a single scrollable GCC focus row (`All Tracks`, `Visitor`, `Expat`, `Omani`, `Gulf`, `Signs & Menus`) with collapsible `Filters` (`Level`, `Search`, `Sort`), enroll in structured starter tracks (`/curricula`), inspect lesson-by-lesson scores (`/curricula/[curriculumId]`), and review completed lessons.
- **Build & Roleplay (`/practice`)**: Snap **10** reusable GCC/Omani Lego-block sentence frames (`50` combinations) with a live **`Gulf ↔ Omani`** swap (`أبغي ↔ بغيت`, `وين ↔ هين`, `وايد ↔ واجد`, `الحين ↔ تو`) and optional **Auto-hear** into original sentences (`$0` AI cost), then jump into **9** real-life **3-step Roleplay Missions** (Muscat Café, Dubai Careem/Taxi, Muttrah Souq, Home AC & Security, GCC Office, Airport & Immigration, Pharmacy & Clinic, Restaurant & Dinner, Friends & Weekend Majlis) covering all **6** distinct voice personas (`noura`, `fahad`, `sultan`, `abdullah`, `lulwa`, `aisha`), pre-cached opener clips (`lesson-audio/missions/*.wav`), tap-to-peek English on openers, tappable chunk breakdown pills (free browser TTS), listenable hints, and Supabase-persisted completions (`user_mission_progress`).
- **Listening Quiz (`/listen`)**: Ear-first 10-clip audio quiz powered by all 76 active GCC/Omani/Office/Signs phrases (zero AI calls, zero daily quota) with track filters (`All GCC`, `Visitor`, `Omani`, `Expat`, `Gulf`, `Office`, `Signs & Menus`), **`0.75×` slow replay**, **Autoplay** toggle (iOS Safari-safe), desktop keyboard shortcuts (`1–4`, `R`, `Enter`), Arabic hint peek, cultural notes, direct `Practice in Lesson` links, **`?mode=warmup`** 3-clip daily warmup handoff, and cross-device spaced-review tracking (`user_listening_reviews` via `/api/listen/attempt`).
- **Comprehension-First Lesson Practice (`/learn`)**: Toggle between zero-quota **Flashcards** (*Hear → Guess → Flip* across every phrase in the lesson) and **AI Practice** — large mobile-first typography, a compact single-row persistent **Harakat / EN / Pronunciation** toggle (`kalima.prefs.v1`), cultural usage notes, single-speaker coordinated Arabic speech playback with **`0.75×` slow mode** (`audio_url` → `/api/tts` Groq Orpheus / Gemini Native TTS → browser `SpeechSynthesis` fallback), live recording timer + `250ms` chunk flushing + short-clip guard + thumb-zone **Send Voice** button, container magic-byte detection on voice uploads, persisted multi-turn AI tutor replies with **tappable literal chunk breakdown**, **tap-to-peek English**, **listenable `I'm stuck` reply hints**, calm **`Understood!`** communication status (with pronunciation score collapsed inside **Details**), natural full-page chat scroll, and daily quota tracking.
- **PWA & Offline Audio Cache**: Installable home-screen web app (`app/manifest.ts` with quick app-icon shortcuts, `public/icons/*`, `public/offline.html`) with a zero-dependency service worker (`public/sw.js`) that caches public `lesson-audio` WAVs (`56` seeded lesson phrases with `20` Phase F clips ready to seed + `10` presets + `9` mission openers) while keeping auth, AI, and quota endpoints strictly network-only. Includes an on-demand **Offline Audio Cache** card on `/listen` and `/dashboard` with download progress and an Android/iOS install tip.
- **Live 3-Theme Mobile-First Shell**: Sticky top header (compact palette picker on mobile so `كليمة Kalima` never clips) + 5-tab mobile bottom bar (`Today`, `Tracks`, `Listen`, `Practice`, `Profile`) with a live theme switcher (`Warm Editorial`, `Night Studio`, `Crisp Utility`) persisted in `localStorage`.
- **Interactive Landing Deck & Public Demo (`/`, `/demo`)**: Try interactive GCC, Omani, Expat, and Workplace phrases right on `/` with pre-cached CDN audio (`presets/<id>.wav`), `0.75×` slow mode, and a live **`Gulf ↔ Omani`** swap preview — or open `/demo` for comprehension-first multi-turn simulated voice/text tutor feedback without signing in, or join the beta waitlist (`/api/waitlist`).
- **Progress Dashboard (`/dashboard`)**: Displays a **Start 3-Min Warmup** primary CTA (3 due/quick listening clips → roleplay mission), GCC local-timezone streaks with a **7-day activity strip** (lessons + `/listen` reviews + missions), **Today's Queue** (missed/due `/listen` phrases deep-linking to `/listen?mode=review` + unfinished roleplay missions deep-linking to `/practice?tab=missions&mission=<id>`), recent completed lessons formatted with `Intl.DateTimeFormat`, curriculum completion bars via Supabase Postgres RPCs, and the **Offline Audio Cache** card.
- **Beta Measurement**: Vercel Web Analytics (`@vercel/analytics/next`, skipped in `mock` mode) plus locked-down Supabase funnel events (`user_events` via authenticated `POST /api/events` for warmup, listening, mission, flashcard, and offline-cache milestones).

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4
- **Auth & Database**: Supabase (Google OAuth, Postgres, RLS, RPCs, CLI migrations)
- **AI & Speech**: Google Gemini (`gemini-flash-lite-latest` with `gemini-3.5-flash-lite` + Groq `qwen/qwen3.8-27b` / `openai/gpt-oss-120b` / `openai/gpt-oss-20b` timeout/outage failover for structured JSON replies), Groq Whisper (`whisper-large-v3-turbo` STT when audio is uploaded on `/learn`), Groq Orpheus Arabic (`canopylabs/orpheus-arabic-saudi`) & Gemini Native TTS (`lesson-audio` pre-cached CDN + `/api/tts`), optional OpenAI fallback, Web Speech API (`SpeechRecognition` & `SpeechSynthesis`), `MediaRecorder`
- **Testing, Analytics & CI**: Jest (`ts-jest`), Playwright (`@playwright/test`), ESLint, TypeScript (`tsc --noEmit`), Vercel Web Analytics (`@vercel/analytics/next`), GitHub Actions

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
   GEMINI_MODEL=gemini-flash-lite-latest
   GROQ_API_KEY=your-groq-api-key
   GROQ_STT_MODEL=whisper-large-v3-turbo
   # Server-only: required in production for consume_ai_quota_for_user & locally for audio seeding
   # SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   ```

   - Keep `NEXT_PUBLIC_AI_MODE=mock` for offline local testing without external API calls.
   - Switch to `NEXT_PUBLIC_AI_MODE=real` with free `GEMINI_API_KEY` and `GROQ_API_KEY` (no card required) — or optional `OPENAI_API_KEY` — for live chat (`Gemini`), neural Arabic speech playback (`Groq` Orpheus Arabic / `Gemini` Native TTS via `/api/tts` & `/api/tts/preset`), and Arabic voice transcription (`Groq` `whisper-large-v3-turbo` on `/learn` voice uploads; `/demo` stays simulated). Set `SUPABASE_SERVICE_ROLE_KEY` in production (for service-role quota RPCs) and locally when running `node scripts/seed-gcc-audio.mjs --verify-whisper`.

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
