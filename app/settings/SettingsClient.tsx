'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  DIALECT_OPTIONS,
  GCC_COUNTRY_OPTIONS,
  SUGGESTED_GOALS,
  USER_TRACK_OPTIONS,
  getCountryMeta,
  getTimezoneForCountry,
  normalizeGoals,
  upsertProfile,
} from '@/lib/services/profileService';
import { useTheme } from '@/components/theme/ThemeProvider';
import { useTabCacheActions } from '@/components/tabs/TabShellContext';
import type {
  ArabicDialect,
  GCCCountry,
  GCCTimezone,
  UserLevel,
  UserProfile,
  UserTrack,
} from '@/types/agent';
import { Check, Plus, X, ArrowLeft, Sparkles, Palette } from 'lucide-react';

interface SettingsClientProps {
  initialProfile: UserProfile;
  hasCompletedOnboarding: boolean;
  isOnboarding: boolean;
  dialectColumnAvailable: boolean;
  loadError?: string | null;
}

const LEVEL_OPTIONS: Array<{
  value: UserLevel;
  label: string;
  description: string;
}> = [
  {
    value: 'beginner',
    label: 'Beginner',
    description: 'Starting with greetings, common words, and basic sentences.',
  },
  {
    value: 'intermediate',
    label: 'Intermediate',
    description: 'Comfortable with everyday topics and building fluency.',
  },
  {
    value: 'advanced',
    label: 'Advanced',
    description: 'Refining nuance, idioms, and natural conversation speed.',
  },
];

export default function SettingsClient({
  initialProfile,
  hasCompletedOnboarding,
  isOnboarding,
  dialectColumnAvailable,
  loadError,
}: SettingsClientProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { invalidateTabs } = useTabCacheActions();
  const { theme, setTheme, options: themeOptions } = useTheme();

  const [name, setName] = useState(initialProfile.name);
  const [level, setLevel] = useState<UserLevel>(initialProfile.level);
  const [dialect, setDialect] = useState<ArabicDialect>(initialProfile.dialect);
  const [dialectManuallyPicked, setDialectManuallyPicked] = useState(hasCompletedOnboarding);
  const [track, setTrack] = useState<UserTrack>(initialProfile.track || 'expat');
  const [gccCountry, setGccCountry] = useState<GCCCountry>(initialProfile.gccCountry || 'AE');
  const [timezone, setTimezone] = useState<GCCTimezone>(
    initialProfile.timezone || getTimezoneForCountry(initialProfile.gccCountry || 'AE')
  );
  const [goals, setGoals] = useState<string[]>(initialProfile.goals);
  const [goalInput, setGoalInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(loadError || null);
  const [warning, setWarning] = useState<string | null>(
    dialectColumnAvailable
      ? null
      : 'Note: Dialect preference could not be loaded because the profiles.dialect column is not yet configured in Supabase.'
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedCountryMeta = getCountryMeta(gccCountry);

  const handleCountryChange = (nextCountry: GCCCountry) => {
    setGccCountry(nextCountry);
    setTimezone(getTimezoneForCountry(nextCountry));
    if (!hasCompletedOnboarding && !dialectManuallyPicked) {
      if (nextCountry === 'OM') {
        setDialect('omani');
      } else if (nextCountry !== 'OTHER' && dialect === 'omani') {
        setDialect('gulf');
      }
    }
  };

  const addGoal = (rawGoal: string) => {
    const trimmed = rawGoal.trim();
    if (!trimmed) return;
    setGoals((prev) => normalizeGoals([...prev, trimmed]));
    setGoalInput('');
  };

  const removeGoal = (goalToRemove: string) => {
    setGoals((prev) => prev.filter((g) => g !== goalToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter your display name.');
      return;
    }

    setSaving(true);
    try {
      const result = await upsertProfile(supabase, {
        id: initialProfile.id,
        name: trimmedName,
        email: initialProfile.email,
        level,
        dialect,
        track,
        gccCountry,
        timezone,
        goals,
      });

      if (!result.dialectSaved) {
        setWarning(
          'Profile saved, except dialect preference requires the profiles.dialect column in Supabase.'
        );
      } else {
        setWarning(null);
      }

      invalidateTabs(['dashboard', 'practice', 'settings']);
      if (isOnboarding) {
        router.push('/dashboard');
        router.refresh();
        return;
      }

      setSuccessMessage('Profile and learning preferences saved!');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? `Failed to save profile: ${err.message}` : 'Failed to save profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setError(null);
    setSkipping(true);
    try {
      await upsertProfile(supabase, {
        id: initialProfile.id,
        name: name.trim() || 'Learner',
        email: initialProfile.email,
        level,
        dialect,
        track,
        gccCountry,
        timezone,
        goals,
      });
      invalidateTabs(['dashboard', 'practice', 'settings']);
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not complete setup: ${err.message}`
          : 'Could not complete setup.'
      );
      setSkipping(false);
    }
  };

  const showOnboardingBanner = isOnboarding || !hasCompletedOnboarding;
  const showStep1 = !isOnboarding || onboardingStep === 1;
  const showStep2 = !isOnboarding || onboardingStep === 2;

  const handleNextOnboardingStep = () => {
    setError(null);
    if (!name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    setOnboardingStep(2);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-2xl mx-auto space-y-6">
        {showOnboardingBanner && (
          <div className="surface-card bg-[var(--accent-soft)] border-[var(--accent-border)] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <Sparkles className="w-6 h-6 text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Welcome to Kalima! Let&apos;s personalize your Arabic tutor
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1">
                  Tell us your Gulf track, country, spoken dialect, and Arabic level so lessons adapt cleanly.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSkipOnboarding}
              disabled={saving || skipping}
              className="inline-flex items-center min-h-[40px] px-2 text-sm font-semibold text-[var(--accent-primary)] underline shrink-0 disabled:opacity-50 self-start sm:self-center"
            >
              {skipping ? 'Skipping…' : 'Skip for now'}
            </button>
          </div>
        )}

        <div className="surface-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
                {showOnboardingBanner ? 'Complete Your Profile' : 'Profile & Settings'}
              </h1>
              <p className="text-sm text-[var(--ink-secondary)] mt-1">
                Manage your GCC profile, Omani or Khaleeji dialect, streak timezone, and visual theme.
              </p>
            </div>
            {!isOnboarding && (
              <Link
                href="/dashboard"
                className="inline-flex items-center min-h-[40px] text-sm font-semibold text-[var(--accent-primary)] hover:underline"
              >
                <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" />
                Dashboard
              </Link>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-2xl text-sm text-[var(--danger-ink)]"
            >
              {error}
            </div>
          )}

          {warning && (
            <div className="p-4 bg-[var(--warning-soft)] border border-[var(--warning-border)] rounded-2xl text-sm text-[var(--warning-ink)]">
              {warning}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 bg-[var(--success-soft)] border border-[var(--success-border)] rounded-2xl text-sm text-[var(--success-ink)] flex flex-wrap items-center justify-between gap-2"
            >
              <span className="flex items-center font-semibold">
                <Check className="w-4 h-4 mr-2" aria-hidden="true" />
                {successMessage}
              </span>
              <Link href="/dashboard" className="underline font-bold">
                Go to Dashboard
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {isOnboarding && (
              <div className="space-y-2" aria-label="Onboarding progress">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  <span>Step {onboardingStep} of 2</span>
                  <span>{onboardingStep === 1 ? 'About you' : 'Your plan'}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-2 rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                    style={{ width: onboardingStep === 1 ? '50%' : '100%' }}
                  />
                </div>
              </div>
            )}

            {/* Step 1: Name, Track, Country & Spoken Dialect */}
            <div className={showStep1 ? 'space-y-6' : 'hidden'}>
            {/* Name & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-sm font-semibold text-[var(--ink-secondary)] mb-1.5"
                >
                  Display Name <span className="text-[var(--danger-ink)]">*</span>
                </label>
                <input
                  id="profile-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name…"
                  className="w-full px-3.5 py-3 text-base bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-[var(--ink-primary)]"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-sm font-semibold text-[var(--ink-secondary)] mb-1.5"
                >
                  Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={initialProfile.email}
                  disabled
                  className="w-full px-3.5 py-3 text-base border border-[var(--border-default)] rounded-xl bg-[var(--bg-subtle)]/60 text-[var(--ink-muted)] cursor-not-allowed"
                />
              </div>
            </div>

            {/* Why are you learning? (GCC Track) */}
            <div>
              <span className="block text-sm font-semibold text-[var(--ink-secondary)] mb-2">
                Why are you learning?
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {USER_TRACK_OPTIONS.map((option) => {
                  const selected = track === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTrack(option.value)}
                      className={`text-left p-3.5 rounded-2xl border transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="font-bold text-sm text-[var(--ink-primary)]">
                        {option.label}
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                        {option.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Country & Local Streak Timezone */}
            <div>
              <label
                htmlFor="profile-gcc-country"
                className="block text-sm font-semibold text-[var(--ink-secondary)] mb-1.5"
              >
                Country &amp; Streak Timezone
              </label>
              <select
                id="profile-gcc-country"
                value={gccCountry}
                onChange={(e) => handleCountryChange(e.target.value as GCCCountry)}
                className="w-full px-3.5 py-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-base font-medium text-[var(--ink-primary)]"
              >
                {GCC_COUNTRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} — {option.timezoneLabel}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[var(--ink-muted)] mt-1.5">
                Daily streaks reset at midnight in {selectedCountryMeta.timezoneLabel}.
              </p>
            </div>

            {/* Spoken Dialect */}
            <div>
              <span className="block text-sm font-semibold text-[var(--ink-secondary)] mb-2">
                Preferred Spoken Dialect
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DIALECT_OPTIONS.map((option) => {
                  const selected = dialect === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setDialect(option.value);
                        setDialectManuallyPicked(true);
                      }}
                      className={`text-left p-3.5 rounded-2xl border transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="font-bold text-sm text-[var(--ink-primary)]">
                        {option.label}
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                        {option.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            </div>

            {/* Step 2: Arabic Level, Goals & Theme */}
            <div className={showStep2 ? 'space-y-6' : 'hidden'}>
            {/* Arabic Level */}
            <div>
              <span className="block text-sm font-semibold text-[var(--ink-secondary)] mb-2">
                Arabic Proficiency Level
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {LEVEL_OPTIONS.map((option) => {
                  const selected = level === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setLevel(option.value)}
                      className={`text-left p-3.5 rounded-2xl border transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="font-bold text-sm text-[var(--ink-primary)]">
                        {option.label}
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-1">
                        {option.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Learning Goals */}
            <div>
              <label
                htmlFor="goal-input"
                className="block text-sm font-semibold text-[var(--ink-secondary)] mb-2"
              >
                Learning Goals
              </label>

              {goals.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {goals.map((goal) => (
                    <span
                      key={goal}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] font-medium"
                    >
                      {goal}
                      <button
                        type="button"
                        onClick={() => removeGoal(goal)}
                        className="hover:opacity-75 rounded-full p-1.5 -mr-1 min-h-[32px] min-w-[32px] inline-flex items-center justify-center"
                        aria-label={`Remove goal ${goal}`}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-2 mb-3">
                <input
                  id="goal-input"
                  type="text"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addGoal(goalInput);
                    }
                  }}
                  placeholder="Add a learning goal (e.g. Order coffee in Muscat)…"
                  className="flex-1 min-w-0 px-3.5 py-3 text-base bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-[var(--ink-primary)]"
                />
                <button
                  type="button"
                  onClick={() => addGoal(goalInput)}
                  disabled={!goalInput.trim()}
                  className="inline-flex items-center px-4 py-2.5 bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-default)] rounded-xl hover:border-[var(--border-strong)] disabled:opacity-50 font-semibold text-sm"
                >
                  <Plus className="w-4 h-4 mr-1" aria-hidden="true" />
                  Add
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--ink-muted)]">Suggestions:</span>
                {SUGGESTED_GOALS.filter(
                  (suggestion) =>
                    !goals.some((g) => g.toLowerCase() === suggestion.toLowerCase())
                ).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => addGoal(suggestion)}
                    className="text-xs px-3.5 py-2 min-h-[36px] rounded-full border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
                  >
                    + {suggestion}
                  </button>
                ))}
              </div>
            </div>

            {/* Interface Theme Showcase */}
            <div className="pt-2 border-t border-[var(--border-default)]">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-secondary)] mb-2">
                <Palette className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                Interface Theme (Live Preview)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {themeOptions.map((option) => {
                  const selected = theme === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setTheme(option.id)}
                      className={`text-left p-3 rounded-2xl border transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[var(--ink-primary)]">
                          {option.label}
                        </span>
                        <span
                          className="w-4 h-4 rounded-full border border-[var(--border-strong)] shrink-0"
                          style={{ backgroundColor: option.themeColor }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] mt-1">
                        {option.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            </div>

            {/* Submit Actions */}
            <div className="pt-3 flex items-center justify-between sm:justify-end gap-3 border-t border-[var(--border-default)]">
              {isOnboarding ? (
                onboardingStep === 1 ? (
                  <button
                    type="button"
                    onClick={handleNextOnboardingStep}
                    disabled={saving || skipping}
                    className="w-full sm:w-auto px-6 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--accent-primary-ink)] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-full transition-colors disabled:opacity-50"
                  >
                    Continue
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setOnboardingStep(1)}
                      disabled={saving}
                      className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--ink-primary)] bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-full hover:border-[var(--border-strong)] transition-colors"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={saving || skipping}
                      className="flex-1 sm:flex-none px-6 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--accent-primary-ink)] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-full transition-colors disabled:opacity-50"
                    >
                      {saving ? 'Saving…' : 'Save & Continue to Dashboard'}
                    </button>
                  </>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => router.back()}
                    disabled={saving}
                    className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--ink-primary)] bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-full hover:border-[var(--border-strong)] transition-colors"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={saving || skipping}
                    className="px-6 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--accent-primary-ink)] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-full transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
