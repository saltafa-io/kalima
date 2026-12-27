import type { AudienceTrack, DialectScope, LessonItemDialect } from '@/types/curriculum';

export type QuizFilterKey =
  | 'all'
  | 'visitor'
  | 'expat'
  | 'omani'
  | 'gulf'
  | 'office'
  | 'signs';

export const DEFAULT_QUIZ_ROUND_COUNT = 10;

export interface ListeningQuizItem {
  id: string;
  lessonId: string;
  curriculumId: string;
  curriculumName: string;
  curriculumSlug?: string | null;
  dialectScope?: DialectScope;
  audienceTrack?: AudienceTrack;
  dialect?: LessonItemDialect;
  contentArabic: string;
  contentArabicVocalized?: string | null;
  contentEnglish: string;
  contentTransliteration?: string;
  audioUrl?: string | null;
  culturalNote?: string | null;
}

export interface ListeningQuizChoice {
  id: string;
  english: string;
  isCorrect: boolean;
}

export interface ListeningQuizRound {
  item: ListeningQuizItem;
  choices: ListeningQuizChoice[];
}

export const QUIZ_FILTER_OPTIONS: Array<{ id: QuizFilterKey; label: string }> = [
  { id: 'all', label: 'All GCC' },
  { id: 'visitor', label: 'Visitor' },
  { id: 'omani', label: 'Omani' },
  { id: 'expat', label: 'Expat' },
  { id: 'gulf', label: 'Gulf' },
  { id: 'office', label: 'Office' },
  { id: 'signs', label: 'Signs & Menus' },
];

export function filterQuizItems(
  items: ListeningQuizItem[],
  filter: QuizFilterKey
): ListeningQuizItem[] {
  const valid = items.filter(
    (item) => item.contentArabic.trim().length > 0 && item.contentEnglish.trim().length > 0
  );
  if (filter === 'all') return valid;

  return valid.filter((item) => {
    const slug = (item.curriculumSlug || '').toLowerCase();
    const name = item.curriculumName.toLowerCase();
    switch (filter) {
      case 'visitor':
        return item.audienceTrack === 'visitor' || item.audienceTrack === 'both';
      case 'expat':
        return item.audienceTrack === 'expat' || item.audienceTrack === 'both';
      case 'omani':
        return item.dialect === 'omani' || item.dialectScope === 'omani';
      case 'gulf':
        return (
          item.dialect === 'gulf' ||
          item.dialectScope === 'gulf' ||
          item.dialectScope === 'gcc_shared'
        );
      case 'office':
        return slug.includes('office') || name.includes('office') || name.includes('workplace');
      case 'signs':
        return (
          item.dialectScope === 'msa_bridge' ||
          item.dialect === 'msa' ||
          slug.includes('sign') ||
          name.includes('sign')
        );
      default:
        return true;
    }
  });
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildListeningQuizRounds(
  pool: ListeningQuizItem[],
  options?: {
    count?: number;
    priorityIds?: string[];
    rng?: () => number;
  }
): ListeningQuizRound[] {
  const count = options?.count ?? DEFAULT_QUIZ_ROUND_COUNT;
  const rng = options?.rng ?? Math.random;
  const prioritySet = new Set(options?.priorityIds || []);

  // Deduplicate by normalized English answer so target pools stay clean
  const usable = pool.filter(
    (item) => item.contentArabic.trim().length > 0 && item.contentEnglish.trim().length > 0
  );
  if (usable.length === 0) return [];

  const withAudio = usable.filter((item) => Boolean(item.audioUrl));
  const withoutAudio = usable.filter((item) => !item.audioUrl);

  const orderedCandidates = [
    ...shuffleWithRng(
      withAudio.filter((item) => prioritySet.has(item.id)),
      rng
    ),
    ...shuffleWithRng(
      withAudio.filter((item) => !prioritySet.has(item.id)),
      rng
    ),
    ...shuffleWithRng(
      withoutAudio.filter((item) => prioritySet.has(item.id)),
      rng
    ),
    ...shuffleWithRng(
      withoutAudio.filter((item) => !prioritySet.has(item.id)),
      rng
    ),
  ];

  const selectedTargets = orderedCandidates.slice(0, Math.min(count, orderedCandidates.length));

  return selectedTargets.map((target) => {
    const seenEnglish = new Set<string>([target.contentEnglish.trim().toLowerCase()]);

    const sameCurriculum = shuffleWithRng(
      usable.filter((i) => i.id !== target.id && i.curriculumId === target.curriculumId),
      rng
    );
    const sameDialect = shuffleWithRng(
      usable.filter(
        (i) =>
          i.id !== target.id &&
          i.curriculumId !== target.curriculumId &&
          i.dialect &&
          i.dialect === target.dialect
      ),
      rng
    );
    const others = shuffleWithRng(
      usable.filter(
        (i) =>
          i.id !== target.id &&
          i.curriculumId !== target.curriculumId &&
          (!i.dialect || i.dialect !== target.dialect)
      ),
      rng
    );

    const distractors: ListeningQuizChoice[] = [];
    for (const candidate of [...sameCurriculum, ...sameDialect, ...others]) {
      if (distractors.length >= 3) break;
      const key = candidate.contentEnglish.trim().toLowerCase();
      if (seenEnglish.has(key)) continue;
      seenEnglish.add(key);
      distractors.push({
        id: candidate.id,
        english: candidate.contentEnglish,
        isCorrect: false,
      });
    }

    const choices = shuffleWithRng(
      [
        { id: target.id, english: target.contentEnglish, isCorrect: true },
        ...distractors,
      ],
      rng
    );

    return { item: target, choices };
  });
}
