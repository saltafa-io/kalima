'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Globe,
  MapPin,
  Mic,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';

interface ShowcasePhrase {
  id: string;
  tag: string;
  situation: string;
  dialectLabel: string;
  speechLang: string;
  arabic: string;
  arabicVocalized: string;
  transliteration: string;
  english: string;
  culturalNote: string;
}

const LANDING_PHRASES: ShowcasePhrase[] = [
  {
    id: 'taxi',
    tag: 'Visitor · Taxi',
    situation: 'Guiding your Careem or taxi driver',
    dialectLabel: 'Gulf Shared',
    speechLang: 'ar-AE',
    arabic: 'سيدة، بعدين يمين ووقف هنا.',
    arabicVocalized: 'سِيدَة، بَعْدِين يَمِين وَوَقِّفْ هِنَا.',
    transliteration: 'Sayda, ba‘dayn yameen wa waqqif hina.',
    english: 'Straight ahead, then right and stop here.',
    culturalNote: '"Sayda" (straight) and "waqqif hina" (stop here) are the fastest words you will use daily across UAE, Qatar, Kuwait, Bahrain, and Oman.',
  },
  {
    id: 'omani',
    tag: 'Oman · Souq',
    situation: 'Warm Muscat greeting & friendly chat',
    dialectLabel: 'Omani',
    speechLang: 'ar-OM',
    arabic: 'هلا والله، مو أخبارك؟ واجد زين.',
    arabicVocalized: 'هَلَا وَاللَّه، مُو أَخْبَارَك؟ وَاجِدْ زَيْن.',
    transliteration: 'Hala wallah, mo akhbarak? Wajid zayn.',
    english: 'Hey there, how are things? Very good.',
    culturalNote: 'Omani Arabic pairs distinctive calm warmth with words like "mo akhbarak" (how are things?) and "wajid" (very / a lot).',
  },
  {
    id: 'building',
    tag: 'Expat · Home',
    situation: 'Talking to reception or a delivery rider',
    dialectLabel: 'Gulf',
    speechLang: 'ar-AE',
    arabic: 'خليه عند الاستقبال، يعطيك العافية.',
    arabicVocalized: 'خَلِّيهْ عِنْد الاِسْتِقْبَال، يَعْطِيكْ الْعَافِيَة.',
    transliteration: 'Khallih ‘ind al-istiqbal, ya‘tik al-afiyah.',
    english: 'Leave it at reception, thank you for your help.',
    culturalNote: '"Ya‘tik al-afiyah" shows warm appreciation for concierge staff, drivers, and technicians.',
  },
  {
    id: 'office',
    tag: 'Office · Team',
    situation: 'Morning check-in with GCC colleagues',
    dialectLabel: 'Workplace',
    speechLang: 'ar-AE',
    arabic: 'صباح النور، تفضل قهوة قبل الاجتماع؟',
    arabicVocalized: 'صَبَاح النُّور، تَفَضَّلْ قَهْوَة قَبْل الاِجْتِمَاع؟',
    transliteration: 'Sabah an-nur, tfaḍḍal qahwa qabl al-ijtima‘?',
    english: 'Good morning, would you like coffee before the meeting?',
    culturalNote: 'Gulf office culture values hospitality first — a quick Arabic greeting sets the tone before English slides start.',
  },
];

const STARTER_TRACKS = [
  {
    title: 'GCC Visitor Survival',
    tag: 'Visitor · 7-Day Pack',
    desc: 'Airport arrival, taxis, ordering karak, polite replies, and directions.',
    Icon: Compass,
  },
  {
    title: 'Everyday Omani Arabic',
    tag: 'Oman · Muscat',
    desc: 'Warm greetings, essential Omani vocabulary (wajid, baghayt, hayn), and Muttrah Souq phrases.',
    Icon: MapPin,
  },
  {
    title: 'GCC Expat Daily Life',
    tag: 'Expat · Settlement',
    desc: 'Building security, AC maintenance, clinic appointments, and pharmacy essentials.',
    Icon: Globe,
  },
  {
    title: 'GCC Office & Workplace',
    tag: 'Workplace · Teams',
    desc: 'Morning hospitality, meetings, deadlines, emails, and courteous client check-ins.',
    Icon: Building2,
  },
  {
    title: 'Reading GCC Signs & Menus',
    tag: 'MSA Bridge · Reading',
    desc: 'Airport gates, exits, receipts, VAT lines, and store open/closed signs.',
    Icon: Sparkles,
  },
];

export default function LandingPage() {
  const [selectedPhraseId, setSelectedPhraseId] = useState<string>(LANDING_PHRASES[0].id);
  const [showHarakat, setShowHarakat] = useState<boolean>(true);
  const [showWaitlistModal, setShowWaitlistModal] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistName, setWaitlistName] = useState('');
  const [honeypotWebsite, setHoneypotWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [waitlistSuccess, setWaitlistSuccess] = useState<string | null>(null);

  const activePhrase =
    LANDING_PHRASES.find((p) => p.id === selectedPhraseId) || LANDING_PHRASES[0];

  const openModal = () => {
    setWaitlistError(null);
    setWaitlistSuccess(null);
    setShowWaitlistModal(true);
  };

  const closeModal = () => {
    setShowWaitlistModal(false);
    setWaitlistError(null);
  };

  useEffect(() => {
    if (!showWaitlistModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowWaitlistModal(false);
        setWaitlistError(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showWaitlistModal]);

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistError(null);

    const trimmedEmail = waitlistEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setWaitlistError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          name: waitlistName.trim(),
          source: 'landing-beta',
          website: honeypotWebsite,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setWaitlistError(data?.error || 'Could not save your signup right now. Please try again.');
        return;
      }

      setWaitlistSuccess(
        data?.message || "You're on the Kalima beta waitlist! We'll be in touch soon."
      );
      setWaitlistEmail('');
      setWaitlistName('');
    } catch {
      setWaitlistError('Network error while saving your signup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] pb-16">
      {/* Hero Section */}
      <section
        className="border-b border-[var(--border-default)]"
        style={{ background: 'var(--hero-surface)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Headline Column */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>GCC Early Beta · Gulf, Omani &amp; Workplace</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--ink-primary)] text-balance leading-[1.12]">
                Speak Arabic with confidence
              </h1>

              <p className="text-base sm:text-lg text-[var(--ink-secondary)] leading-relaxed max-w-xl">
                Built for expats and visitors in the UAE, Oman, Saudi Arabia, Qatar, Kuwait, and Bahrain. Practice real taxi, café, clinic, and office Gulf Arabic in minutes a day.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1">
                <Link
                  href="/demo"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold shadow-sm transition-colors touch-manipulation"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Try Live Voice Demo</span>
                </Link>

                <Link
                  href="/auth"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-default)] font-semibold transition-colors touch-manipulation"
                >
                  <span>Start Free with Google</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <button
                  type="button"
                  onClick={openModal}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-full bg-[var(--accent-secondary-soft)] hover:opacity-90 text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] font-semibold transition-opacity touch-manipulation"
                >
                  Join Beta
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  No card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  Gulf &amp; Omani dialects
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  Mobile-first voice practice
                </span>
              </div>
            </div>

            {/* Right Interactive 30-Second Phrase Deck */}
            <div className="lg:col-span-6">
              <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink-primary)]">
                      Try a Demo Phrase Right Now
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Tap a situation, toggle vowels, and hear how locals actually say it
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHarakat((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] hover:text-[var(--ink-primary)] transition-colors"
                  >
                    {showHarakat ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{showHarakat ? 'Hide Harakat' : 'Show Harakat'}</span>
                  </button>
                </div>

                {/* Situation Switcher */}
                <div className="flex flex-wrap gap-2">
                  {LANDING_PHRASES.map((phrase) => {
                    const isSelected = phrase.id === activePhrase.id;
                    return (
                      <button
                        key={phrase.id}
                        type="button"
                        onClick={() => setSelectedPhraseId(phrase.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors touch-manipulation ${
                          isSelected
                            ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {phrase.tag}
                      </button>
                    );
                  })}
                </div>

                {/* Phrase Display Surface */}
                <div className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-default)] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--ink-muted)] font-medium">
                      {activePhrase.situation}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] font-semibold">
                      {activePhrase.dialectLabel}
                    </span>
                  </div>

                  <p
                    className="text-2xl sm:text-3xl font-arabic font-semibold text-[var(--ink-primary)] text-right leading-relaxed py-1"
                    dir="rtl"
                  >
                    {showHarakat ? activePhrase.arabicVocalized : activePhrase.arabic}
                  </p>

                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      {activePhrase.english}
                    </p>
                    <p className="text-xs italic text-[var(--ink-muted)]">
                      {activePhrase.transliteration}
                    </p>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)]">
                    <ArabicSpeakButton
                      text={activePhrase.arabicVocalized}
                      lang={activePhrase.speechLang}
                      label="Listen"
                      disableServerFallback
                    />
                    <Link
                      href="/demo"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                    >
                      <span>Practice speaking in Voice Lab</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] px-3.5 py-2.5 text-xs text-[var(--accent-secondary-ink)] leading-relaxed">
                  <span className="font-semibold">Local tip:</span> {activePhrase.culturalNote}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Sections */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16 pt-12 sm:pt-16">
        {/* GCC Curated Tracks */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)] text-balance">
                Designed for Expats &amp; Visitors in the GCC
              </h2>
              <p className="text-sm sm:text-base text-[var(--ink-secondary)] max-w-2xl">
                Five focused starter tracks replacing textbook drills with practical Gulf, Omani, and office conversations.
              </p>
            </div>
            <Link
              href="/auth"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline shrink-0"
            >
              <span>Unlock all 5 tracks</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {STARTER_TRACKS.map(({ title, tag, desc, Icon }) => (
              <div
                key={title}
                className="surface-card rounded-2xl p-5 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)]">
                      {tag}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[var(--ink-primary)]">{title}</h3>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
              Features
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
              Everything tuned for one-handed phone practice before meetings, errands, or flights.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="surface-card rounded-2xl p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center">
                <Volume2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Gulf &amp; Omani Voice AI</h3>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Practice natural spoken replies calibrated to UAE, Saudi, Qatar, Kuwait, Bahrain, or Muscat Omani Arabic.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] flex items-center justify-center">
                <Mic className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Pronunciation Feedback</h3>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Record short Arabic phrases cleanly in Safari or Chrome and get immediate transcript comparison and gentle tips.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-primary)] flex items-center justify-center">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Harakat &amp; Cultural Notes</h3>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Toggle beginner vowel marks anytime and learn when locals actually say each phrase in real life.
              </p>
            </div>
          </div>
        </section>

        {/* Try a Demo Banner */}
        <section className="surface-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="inline-block text-xs font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
              No Sign-Up Needed
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
              Try a Demo
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
              Jump into our interactive Pocket Voice Lab with greetings, Omani check-ins, coffee orders, and GCC office scenarios.
            </p>
          </div>
          <Link
            href="/demo"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors shrink-0 touch-manipulation"
          >
            <span>Open Interactive Demo</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </section>

        {/* Free During Beta / Early Access CTA */}
        <section className="surface-card rounded-3xl p-6 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
            Free during Beta
          </h2>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)] max-w-2xl mx-auto">
            Sign in with Google for 15 daily AI conversation turns, saved lesson chats, and GCC timezone streaks — or join our beta waitlist for upcoming offline audio packs.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Link
              href="/auth"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors"
            >
              Start Learning Free
            </Link>
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] text-[var(--ink-primary)] border border-[var(--border-default)] font-semibold transition-colors"
            >
              Join Beta
            </button>
          </div>
        </section>
      </div>

      {/* Beta Waitlist Modal */}
      {showWaitlistModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="beta-waitlist-title"
        >
          <div className="surface-card rounded-3xl max-w-md w-full p-6 sm:p-7 relative text-[var(--ink-primary)]">
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close"
              className="absolute top-4 right-4 p-2 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <h3 id="beta-waitlist-title" className="text-2xl font-bold mb-2">
              Join the Beta!
            </h3>
            <p className="text-sm text-[var(--ink-secondary)] mb-5">
              We&apos;re adding new GCC &amp; Omani audio packs weekly. Leave your email for early updates or sign in now with Google.
            </p>

            {waitlistSuccess ? (
              <div className="space-y-4">
                <div
                  role="status"
                  aria-live="polite"
                  className="p-4 bg-[var(--success-soft)] border border-[var(--success-border)] rounded-xl text-[var(--success-ink)] text-sm font-medium"
                >
                  {waitlistSuccess}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors"
                  >
                    Done
                  </button>
                  <Link
                    href="/auth"
                    className="flex-1 py-2.5 px-4 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-center text-[var(--ink-primary)] font-semibold hover:opacity-90 transition-opacity"
                  >
                    Sign In Now
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleWaitlistSubmit} noValidate className="space-y-4">
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="waitlist-website">Website</label>
                  <input
                    id="waitlist-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypotWebsite}
                    onChange={(e) => setHoneypotWebsite(e.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="waitlist-name"
                    className="block text-sm font-semibold text-[var(--ink-secondary)] mb-1"
                  >
                    Name (optional)
                  </label>
                  <input
                    id="waitlist-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={waitlistName}
                    onChange={(e) => setWaitlistName(e.target.value)}
                    placeholder="Your name…"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="waitlist-email"
                    className="block text-sm font-semibold text-[var(--ink-secondary)] mb-1"
                  >
                    Email address
                  </label>
                  <input
                    id="waitlist-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="you@example.com…"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)]"
                  />
                </div>

                {waitlistError && (
                  <p role="alert" className="text-sm text-[var(--danger-ink)]">
                    {waitlistError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 text-[var(--accent-primary-ink)] font-semibold transition-colors"
                >
                  {submitting ? 'Saving…' : 'Join Waitlist'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
