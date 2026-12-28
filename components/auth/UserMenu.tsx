'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  LogOut,
  Settings,
  LayoutDashboard,
  BookOpen,
  Headphones,
  MessageCircle,
  Mic,
  ChevronDown,
  ArrowLeft,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import ThemeSwitcher from '@/components/theme/ThemeSwitcher';
import { useTabShell } from '@/components/tabs/TabShellContext';
import { getTabKeyFromPathname } from '@/lib/tabs/tabTypes';

/**
 * Provides route-aware global navigation, live theme switcher, and mobile bottom tab bar:
 * - Minimal back + theme header on /auth
 * - Unified top navigation on / and internal routes
 * - Sticky bottom tab bar on signed-in mobile learner routes (except /learn)
 */
export default function UserMenu() {
  const [session, setSession] = useState<Session | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const router = useRouter();
  const routerPathname = usePathname() || '/';
  const menuRef = useRef<HTMLDivElement>(null);
  const [supabase] = useState(() => createClient());
  const tabShell = useTabShell();
  const pathname = tabShell?.overlay
    ? tabShell.overlay.href.split('?')[0]
    : routerPathname;

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 6000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  useEffect(() => {
    const getSession = async () => {
      const {
        data: { session: activeSession },
      } = await supabase.auth.getSession();
      setSession(activeSession);
    };

    getSession().catch((err) =>
      console.error('Failed to fetch session on mount:', err)
    );

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, nextSession) => {
        setSession(nextSession);
      }
    );

    return () => subscription.unsubscribe();
  }, [supabase.auth]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleTabLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    isRouteActive: boolean
  ) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (isRouteActive) return;
    const tabKey = getTabKeyFromPathname(href);
    if (tabKey && tabShell?.navigateToTab(tabKey, href)) {
      event.preventDefault();
      setPendingHref(null);
      return;
    }
    setPendingHref(href);
  };

  const handleLogout = async () => {
    tabShell?.clearTabCache();
    const { error } = await supabase.auth.signOut();
    if (error) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    setIsOpen(false);
    router.push('/auth');
    router.refresh();
  };

  // Focused compact bar on /auth with theme preview selector still accessible
  if (pathname === '/auth') {
    return (
      <header className="sticky top-0 z-40 w-full bg-[var(--bg-header)] backdrop-blur-md border-b border-[var(--border-default)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Kalima</span>
          </Link>
          <ThemeSwitcher compact />
        </div>
      </header>
    );
  }

  const displayName =
    (typeof session?.user?.user_metadata?.full_name === 'string' &&
      session.user.user_metadata.full_name) ||
    session?.user?.email?.split('@')[0] ||
    'Account';

  const navLinks = session
    ? [
        { href: '/dashboard', label: 'Dashboard' },
        { href: '/curricula', label: 'Curricula' },
        { href: '/listen', label: 'Listen' },
        { href: '/practice', label: 'Practice' },
        { href: '/demo', label: 'Demo' },
      ]
    : [
        { href: '/', label: 'Home' },
        { href: '/demo', label: 'Try Demo' },
      ];

  const showMobileTabBar = Boolean(session) && pathname !== '/learn' && pathname !== '/';

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[var(--bg-header)] backdrop-blur-md border-b border-[var(--border-default)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-5 shrink-0">
            <Link
              href={session ? '/dashboard' : '/'}
              translate="no"
              className="inline-flex items-center gap-2 font-bold text-lg sm:text-xl text-[var(--accent-primary)] hover:opacity-90 shrink-0 whitespace-nowrap transition-opacity"
            >
              <span className="font-arabic text-2xl leading-none" aria-hidden="true">
                كليمة
              </span>
              <span className="tracking-tight text-[var(--ink-primary)]">Kalima</span>
            </Link>

            <nav
              className="hidden md:flex items-center gap-1"
              aria-label="Primary navigation"
            >
              {navLinks.map((link) => {
                const isActive =
                  link.href === '/'
                    ? pathname === '/'
                    : pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(e) => handleTabLinkClick(e, link.href, isActive)}
                    className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeSwitcher />

            {!session && pathname === '/' && (
              <Link
                href="/demo"
                className="hidden sm:inline-flex md:hidden items-center px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Try Demo
              </Link>
            )}

            <div className="relative" ref={menuRef}>
              {!session ? (
                <Link
                  href="/auth"
                  className="inline-flex items-center justify-center min-h-[38px] py-1.5 px-4 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] text-sm font-semibold rounded-full whitespace-nowrap transition-colors touch-manipulation"
                >
                  Sign In
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 min-h-[38px] py-1.5 px-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-default)] rounded-full text-sm font-medium transition-colors touch-manipulation"
                    aria-label="User menu"
                    aria-expanded={isOpen}
                  >
                    <User className="w-4 h-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                    <span className="hidden sm:inline max-w-[130px] truncate">{displayName}</span>
                    <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
                  </button>

                  {isOpen && (
                    <div
                      className="absolute right-0 mt-2 w-60 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-2xl shadow-lg py-1.5 text-[var(--ink-primary)] z-50"
                      role="menu"
                    >
                      {session.user?.email && (
                        <div className="px-4 py-2 text-xs text-[var(--ink-muted)] border-b border-[var(--border-default)] truncate">
                          {session.user.email}
                        </div>
                      )}
                      <Link
                        href="/dashboard"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={(e) => {
                          setIsOpen(false);
                          handleTabLinkClick(e, '/dashboard', pathname === '/dashboard');
                        }}
                      >
                        <LayoutDashboard className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Dashboard
                      </Link>
                      <Link
                        href="/curricula"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={(e) => {
                          setIsOpen(false);
                          handleTabLinkClick(e, '/curricula', pathname === '/curricula');
                        }}
                      >
                        <BookOpen className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Curricula
                      </Link>
                      <Link
                        href="/listen"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={(e) => {
                          setIsOpen(false);
                          handleTabLinkClick(e, '/listen', pathname === '/listen');
                        }}
                      >
                        <Headphones className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Listening Quiz
                      </Link>
                      <Link
                        href="/practice"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={(e) => {
                          setIsOpen(false);
                          handleTabLinkClick(e, '/practice', pathname === '/practice');
                        }}
                      >
                        <MessageCircle className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Build &amp; Roleplay
                      </Link>
                      <Link
                        href="/demo"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={() => setIsOpen(false)}
                      >
                        <Mic className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Voice Sandbox
                      </Link>
                      <Link
                        href="/settings"
                        className="flex items-center px-4 py-2.5 text-sm hover:bg-[var(--bg-subtle)] transition-colors"
                        onClick={(e) => {
                          setIsOpen(false);
                          handleTabLinkClick(e, '/settings', pathname === '/settings');
                        }}
                      >
                        <Settings className="w-4 h-4 mr-2.5 text-[var(--ink-muted)]" aria-hidden="true" />
                        Profile &amp; Settings
                      </Link>
                      <div className="border-t border-[var(--border-default)] my-1" />
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left flex items-center px-4 py-2.5 text-sm text-[var(--danger-ink)] hover:bg-[var(--danger-soft)] transition-colors"
                      >
                        <LogOut className="w-4 h-4 mr-2.5" aria-hidden="true" />
                        Logout
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {showMobileTabBar && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-header)] backdrop-blur-md border-t border-[var(--border-default)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 max-w-md mx-auto">
            {[
              { href: '/dashboard', label: 'Today', Icon: LayoutDashboard },
              { href: '/curricula', label: 'Tracks', Icon: BookOpen },
              { href: '/listen', label: 'Listen', Icon: Headphones },
              { href: '/practice', label: 'Practice', Icon: MessageCircle },
              { href: '/settings', label: 'Profile', Icon: Settings },
            ].map(({ href, label, Icon }) => {
              const isRouteActive =
                pathname === href || pathname.startsWith(`${href}/`);
              const isPending = pendingHref === href && !isRouteActive;
              const isHighlighted = pendingHref ? pendingHref === href : isRouteActive;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={isRouteActive ? 'page' : undefined}
                  onClick={(e) => handleTabLinkClick(e, href, isRouteActive)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors touch-manipulation active:scale-95 ${
                    isHighlighted
                      ? 'font-bold text-[var(--accent-primary)]'
                      : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {isHighlighted && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 h-[3px] w-8 rounded-b-full bg-[var(--accent-primary)] ${
                        isPending ? 'animate-pulse' : ''
                      }`}
                    />
                  )}
                  <span
                    className={`flex items-center justify-center px-3.5 py-1 rounded-full transition-colors ${
                      isHighlighted
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                        : 'border border-transparent'
                    } ${isPending ? 'animate-pulse' : ''}`}
                  >
                    <Icon
                      className="w-[18px] h-[18px]"
                      strokeWidth={isHighlighted ? 2.5 : 1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="leading-tight">{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
