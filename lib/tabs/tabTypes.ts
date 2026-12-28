import type { Curriculum } from '@/types/curriculum';
import type { AIQuotaStatus, ArabicDialect, GCCCountry, UserProfile, UserTrack } from '@/types/agent';
import type { BuilderDialect } from '@/lib/content/sentenceFrames';
import type { ActivityDayCell } from '@/lib/services/activityStrip';
import type { ListeningQuizItem } from '@/lib/services/listeningQuiz';
import type { DueListeningReviewItem } from '@/lib/services/listeningReviewService';
import type { MissionProgressRecord } from '@/lib/services/missionProgressService';

export type TabKey = 'dashboard' | 'curricula' | 'listen' | 'practice' | 'settings';

export const TAB_PATHS: Record<TabKey, string> = {
  dashboard: '/dashboard',
  curricula: '/curricula',
  listen: '/listen',
  practice: '/practice',
  settings: '/settings',
};

export const ALL_TAB_KEYS: readonly TabKey[] = [
  'dashboard',
  'curricula',
  'listen',
  'practice',
  'settings',
];

export function isTabKey(value: string | null | undefined): value is TabKey {
  if (!value) return false;
  return ALL_TAB_KEYS.includes(value as TabKey);
}

/**
 * Matches only the 5 exact root tab routes (not /curricula/[id] or /learn).
 */
export function getTabKeyFromPathname(pathname: string | null | undefined): TabKey | null {
  switch (pathname) {
    case '/dashboard':
      return 'dashboard';
    case '/curricula':
      return 'curricula';
    case '/listen':
      return 'listen';
    case '/practice':
      return 'practice';
    case '/settings':
      return 'settings';
    default:
      return null;
  }
}

export interface DashboardTabRecentLesson {
  title: string;
  completed_at: string;
}

export interface DashboardTabEnrollmentItem {
  enrollment_id: string;
  curriculum_id: string;
  curriculum_name: string;
  curriculum_description: string;
  total_lessons: number;
  completed_lessons: number;
  next_lesson_title?: string;
}

export interface DashboardTabData {
  initialDashboardData: DashboardTabEnrollmentItem[];
  initialUserName: string;
  initialStreak: number;
  initialWeekActivity: ActivityDayCell[];
  initialRecentActivity: DashboardTabRecentLesson[];
  initialProfileContext?: {
    dialect: ArabicDialect;
    track: UserTrack;
    gccCountry: GCCCountry;
    timezone: string;
  };
  initialReviewQueue: {
    items: DueListeningReviewItem[];
    totalDue: number;
  };
  initialMissionQueue: {
    nextMissions: Array<{
      id: string;
      title: string;
      personaName: string;
      dialectLabel: string;
      setting: string;
    }>;
    completedCount: number;
    totalCount: number;
  };
}

export interface CurriculaTabData {
  initialCurricula: Curriculum[];
  initialEnrolledIds: string[];
  userId: string;
}

export interface ListenTabData {
  items: ListeningQuizItem[];
  initialPriorityIds: string[];
  initialReviewMode: boolean;
  initialWarmupMode: boolean;
  loadError?: string | null;
}

export interface PracticeTabData {
  initialTab: 'builder' | 'missions';
  initialMissionId: string | null;
  initialPrefill: string;
  initialDialect: BuilderDialect;
  initialProgress: MissionProgressRecord[];
  initialQuota: AIQuotaStatus | null;
}

export interface SettingsTabData {
  initialProfile: UserProfile;
  hasCompletedOnboarding: boolean;
  isOnboarding: boolean;
  dialectColumnAvailable: boolean;
  loadError: string | null;
}

export interface TabDataMap {
  dashboard: DashboardTabData;
  curricula: CurriculaTabData;
  listen: ListenTabData;
  practice: PracticeTabData;
  settings: SettingsTabData;
}

export interface TabBootstrapResponse {
  userId: string;
  needsOnboarding: boolean;
  tabs: Partial<TabDataMap>;
}
