'use client';

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

export type ThemeId = 'editorial' | 'studio' | 'utility';

export interface ThemeOptionMeta {
  id: ThemeId;
  label: string;
  description: string;
  themeColor: string;
  colorScheme: 'light' | 'dark';
}

export const DEFAULT_THEME: ThemeId = 'editorial';
export const THEME_STORAGE_KEY = 'kalima.theme';
const THEME_CHANGE_EVENT = 'kalima-theme-change';

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'editorial',
    label: 'Warm Editorial',
    description: 'Desert parchment & Gulf palm emerald',
    themeColor: '#FAF7F2',
    colorScheme: 'light',
  },
  {
    id: 'studio',
    label: 'Night Studio',
    description: 'Obsidian dark & oasis emerald',
    themeColor: '#0D1114',
    colorScheme: 'dark',
  },
  {
    id: 'utility',
    label: 'Crisp Utility',
    description: 'Alabaster surfaces & sharp cobalt',
    themeColor: '#F6F8FB',
    colorScheme: 'light',
  },
];

export function isValidThemeId(value: string | null | undefined): value is ThemeId {
  return value === 'editorial' || value === 'studio' || value === 'utility';
}

export function getThemeMeta(themeId: ThemeId): ThemeOptionMeta {
  return THEME_OPTIONS.find((option) => option.id === themeId) || THEME_OPTIONS[0];
}

function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const meta = getThemeMeta(themeId);
  const root = document.documentElement;
  root.dataset.theme = meta.id;
  root.style.colorScheme = meta.colorScheme;

  let themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeColorMeta) {
    themeColorMeta = document.createElement('meta');
    themeColorMeta.setAttribute('name', 'theme-color');
    document.head.appendChild(themeColorMeta);
  }
  themeColorMeta.setAttribute('content', meta.themeColor);
}

function subscribeToTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === THEME_STORAGE_KEY) {
      if (isValidThemeId(event.newValue)) {
        applyThemeToDocument(event.newValue);
      }
      onStoreChange();
    }
  };
  const handleCustomChange = () => onStoreChange();

  window.addEventListener('storage', handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleCustomChange);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleCustomChange);
  };
}

function getClientThemeSnapshot(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  try {
    const fromStorage = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(fromStorage)) return fromStorage;
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  const fromDom = document.documentElement.dataset.theme;
  if (isValidThemeId(fromDom)) return fromDom;
  return DEFAULT_THEME;
}

function getServerThemeSnapshot(): ThemeId {
  return DEFAULT_THEME;
}

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (nextTheme: ThemeId) => void;
  options: ThemeOptionMeta[];
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  setTheme: () => {},
  options: THEME_OPTIONS,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme: ThemeId) => {
    if (!isValidThemeId(nextTheme)) return;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage write failures
    }
    applyThemeToDocument(nextTheme);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, options: THEME_OPTIONS }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
