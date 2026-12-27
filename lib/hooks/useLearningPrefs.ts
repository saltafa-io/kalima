'use client';

import { useCallback, useEffect, useState } from 'react';

export const LEARNING_PREFS_STORAGE_KEY = 'kalima.prefs.v1';
const PREFS_EVENT_NAME = 'kalima:prefs-changed';

export interface LearningPrefs {
  showHarakat: boolean;
  showTransliteration: boolean;
  autoPlayQuiz: boolean;
  autoHearBuilder: boolean;
}

export const DEFAULT_LEARNING_PREFS: LearningPrefs = {
  showHarakat: true,
  showTransliteration: true,
  autoPlayQuiz: false,
  autoHearBuilder: false,
};

export function parseLearningPrefs(raw: string | null | undefined): LearningPrefs {
  if (!raw) return { ...DEFAULT_LEARNING_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof LearningPrefs, unknown>>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_LEARNING_PREFS };
    }
    return {
      showHarakat:
        typeof parsed.showHarakat === 'boolean'
          ? parsed.showHarakat
          : DEFAULT_LEARNING_PREFS.showHarakat,
      showTransliteration:
        typeof parsed.showTransliteration === 'boolean'
          ? parsed.showTransliteration
          : DEFAULT_LEARNING_PREFS.showTransliteration,
      autoPlayQuiz:
        typeof parsed.autoPlayQuiz === 'boolean'
          ? parsed.autoPlayQuiz
          : DEFAULT_LEARNING_PREFS.autoPlayQuiz,
      autoHearBuilder:
        typeof parsed.autoHearBuilder === 'boolean'
          ? parsed.autoHearBuilder
          : DEFAULT_LEARNING_PREFS.autoHearBuilder,
    };
  } catch {
    return { ...DEFAULT_LEARNING_PREFS };
  }
}

export function serializeLearningPrefs(prefs: LearningPrefs): string {
  return JSON.stringify(prefs);
}

function readPrefsFromStorage(): LearningPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_LEARNING_PREFS };
  try {
    return parseLearningPrefs(window.localStorage.getItem(LEARNING_PREFS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_LEARNING_PREFS };
  }
}

export function useLearningPrefs() {
  // Always start with defaults so SSR and initial client render match without hydration mismatch
  const [prefs, setPrefs] = useState<LearningPrefs>(DEFAULT_LEARNING_PREFS);

  useEffect(() => {
    setPrefs(readPrefsFromStorage());

    const handleSync = () => {
      setPrefs(readPrefsFromStorage());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LEARNING_PREFS_STORAGE_KEY) {
        setPrefs(parseLearningPrefs(event.newValue));
      }
    };

    window.addEventListener(PREFS_EVENT_NAME, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PREFS_EVENT_NAME, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updatePref = useCallback(
    <K extends keyof LearningPrefs>(key: K, value: LearningPrefs[K]) => {
      setPrefs((prev) => {
        const next: LearningPrefs = { ...prev, [key]: value };
        try {
          window.localStorage.setItem(LEARNING_PREFS_STORAGE_KEY, serializeLearningPrefs(next));
          window.dispatchEvent(new Event(PREFS_EVENT_NAME));
        } catch {
          // Ignore storage quota/privacy mode errors
        }
        return next;
      });
    },
    []
  );

  return { prefs, updatePref };
}
