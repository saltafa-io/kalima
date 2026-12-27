'use client';

import React from 'react';
import { ChevronDown, Palette } from 'lucide-react';
import { isValidThemeId, useTheme } from './ThemeProvider';

interface ThemeSwitcherProps {
  compact?: boolean;
  className?: string;
}

export default function ThemeSwitcher({ compact = false, className = '' }: ThemeSwitcherProps) {
  const { theme, setTheme, options } = useTheme();

  return (
    <label
      className={`relative inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-1.5 min-h-[38px] text-sm font-medium text-[var(--ink-primary)] shadow-xs transition-colors hover:border-[var(--border-strong)] shrink-0 cursor-pointer ${className}`}
    >
      <Palette className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
      <span className={compact ? 'sr-only' : 'hidden lg:inline text-[var(--ink-muted)]'}>
        Theme:
      </span>
      <select
        aria-label="Color theme"
        value={theme}
        onChange={(e) => {
          const val = e.target.value;
          if (isValidThemeId(val)) {
            setTheme(val);
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 sm:static sm:inset-auto sm:w-auto sm:h-auto sm:opacity-100 bg-transparent text-base sm:text-sm font-semibold text-[var(--ink-primary)] focus-visible:outline-none cursor-pointer sm:pr-1"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 sm:hidden"
        aria-hidden="true"
      />
    </label>
  );
}
