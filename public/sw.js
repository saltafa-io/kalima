const STATIC_CACHE = 'kalima-static-v1';
const AUDIO_CACHE = 'kalima-audio-v1';
const ALLOWED_CACHES = new Set([STATIC_CACHE, AUDIO_CACHE]);

const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('kalima-') && !ALLOWED_CACHES.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isNetworkOnlyRequest(url) {
  const path = url.pathname;
  // Supabase Auth & REST APIs (keep sessions/RLS strictly live)
  if (path.startsWith('/rest/v1/') || path.startsWith('/auth/v1/')) {
    return true;
  }
  // Same-origin dynamic/auth/private APIs
  if (url.origin === self.location.origin) {
    if (path.startsWith('/auth/')) return true;
    if (path === '/api/tts') return true;
    if (
      path.startsWith('/api/agent') ||
      path.startsWith('/api/demo') ||
      path.startsWith('/api/listen/') ||
      path.startsWith('/api/missions/') ||
      path.startsWith('/api/progress/') ||
      path.startsWith('/api/audio/') ||
      path.startsWith('/api/tabs') ||
      path.startsWith('/api/events') ||
      path.startsWith('/api/waitlist')
    ) {
      return true;
    }
  }
  return false;
}

function isPublicAudioAsset(url) {
  if (url.pathname.includes('/storage/v1/object/public/lesson-audio/')) {
    return true;
  }
  if (url.origin === self.location.origin && url.pathname === '/api/tts/preset') {
    return true;
  }
  return false;
}

function isStaticShellAsset(url) {
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/splash/') ||
    url.pathname === '/manifest.webmanifest'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  if (isNetworkOnlyRequest(url)) return;

  if (isPublicAudioAsset(url)) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const isCrossOrigin = url.origin !== self.location.origin;
        const response = await fetch(
          isCrossOrigin ? new Request(request.url, { mode: 'cors' }) : request
        );
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })
    );
    return;
  }

  if (isStaticShellAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })
    );
    return;
  }

  // Navigation requests: network-first, offline.html fallback only (no stale auth HTML caching)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const offline = await cache.match('/offline.html');
        return (
          offline ||
          new Response('Offline — please reconnect and try again.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
  }
});
