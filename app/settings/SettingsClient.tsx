'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  DIALECT_OPTIONS,
  SUGGESTED_GOALS,
  normalizeGoals,
  upsertProfile,
} from '@/lib/services/profileService';
import type { ArabicDialect, UserLevel, UserProfile } from '@/types/agent';
import { Check, Plus, X, ArrowLeft, Sparkles } from 'lucide-react';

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

  const [name, setName] = useState(initialProfile.name);
  const [level, setLevel] = useState<UserLevel>(initialProfile.level);
  const [dialect, setDialect] = useState<ArabicDialect>(initialProfile.dialect);
  const [goals, setGoals] = useState<string[]>(initialProfile.goals);
  const [goalInput, setGoalInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<string | null>(loadError || null);
  const [warning, setWarning] = useState<string | null>(
    dialectColumnAvailable
      ? null
      : 'Note: Dialect preference could not be loaded because the profiles.dialect column is not yet configured in Supabase.'
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
        goals,
      });

      if (!result.dialectSaved) {
        setWarning(
          'Profile saved, except dialect preference requires the profiles.dialect column in Supabase.'
        );
      } else {
        setWarning(null);
      }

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
        goals,
      });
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

  return (
    <main className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {showOnboardingBanner && (
          <div className="mb-6 bg-blue-50 border border-blue-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <Sparkles className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-blue-900">
                  Welcome to Kalima! Let&apos;s personalize your Arabic tutor
                </h2>
                <p className="text-sm text-blue-800 mt-1">
                  Tell us your name, Arabic level, and preferred dialect so AI lessons adapt to you.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSkipOnboarding}
              disabled={saving || skipping}
              className="text-sm font-medium text-blue-700 hover:text-blue-900 underline shrink-0 disabled:opacity-50 self-start sm:self-center"
            >
              {skipping ? 'Skipping...' : 'Skip for now'}
            </button>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-md p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                {showOnboardingBanner ? 'Complete Your Profile' : 'Profile & Settings'}
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Manage your display name, skill level, spoken dialect, and learning goals.
              </p>
            </div>
            {!isOnboarding && (
              <Link
                href="/dashboard"
                className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Dashboard
              </Link>
            )}
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {error}
            </div>
          )}

          {warning && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              {warning}
            </div>
          )}

          {successMessage && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800 flex items-center justify-between">
              <span className="flex items-center font-medium">
                <Check className="w-4 h-4 mr-2" />
                {successMessage}
              </span>
              <Link href="/dashboard" className="text-green-900 underline font-semibold">
                Go to Dashboard
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Name & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-gray-700 mb-1">
                  Display Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
                  required
                />
              </div>
              <div>
                <label htmlFor="profile-email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={initialProfile.email}
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>
            </div>

            {/* Arabic Level */}
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-2">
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
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-sm text-gray-900">{option.label}</div>
                      <div className="text-xs text-gray-600 mt-1">{option.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preferred Dialect */}
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-2">
                Preferred Spoken Dialect
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DIALECT_OPTIONS.map((option) => {
                  const selected = dialect === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setDialect(option.value)}
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-sm text-gray-900">{option.label}</div>
                      <div className="text-xs text-gray-600 mt-1">{option.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Learning Goals */}
            <div>
              <label htmlFor="goal-input" className="block text-sm font-medium text-gray-700 mb-2">
                Learning Goals
              </label>

              {goals.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {goals.map((goal) => (
                    <span
                      key={goal}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm bg-blue-100 text-blue-800 font-medium"
                    >
                      {goal}
                      <button
                        type="button"
                        onClick={() => removeGoal(goal)}
                        className="text-blue-700 hover:text-blue-950 rounded-full p-0.5"
                        aria-label={`Remove goal ${goal}`}
                      >
                        <X className="w-3.5 h-3.5" />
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
                  placeholder="Add a learning goal (e.g. Order food naturally)"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
                />
                <button
                  type="button"
                  onClick={() => addGoal(goalInput)}
                  disabled={!goalInput.trim()}
                  className="inline-flex items-center px-4 py-2 bg-gray-100 text-gray-800 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50 font-medium text-sm"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Add
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-500">Suggestions:</span>
                {SUGGESTED_GOALS.filter(
                  (suggestion) =>
                    !goals.some((g) => g.toLowerCase() === suggestion.toLowerCase())
                ).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => addGoal(suggestion)}
                    className="text-xs px-2.5 py-1 rounded-full border border-gray-300 text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    + {suggestion}
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Actions */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-gray-100">
              {!isOnboarding && (
                <button
                  type="button"
                  onClick={() => router.back()}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={saving || skipping}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400"
              >
                {saving
                  ? 'Saving...'
                  : isOnboarding
                  ? 'Save & Continue to Dashboard'
                  : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
