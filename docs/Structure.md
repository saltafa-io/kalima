# Kalima — Project Structure

This document provides a detailed breakdown of the key files and directories in the Kalima project.

## Project File Structure

```txt
kalima/
├── AGENTS.md                       # Workspace rules: doc-sync checklist, comprehension-first UX & repo conventions.
├── .github/workflows/
│   ├── ci.yml                      # GitHub Actions CI (tsc, lint, Jest, Next build, Playwright E2E).
│   └── supabase-keepalive.yml      # Twice-weekly scheduled PostgREST read (service-role secrets) preventing Free Tier pause.
├── middleware.ts                   # Root Next.js middleware for Supabase session refresh (skips redundant getUser() via middlewareAuth.ts).
├── next.config.ts                  # Single Next.js configuration (strict TS build + NEXT_DIST_DIR override).
├── jest.config.js                  # Jest unit test configuration (ts-jest + @/ alias).
├── playwright.config.ts            # Playwright E2E configuration (Chromium fake mic + local mock stack).
├── .env.example                    # Template documenting required environment variables.
├── Consolidated SQL Scripts.txt    # Supabase table schemas, RLS policies, grants, and dashboard RPCs.
├── supabase/
│   ├── config.jsonc                # Linked Supabase CLI project configuration.
│   └── migrations/
│       ├── 20261207232200_add_dialect_fix_activity_stats_and_harden_rls.sql
│       ├── 20261208002000_harden_grants_auth_errors_and_drop_pg_graphql.sql
│       ├── 20261208013000_create_beta_waitlist.sql
│       ├── 20261209180000_add_conversation_history_and_quotas.sql
│       ├── 20261210000000_add_omani_gcc_tracks_and_audio.sql
│       ├── 20261228020000_create_user_mission_progress.sql
│       ├── 20261228030000_create_user_listening_reviews.sql
│       ├── 20261228064738_phase_f_content_and_user_events.sql
│       └── 20261228091040_revoke_legacy_consume_ai_quota_authenticated.sql
├── scripts/
│   └── seed-gcc-audio.mjs          # Standalone CLI seeding active lesson-audio, presets, and multi-voice mission openers.
├── public/
│   ├── sw.js                       # Zero-dependency service worker (cache-first lesson-audio WAVs + /splash/*, network-only APIs/auth).
│   ├── offline.html                # Self-contained Warm Editorial offline fallback page.
│   ├── splash/                     # 10 branded Warm Editorial iOS apple-touch-startup-image PNGs (SE through 16 Pro Max).
│   └── icons/                      # Brand PNG icons (192, 512, maskable-512, apple-touch-icon 180).
├── e2e/
│   ├── support/
│   │   ├── mockSupabaseServer.mjs  # Local stateful Auth + PostgREST + RPC HTTP mock for E2E runs.
│   │   ├── startE2eStack.mjs       # Builds .next-e2e and launches Next.js + mock Supabase cleanly.
│   │   └── testHelpers.ts          # Mock reset, /auth/callback login, TTS stub, and audio helpers.
│   ├── landing-and-auth.spec.ts    # Landing phrase deck, theme switcher, Join Beta modal, auth guards & errors.
│   ├── demo.spec.ts                # Public /demo GCC/Omani scenarios, multi-turn chat, TTS, and mic capture.
│   ├── onboarding-and-settings.spec.ts # First-time GCC/Omani onboarding, skip flow, dialect/timezone/goals.
│   ├── curricula-and-learn.spec.ts # Curriculum filter/enroll, Understood!/Details, chunks, tap-to-peek English, hints & completion.
│   ├── listen-quiz.spec.ts         # Authenticated /listen 10-clip ear-training quiz, mobile 5th tab & overflow check.
│   ├── practice.spec.ts            # Sentence Builder Gulf/Omani swap, /practice roleplay mission & DB persistence.
│   ├── phase-c.spec.ts             # PWA manifest/SW/icons, POST /api/demo 400, 390px Build tab, and Today's Queue review flow.
│   ├── phase-d-ux.spec.ts          # 3-Min Warmup flow, manifest shortcuts, persistent Harakat pref, opener English & chunk pills.
│   ├── wave-1-ux.spec.ts           # /listen hydration check, branded 404, /curricula collapsible Filters, /demo reply scroll.
│   ├── wave-2-and-phase-e.spec.ts  # OpenGraph PNG, 7-day strip, 9 missions (Lulwa), 10 builder frames & /learn Flashcards.
│   └── navigation-and-signout.spec.ts # Sticky top bar, mobile bottom tab bar (390px) & sign-out flow.
├── app/
│   ├── auth/
│   │   ├── callback/route.ts       # OAuth PKCE code exchange preserving request host origin.
│   │   ├── AuthClient.tsx          # Google OAuth UI and error banner client component.
│   │   └── page.tsx                # Server component forwarding OAuth ?error= to AuthClient.
│   ├── curricula/
│   │   ├── [curriculumId]/
│   │   │   ├── CurriculumDetailClient.tsx # Client syllabus & lesson review view.
│   │   │   └── page.tsx            # Server component fetching curriculum lessons + progress.
│   │   ├── CurriculaClient.tsx     # Client component for browsing/enrolling in curricula.
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately on tab switch.
│   │   └── page.tsx                # Server component to fetch curricula & enrollments.
│   ├── dashboard/
│   │   ├── DashboardClient.tsx     # Client component for dashboard UI.
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately on tab switch.
│   │   └── page.tsx                # Fast /dashboard shell verifying auth cookie (redirects unauth -> /auth) & booting DashboardInstantSnapshot.
│   ├── demo/page.tsx               # Unauthenticated interactive demo calling /api/demo.
│   ├── error.tsx                   # Branded theme-aware route error boundary with Try Again recovery.
│   ├── global-error.tsx            # Standalone root fatal error fallback matching offline.html styling.
│   ├── not-found.tsx               # Branded theme-aware 404 page linking back to /dashboard and /.
│   ├── opengraph-image.png         # Static 1200×630 social/WhatsApp share preview rendered with real Arabic typography.
│   ├── learn/
│   │   ├── LearnClient.tsx         # Comprehension-first /learn UI (chunks, tap-to-peek English, hints, 0.75× slow audio).
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately during lesson load.
│   │   └── page.tsx                # Server component loading lesson items + profile dialect.
│   ├── listen/
│   │   ├── ListenQuizClient.tsx    # Ear-first 10-clip quiz, ?mode=review/warmup, Autoplay, keys 1-4/R & offline card.
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately on tab switch.
│   │   └── page.tsx                # Authenticated Server Component loading listening pool + due review IDs.
│   ├── manifest.ts                 # Next.js Web App Manifest (/manifest.webmanifest) with PWA icons & quick shortcuts.
│   ├── practice/
│   │   ├── PracticeClient.tsx      # Segmented hub combining Sentence Builder & Roleplay Missions.
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately on tab switch.
│   │   └── page.tsx                # Authenticated Server Component loading mission progress & quota.
│   ├── settings/
│   │   ├── SettingsClient.tsx      # Onboarding & profile preferences form (name, level, dialect, goals).
│   │   ├── loading.tsx             # Route-level TabSkeleton shown immediately on tab switch.
│   │   └── page.tsx                # Authenticated Server Component loading profile state.
│   ├── api/
│   │   ├── agent/route.ts          # Authenticated API for AI tutor interactions (pre-quota short-clip guard & service-role quota RPC).
│   │   ├── audio/
│   │   │   └── manifest/route.ts   # Authenticated GET listing all public lesson-audio WAV URLs for offline caching.
│   │   ├── demo/route.ts           # Unauthenticated demo API returning AgentResponse payloads (400 on non-FormData).
│   │   ├── events/route.ts         # Authenticated POST logging whitelisted beta funnel events to user_events.
│   │   ├── listen/
│   │   │   └── attempt/route.ts    # Authenticated POST persisting /listen spaced-review results.
│   │   ├── missions/
│   │   │   └── complete/route.ts   # Persists completed 3-step roleplay missions in user_mission_progress.
│   │   ├── progress/
│   │   │   └── complete-lesson/route.ts # Saves scores, attempts, completed_at, and enrollment status.
│   │   ├── tabs/
│   │   │   └── route.ts            # Authenticated GET bootstrap/revalidation API for the 5 primary tabs (private, no-store).
│   │   ├── tts/
│   │   │   ├── preset/route.ts     # Public CDN-cached neural Arabic audio for whitelisted / & /demo presets.
│   │   │   └── route.ts            # Authenticated GET/POST neural Arabic TTS (Groq Orpheus -> Gemini TTS -> OpenAI).
│   │   └── waitlist/route.ts       # Public POST endpoint saving beta waitlist signups.
│   ├── globals.css                 # Tailwind v4 semantic CSS-variable tokens for 3 themes + motion/focus rules.
│   ├── layout.tsx                  # Root layout with viewportFit: cover, Plus_Jakarta_Sans, Noto_Sans_Arabic, ThemeProvider & UserMenu.
│   └── page.tsx                    # Root landing page.
├── components/
│   ├── theme/
│   │   ├── ThemeProvider.tsx       # Client theme store syncing editorial/studio/utility across localStorage & DOM.
│   │   └── ThemeSwitcher.tsx       # Accessible live theme switcher dropdown rendered in header navigation.
│   ├── auth/UserMenu.tsx           # Route-aware sticky top bar, theme dropdown, and 5-tab mobile bottom bar (Today, Tracks, Listen, Practice, Profile).
│   ├── audio/
│   │   ├── ArabicSpeakButton.tsx   # Single-speaker coordinated cached CDN / TTS playback, 0.75× slow toggle & playArabicImmediate().
│   │   └── VoiceRecorder.tsx       # Web Speech API + MediaRecorder (250ms chunks, <256B guard, timer, Send Voice & track release).
│   ├── conversation/
│   │   ├── ArabicChunkPills.tsx    # Interactive tappable chunk pills (free instant browser TTS, zero Orpheus quota).
│   │   └── TutorReplyCard.tsx      # Shared /learn & /demo tutor bubble (Harakat, translit, tappable chunks, tap-to-peek English).
│   ├── dashboard/
│   │   └── DashboardInstantSnapshot.tsx # Fast cold-launch loader painting verified localStorage snapshot & booting /api/tabs.
│   ├── feedback/PronunciationFeedback.tsx # Calm Understood! status pill with collapsible Details score panel.
│   ├── learn/
│   │   └── LessonFlashcards.tsx    # Zero-quota Hear → Guess → Flip card deck inside /learn.
│   ├── practice/
│   │   ├── MissionClient.tsx       # 9 multi-voice 3-step GCC roleplay missions with live checklist & DB saves.
│   │   └── SentenceBuilder.tsx     # 10-frame Lego-block builder with live Gulf↔Omani swap & mission handoff.
│   ├── pwa/
│   │   ├── OfflineAudioCard.tsx    # On-demand offline audio downloader, progress bar & install hint.
│   │   └── ServiceWorkerRegister.tsx # Registers /sw.js outside NEXT_PUBLIC_AI_MODE=mock.
│   ├── tabs/
│   │   └── TabShellContext.tsx     # User-scoped instant tab switcher, background /api/tabs prewarm, TabCacheSeed & TabShellViewport.
│   ├── ui/
│   │   └── TabSkeleton.tsx         # Shared theme-aware loading skeleton rendered by tab/lesson loading.tsx routes.
│   └── landing-page.tsx            # Reimagined GCC landing page with interactive phrase deck & beta modal.
├── lib/
│   ├── ai/
│   │   ├── agent.ts                # ArabicAIAgent orchestrating providers, comprehension-first replies, roleplay mission steps, and next steps.
│   │   ├── agent.test.ts           # Unit tests for ArabicAIAgent mock/pronunciation/next-steps logic.
│   │   ├── audio.ts                # Shared audio MIME normalization, magic-byte container sniffing, size validation, and filename mapping.
│   │   ├── demoResponder.ts        # Unauthenticated demo scenario definitions & multi-turn responder.
│   │   ├── demoResponder.test.ts   # Unit tests for demo scenarios & replies.
│   │   ├── openai.ts               # Optional OpenAI transport wrapper (chat, STT, TTS) + mock fallback.
│   │   ├── providers.ts            # $0 Gemini LLM + Gemini/Groq neural TTS + Groq Whisper STT router.
│   │   ├── providers.test.ts       # Unit tests for audio validation and Gemini/Groq LLM, STT & TTS contracts.
│   │   └── speechPresets.ts        # Shared whitelisted presets + getPresetAudioUrl() CDN helper for /, /demo, and /api/tts/preset.
│   ├── analytics/
│   │   └── trackEvent.ts           # Fire-and-forget client helper posting funnel milestones to /api/events.
│   ├── analysis/
│   │   ├── pronunciation.ts        # Arabic-aware normalization, scoring, word corrections & feedback.
│   │   └── pronunciation.test.ts   # Unit tests for Arabic normalization & pronunciation scoring.
│   ├── content/
│   │   ├── missions.ts             # 9 trusted server-side GCC/Omani 3-step roleplay missions (6 voices) & opener URL helper.
│   │   ├── missions.test.ts        # Unit tests for mission catalog & mock step completion heuristic.
│   │   ├── sentenceFrames.ts       # 10 reusable Gulf/Omani Lego-block sentence frames & builder helper.
│   │   └── sentenceFrames.test.ts  # Unit tests for sentence frame swaps & chunk output.
│   ├── hooks/
│   │   ├── useLearningPrefs.ts     # SSR-safe localStorage hook (showHarakat, showTransliteration, autoPlayQuiz, autoHearBuilder).
│   │   └── useLearningPrefs.test.ts # Unit tests for preference parsing, recovery & round-tripping.
│   ├── pwa/
│   │   ├── offlineAudio.ts         # Cache API helpers (kalima-audio-v1) for deduplicated WAV pre-caching & clearing.
│   │   └── offlineAudio.test.ts    # Unit tests for offline audio URL filtering and progress math.
│   ├── services/
│   │   ├── activityStrip.ts        # Timezone-aware 7-day activity strip helper & flat-query loader.
│   │   ├── activityStrip.test.ts   # Unit tests for GCC timezone 7-day activity window.
│   │   ├── catalogCache.ts         # 5-min in-memory TTL cache for public non-PII catalog (bypassed in mock/test).
│   │   ├── catalogCache.test.ts    # Unit tests for catalogCache TTL, cloning & mock/test bypass.
│   │   ├── conversationService.ts  # Session/turn persistence, UUID guards, and service-role quota RPC client.
│   │   ├── conversationService.test.ts # Unit tests for conversation persistence & quota helpers.
│   │   ├── curriculumService.ts    # Curriculum, lesson practice, getActiveListeningPool, and getNextLesson helpers.
│   │   ├── curriculumService.test.ts # Unit tests for curriculum & lesson helpers.
│   │   ├── eventTrackingService.ts # Whitelisted user_events validation & Supabase insert helper.
│   │   ├── eventTrackingService.test.ts # Unit tests for event name whitelist & metadata sanitization.
│   │   ├── listeningQuiz.ts        # Pure track filtering & 10-round distractor-aware listening quiz builder.
│   │   ├── listeningQuiz.test.ts   # Unit tests for listeningQuiz round generation & filtering.
│   │   ├── listeningReviewService.ts # SM-2-lite spaced-review scheduling, due queue & mission queue helpers.
│   │   ├── listeningReviewService.test.ts # Unit tests for review intervals, due queue & mission queue.
│   │   ├── missionProgressService.ts # Read/write helpers for Supabase user_mission_progress.
│   │   ├── profileService.ts       # Profile/dialect helpers with schema fallback handling.
│   │   ├── profileService.test.ts  # Unit tests for profileService & dialect helpers.
│   │   ├── progressService.ts      # Score/attempt accumulation and enrollment completion logic.
│   │   ├── progressService.test.ts # Unit tests for progressService.
│   │   └── tabDataLoader.ts        # Shared SSR + /api/tabs loaders (single parallel batch for all 5 tabs).
│   ├── supabase/
│   │   ├── admin.ts                # Server-only service-role Supabase client (null when key unset).
│   │   ├── client.ts               # Browser Supabase client (@supabase/ssr).
│   │   ├── middlewareAuth.ts       # Fail-closed JWT/session cookie expiry guard for middleware.ts fast-path.
│   │   ├── middlewareAuth.test.ts  # Unit tests for middleware auth cookie decoding & expiry buffer.
│   │   └── server.ts               # Server Supabase client (@supabase/ssr async cookies).
│   └── tabs/
│       ├── tabTypes.ts             # Shared TabKey, exact route matchers & typed 5-tab payload contracts.
│       ├── tabCacheStore.ts        # Pure user-scoped in-memory cache with TTL, dirty flags & version guards.
│       ├── tabCacheStore.test.ts   # Unit tests for tab cache isolation, staleness & stale-response guards.
│       ├── dashboardSnapshot.ts    # User-scoped localStorage dashboard snapshot (24h TTL, cookie sub/exp check).
│       └── dashboardSnapshot.test.ts # Unit tests for snapshot user matching, expiry & cookie chunk parsing.
├── types/
│   ├── agent.d.ts
│   ├── curriculum.d.ts
│   └── dom.d.ts
└── docs/
    ├── PROJECT.md                  # Architecture overview, env docs, and changelog.
    └── Structure.md                # This project structure reference.
```
