import {
  buildListeningQuizRounds,
  DEFAULT_QUIZ_ROUND_COUNT,
  filterQuizItems,
  type ListeningQuizItem,
} from './listeningQuiz';

function makeItem(idx: number, overrides: Partial<ListeningQuizItem> = {}): ListeningQuizItem {
  return {
    id: `item-${idx}`,
    lessonId: `lesson-${(idx % 3) + 1}`,
    curriculumId: idx <= 6 ? 'curr-gulf' : 'curr-omani',
    curriculumName: idx <= 6 ? 'GCC Visitor Survival' : 'Everyday Omani Arabic',
    curriculumSlug: idx <= 6 ? 'gcc-visitor-survival' : 'omani-everyday',
    dialectScope: idx <= 6 ? 'gcc_shared' : 'omani',
    audienceTrack: idx <= 6 ? 'visitor' : 'both',
    dialect: idx <= 6 ? 'gulf' : 'omani',
    contentArabic: `عبارة ${idx}`,
    contentEnglish: `Meaning ${idx}`,
    audioUrl: idx % 2 === 0 ? `https://example.supabase.co/item-${idx}.wav` : null,
    ...overrides,
  };
}

describe('listeningQuiz service', () => {
  const pool = Array.from({ length: 12 }, (_, idx) => makeItem(idx + 1));

  it('defaults to 10 rounds and caps gracefully when pool is smaller', () => {
    expect(DEFAULT_QUIZ_ROUND_COUNT).toBe(10);
    const full = buildListeningQuizRounds(pool, { rng: () => 0.42 });
    expect(full).toHaveLength(10);

    const small = buildListeningQuizRounds(pool.slice(0, 3), { rng: () => 0.1 });
    expect(small).toHaveLength(3);
    expect(small[0].choices).toHaveLength(3);
  });

  it('prioritizes items with audioUrl and keeps 4 unique English choices per round', () => {
    const rounds = buildListeningQuizRounds(pool, { count: 6, rng: () => 0.5 });
    for (const round of rounds) {
      expect(round.item.audioUrl).toBeTruthy();
      expect(round.choices).toHaveLength(4);
      const uniqueLabels = new Set(round.choices.map((c) => c.english));
      expect(uniqueLabels.size).toBe(4);
      expect(round.choices.filter((c) => c.isCorrect)).toHaveLength(1);
    }
  });

  it('prefers distractors from the same curriculum and filters by track cleanly', () => {
    const omaniItems = filterQuizItems(pool, 'omani');
    expect(omaniItems).toHaveLength(6);
    expect(omaniItems.every((i) => i.dialect === 'omani')).toBe(true);

    const rounds = buildListeningQuizRounds(pool, {
      count: 1,
      priorityIds: ['item-8'],
      rng: () => 0.25,
    });
    expect(rounds[0].item.id).toBe('item-8');
    // Distractors should come from curr-omani (items 7..12)
    expect(
      rounds[0].choices.every((c) => Number(c.id.replace('item-', '')) >= 7)
    ).toBe(true);
  });
});
