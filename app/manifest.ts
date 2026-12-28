import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kalima — Spoken Gulf & Omani Arabic',
    short_name: 'Kalima',
    description:
      'Mobile-first spoken Gulf (Khaleeji) and Omani Arabic practice with listening quizzes, sentence blocks, and roleplay missions.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#faf7f2',
    theme_color: '#0f5132',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: '3-Min Daily Warmup',
        short_name: 'Warmup',
        description: '3 quick listening clips to keep your ear sharp',
        url: '/listen?mode=warmup',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Listening Quiz',
        short_name: 'Listen',
        description: 'Zero-quota GCC & Omani ear training',
        url: '/listen',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Build & Roleplay',
        short_name: 'Practice',
        description: 'Sentence Builder & 9 multi-voice missions',
        url: '/practice',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
