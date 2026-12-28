import type { Curriculum } from '@/types/curriculum';
import type { ListeningQuizItem } from './listeningQuiz';

export const CATALOG_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

let activeCurriculaCache: CacheEntry<Curriculum[]> | null = null;
let listeningPoolCache: CacheEntry<ListeningQuizItem[]> | null = null;

/**
 * Only cache global non-PII catalog data outside test/mock environments
 * so unit tests and E2E resets always observe live mock DB contents.
 */
export function shouldUseCatalogCache(): boolean {
  return process.env.NODE_ENV !== 'test' && process.env.NEXT_PUBLIC_AI_MODE !== 'mock';
}

export function getCachedActiveCurricula(nowMs: number = Date.now()): Curriculum[] | null {
  if (!shouldUseCatalogCache() || !activeCurriculaCache) return null;
  if (nowMs >= activeCurriculaCache.expiresAt) {
    activeCurriculaCache = null;
    return null;
  }
  return activeCurriculaCache.value.map((row) => ({ ...row }));
}

export function setCachedActiveCurricula(rows: Curriculum[], nowMs: number = Date.now()): void {
  if (!shouldUseCatalogCache()) return;
  activeCurriculaCache = {
    value: rows.map((row) => ({ ...row })),
    expiresAt: nowMs + CATALOG_TTL_MS,
  };
}

export function getCachedListeningPool(nowMs: number = Date.now()): ListeningQuizItem[] | null {
  if (!shouldUseCatalogCache() || !listeningPoolCache) return null;
  if (nowMs >= listeningPoolCache.expiresAt) {
    listeningPoolCache = null;
    return null;
  }
  return listeningPoolCache.value.map((row) => ({ ...row }));
}

export function setCachedListeningPool(
  rows: ListeningQuizItem[],
  nowMs: number = Date.now()
): void {
  if (!shouldUseCatalogCache()) return;
  listeningPoolCache = {
    value: rows.map((row) => ({ ...row })),
    expiresAt: nowMs + CATALOG_TTL_MS,
  };
}

export function resetCatalogCache(): void {
  activeCurriculaCache = null;
  listeningPoolCache = null;
}
