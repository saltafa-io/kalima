import type { Curriculum } from '@/types/curriculum';
import type { ListeningQuizItem } from './listeningQuiz';
import {
  CATALOG_TTL_MS,
  getCachedActiveCurricula,
  getCachedListeningPool,
  resetCatalogCache,
  setCachedActiveCurricula,
  setCachedListeningPool,
} from './catalogCache';

describe('catalogCache', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origAiMode = process.env.NEXT_PUBLIC_AI_MODE;

  beforeEach(() => {
    resetCatalogCache();
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_AI_MODE = 'real';
  });

  afterEach(() => {
    resetCatalogCache();
    (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
    process.env.NEXT_PUBLIC_AI_MODE = origAiMode;
  });

  it('caches cloned catalog curricula and listening pool entries until TTL expires', () => {
    const curricula = [
      { id: 'c1', name: 'Gulf', description: '', target_level: 'beginner', created_at: '' },
    ] as Curriculum[];
    const pool = [
      {
        id: 'i1',
        lessonId: 'l1',
        curriculumId: 'c1',
        curriculumName: 'Gulf',
        contentArabic: 'مرحبا',
        contentEnglish: 'Hello',
      },
    ] as ListeningQuizItem[];

    setCachedActiveCurricula(curricula, 1_000);
    setCachedListeningPool(pool, 1_000);

    const hitCurricula = getCachedActiveCurricula(1_000 + CATALOG_TTL_MS - 1);
    expect(hitCurricula?.[0].name).toBe('Gulf');
    if (hitCurricula) hitCurricula[0].name = 'Mutated';
    expect(getCachedActiveCurricula(1_000 + 100)?.[0].name).toBe('Gulf');

    expect(getCachedListeningPool(1_000 + CATALOG_TTL_MS - 1)?.[0].id).toBe('i1');

    expect(getCachedActiveCurricula(1_000 + CATALOG_TTL_MS)).toBeNull();
    expect(getCachedListeningPool(1_000 + CATALOG_TTL_MS)).toBeNull();
  });

  it('bypasses cache in mock AI mode and test NODE_ENV', () => {
    process.env.NEXT_PUBLIC_AI_MODE = 'mock';
    setCachedActiveCurricula(
      [{ id: 'c1', name: 'Gulf', description: '', target_level: 'beginner', created_at: '' }] as Curriculum[],
      1_000
    );
    expect(getCachedActiveCurricula(1_001)).toBeNull();

    process.env.NEXT_PUBLIC_AI_MODE = 'real';
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';
    setCachedListeningPool([{ id: 'i1' } as ListeningQuizItem], 1_000);
    expect(getCachedListeningPool(1_001)).toBeNull();
  });
});
