export const AUDIO_CACHE_NAME = 'kalima-audio-v1';

export interface AudioCacheProgress {
  completed: number;
  total: number;
  cached: number;
  failed: number;
}

export function normalizeOfflineAudioUrls(rawUrls: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const candidate of rawUrls) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('/api/tts/preset')
    ) {
      continue;
    }
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    unique.push(trimmed);
  }
  return unique;
}

export function computeOfflineProgressPct(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
}

export function isOfflineAudioSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'caches' in window &&
    typeof window.caches?.open === 'function'
  );
}

export async function getCachedAudioCount(urls: string[]): Promise<number> {
  if (!isOfflineAudioSupported() || urls.length === 0) return 0;
  const cache = await window.caches.open(AUDIO_CACHE_NAME);
  let count = 0;
  for (const url of urls) {
    const match = await cache.match(url);
    if (match) count += 1;
  }
  return count;
}

export async function cacheAudioManifest(
  rawUrls: string[],
  options?: {
    concurrency?: number;
    onProgress?: (progress: AudioCacheProgress) => void;
    signal?: AbortSignal;
  }
): Promise<AudioCacheProgress> {
  const urls = normalizeOfflineAudioUrls(rawUrls);
  const total = urls.length;
  if (!isOfflineAudioSupported() || total === 0) {
    const empty = { completed: 0, total, cached: 0, failed: 0 };
    options?.onProgress?.(empty);
    return empty;
  }

  const cache = await window.caches.open(AUDIO_CACHE_NAME);
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 4, 8));
  let nextIndex = 0;
  let completed = 0;
  let cached = 0;
  let failed = 0;

  const notify = () => {
    options?.onProgress?.({ completed, total, cached, failed });
  };

  notify();

  async function worker() {
    while (nextIndex < total) {
      if (options?.signal?.aborted) break;
      const currentIdx = nextIndex;
      nextIndex += 1;
      const url = urls[currentIdx];

      try {
        const existing = await cache.match(url);
        if (existing) {
          cached += 1;
        } else {
          const isCrossOrigin = url.startsWith('http://') || url.startsWith('https://');
          const res = await fetch(url, {
            mode: isCrossOrigin ? 'cors' : 'same-origin',
            signal: options?.signal,
          });
          if (res.ok && res.type !== 'opaque') {
            await cache.put(url, res.clone());
            cached += 1;
          } else {
            failed += 1;
          }
        }
      } catch {
        failed += 1;
      } finally {
        completed += 1;
        notify();
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
  return { completed, total, cached, failed };
}

export async function clearAudioCache(): Promise<void> {
  if (!isOfflineAudioSupported()) return;
  await window.caches.delete(AUDIO_CACHE_NAME);
}
