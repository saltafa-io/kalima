'use client';

import React from 'react';
import { Palette } from 'lucide-react';
import { isValidThemeId, useTheme } from './ThemeProvider';

interface ThemeSwitcherProps {
  compact?: boolean;
  className?: string;
}

export default function ThemeSwitcher({ compact = false, className = '' }: ThemeSwitcherProps) {
  const { theme, setTheme, options } = useTheme();

  return (
    <label
      className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] shadow-xs transition-colors hover:border-[var(--border-strong)] ${className}`}
    >
      <Palette className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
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
        className="bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus-visible:outline-none cursor-pointer pr-1 py-0.5"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
