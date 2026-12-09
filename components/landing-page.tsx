'use client';

import React, { useState, useEffect } from 'react';
import { Mic, ArrowRight, CheckCircle2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

const LandingPage: React.FC = () => {
  const [isNavScrolled, setIsNavScrolled] = useState(false);
  const [isBetaModalOpen, setIsBetaModalOpen] = useState(false);
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submittingWaitlist, setSubmittingWaitlist] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [waitlistSuccess, setWaitlistSuccess] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const handleScroll = () => {
      setIsNavScrolled(window.scrollY > 50);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsBetaModalOpen(false);
      }
    };

    window.addEventListener('scroll', handleScroll);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleDemo = () => {
    router.push('/demo');
  };

  const handleJoinBeta = () => {
    setWaitlistError(null);
    setWaitlistSuccess(null);
    setIsBetaModalOpen(true);
  };

  const closeBetaModal = () => {
    setIsBetaModalOpen(false);
    setWaitlistError(null);
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistError(null);

    const trimmedEmail = waitlistEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setWaitlistError('Please enter a valid email address.');
      return;
    }

    setSubmittingWaitlist(true);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          name: waitlistName.trim() || undefined,
          website: honeypot,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setWaitlistError(data.error || 'Could not join waitlist. Please try again.');
        return;
      }

      setWaitlistSuccess(
        data.message || "You're on the Kalima beta waitlist! We'll be in touch soon."
      );
      setWaitlistName('');
      setWaitlistEmail('');
      setHoneypot('');
    } catch {
      setWaitlistError('Network error while joining waitlist. Please try again.');
    } finally {
      setSubmittingWaitlist(false);
    }
  };

  const features = [
    {
      icon: '🌴',
      title: 'Built for GCC Daily Life',
      description: 'Focused on practical Gulf (Khaleeji) and Omani spoken Arabic for ordering coffee, riding taxis, navigating souqs, and everyday work conversations.',
    },
    {
      icon: '🗣️',
      title: 'Speak From Day One',
      description: 'Short, phone-friendly voice and text drills designed to get you speaking real phrases right away instead of memorizing textbook grammar tables.',
    },
    {
      icon: '🎧',
      title: 'Listen & Shadow Naturally',
      description: 'Hear every Arabic phrase clearly alongside transliteration and English meaning so you can practice anywhere on your phone.',
    },
    {
      icon: '🇴🇲',
      title: 'Gulf & Omani Context',
      description: 'Tailored to real conversations across the UAE, Saudi Arabia, Oman, Qatar, Kuwait, and Bahrain — not just formal newsroom Arabic.',
    },
    {
      icon: '📱',
      title: 'Mobile-First Web Beta',
      description: 'Open on iPhone Safari or Android Chrome with zero app-store install friction — save your progress across devices.',
    },
    {
      icon: '🧭',
      title: 'Gentle Guided Feedback',
      description: 'See word-by-word comparison against target phrases and follow clear conversational hints to build confidence step by step.',
    },
  ];

  const gccTracks = [
    {
      badge: 'Visitor Survival',
      title: '7-Day Essentials',
      description: 'Airport greetings, Careem & taxi directions, ordering karak/coffee, souq prices, and polite cultural replies.',
    },
    {
      badge: 'Expat Daily Life',
      title: 'Living & Working in the GCC',
      description: 'Building security, deliveries, clinic visits, office small talk, and majlis hospitality etiquette.',
    },
    {
      badge: 'Omani Track',
      title: 'Everyday Omani Expressions',
      description: 'Local greetings, polite phrases, and everyday spoken vocabulary used across Muscat and Oman.',
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Navigation */}
      <nav
        className={`fixed top-0 w-full z-40 transition-all duration-300 ${
          isNavScrolled ? 'bg-white/95 backdrop-blur-md shadow-lg' : 'bg-transparent'
        }`}
      >
        <div className="container mx-auto px-4">
          <div className="flex justify-between items-center h-16">
            <div
              className={`font-arabic text-xl font-bold transition-colors ${
                isNavScrolled ? 'text-blue-600' : 'text-white'
              }`}
            >
              كليمة Kalima
            </div>
            <div className="hidden md:flex space-x-8 md:pr-32">
              {['Features', 'Demo', 'Pricing', 'Contact'].map((item) => (
                <button
                  key={item}
                  onClick={() => scrollToSection(item.toLowerCase())}
                  className={`font-medium transition-colors hover:text-blue-600 ${
                    isNavScrolled ? 'text-gray-700' : 'text-white'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 flex items-center justify-center relative overflow-hidden">
        <div className="absolute top-20 left-10 text-white/10 text-6xl font-arabic animate-bounce">مرحبا</div>
        <div className="absolute top-60 right-10 text-white/10 text-6xl font-arabic animate-bounce delay-1000">شكرا</div>
        <div className="absolute bottom-20 left-20 text-white/10 text-6xl font-arabic animate-bounce delay-2000">أهلا</div>
        <div className="text-center text-white px-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-white/15 border border-white/25 mb-5">
            Early Beta • Gulf &amp; Omani Focus
          </span>
          <h1 className="text-4xl md:text-6xl font-bold mb-6">Speak Arabic with confidence</h1>
          <div className="font-arabic text-2xl md:text-4xl mb-6 opacity-95" dir="rtl">
            تكلّم بالعربية بثقة — للعرب المقيمين والزائرين في الخليج وعُمان
          </div>
          <p className="text-lg md:text-xl mb-8 max-w-2xl mx-auto opacity-90">
            Mobile-first spoken Arabic practice built for GCC expats and visitors — start with real Gulf (Khaleeji) and Omani everyday phrases, listen clearly, and role-play common daily situations.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => router.push('/demo')}
              className="bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white px-8 py-4 rounded-full font-semibold text-lg transition-all hover:scale-105 hover:shadow-xl flex items-center justify-center"
            >
              Try the AI Agent
              <ArrowRight className="ml-2 w-5 h-5" />
            </button>
            <button
              onClick={() => router.push('/auth')}
              className="bg-white/20 hover:bg-white/30 text-white px-8 py-4 rounded-full font-semibold text-lg transition-all hover:scale-105 backdrop-blur-sm border border-white/30"
            >
              Start Learning
            </button>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 bg-gradient-to-b from-gray-50 to-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Features</h2>
            <p className="max-w-xl mx-auto text-gray-600">
                Explore the key features that make Kalima a conversational, voice-first Arabic learning platform.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-12 max-w-6xl mx-auto">
              {features.map(({ icon, title, description }) => (
                <div key={title} className="bg-white rounded-lg shadow-lg p-8 text-center hover:shadow-2xl transition-shadow">
                  <div className="text-5xl mb-6">{icon}</div>
                  <h3 className="text-xl font-semibold mb-3">{title}</h3>
                  <p className="text-gray-600">{description}</p>
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* Demo Section */}
      <section id="demo" className="py-20 bg-white">
        <div className="container mx-auto px-4 text-center max-w-3xl">
          <h2 className="text-3xl font-bold mb-6">Try a Demo</h2>
          <p className="mb-6 text-gray-700">
            Click the button below to simulate recording your voice and getting instant AI feedback.
          </p>
          <button
            onClick={handleDemo}
            className="inline-flex items-center bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-full font-semibold transition"
          >
            <Mic className="mr-2 w-6 h-6" />
            Record & Analyze
          </button>
        </div>
      </section>

      {/* GCC Focus Section */}
      <section className="py-20 bg-gray-50">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Designed for Expats &amp; Visitors in the GCC</h2>
            <p className="text-gray-600 max-w-2xl mx-auto">
              Currently in early beta as we roll out Gulf (Khaleeji) and Omani spoken packs alongside mobile-friendly practice.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {gccTracks.map(({ badge, title, description }) => (
              <div key={title} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 mb-3">
                  {badge}
                </span>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{title}</h3>
                <p className="text-sm text-gray-600">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 bg-white">
        <div className="container mx-auto px-4 max-w-3xl text-center">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-blue-100 text-blue-700 mb-3">
            Beta Access
          </span>
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Free during Beta</h2>
          <p className="text-gray-600 mb-8 max-w-xl mx-auto">
            Try guided Arabic phrase practice, interactive voice/text roleplay, and streak tracking on mobile or desktop at no cost while we validate the GCC &amp; Omani beta.
          </p>
          <div className="bg-white rounded-2xl shadow-md border border-gray-200 p-8 max-w-md mx-auto">
            <div className="text-4xl font-bold text-blue-600 mb-2">$0</div>
            <p className="text-sm text-gray-500 mb-6">Free during early beta (no card required)</p>
            <ul className="text-sm text-gray-700 space-y-2.5 text-left mb-6">
              <li>• Structured Arabic starter lessons and phrase audio playback</li>
              <li>• Voice &amp; text conversation practice with gentle hints</li>
              <li>• Expanding Gulf (Khaleeji) &amp; Omani GCC focus</li>
              <li>• Lesson completion scores and activity tracking</li>
            </ul>
            <button
              onClick={() => router.push('/auth')}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-full transition"
            >
              Start Learning Free
            </button>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-16 bg-gradient-to-br from-blue-600 to-purple-700 text-white text-center">
        <div className="container mx-auto px-4 max-w-xl">
          <h2 className="text-3xl font-bold mb-6">Stay Updated</h2>
          <p className="mb-6 opacity-90">
            Join our mailing list to get the latest updates about Kalima’s launch and new features.
          </p>
          <button
            onClick={handleJoinBeta}
            className="bg-white text-blue-700 font-semibold px-8 py-3 rounded-full hover:bg-gray-100 transition"
          >
            Join Beta
          </button>
        </div>
      </section>

      {/* Beta Waitlist Modal */}
      {isBetaModalOpen && (
        <div
          onClick={closeBetaModal}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="beta-modal-title"
          aria-describedby="beta-modal-description"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 text-gray-900 shadow-2xl relative"
          >
            <button
              type="button"
              onClick={closeBetaModal}
              aria-label="Close"
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1 rounded"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 id="beta-modal-title" className="text-xl font-bold mb-2">
              Join the Beta!
            </h3>
            <p id="beta-modal-description" className="text-sm text-gray-600 mb-5">
              Leave your email to get early access updates, new Arabic dialects, and feature drops during beta.
            </p>

            {waitlistSuccess ? (
              <div className="space-y-4">
                <div className="p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-3 text-green-900">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                  <p className="text-sm font-medium">{waitlistSuccess}</p>
                </div>
                <button
                  type="button"
                  onClick={closeBetaModal}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-lg transition"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleWaitlistSubmit} noValidate className="space-y-4">
                {waitlistError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {waitlistError}
                  </div>
                )}

                <div>
                  <label htmlFor="waitlist-name" className="block text-sm font-medium text-gray-700 mb-1">
                    Name <span className="text-gray-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="waitlist-name"
                    type="text"
                    value={waitlistName}
                    onChange={(e) => setWaitlistName(e.target.value)}
                    placeholder="Your name"
                    maxLength={80}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
                  />
                </div>

                <div>
                  <label htmlFor="waitlist-email" className="block text-sm font-medium text-gray-700 mb-1">
                    Email address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="waitlist-email"
                    type="email"
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
                  />
                </div>

                <input
                  type="text"
                  name="website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="sr-only"
                />

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeBetaModal}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingWaitlist}
                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 rounded-lg transition"
                  >
                    {submittingWaitlist ? 'Joining...' : 'Join Waitlist'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;