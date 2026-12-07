'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  LogOut,
  Settings,
  LayoutDashboard,
  BookOpen,
  ChevronDown,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

/**
 * Provides route-aware global navigation and user menu:
 * - Hidden on /auth
 * - High-contrast floating control on /
 * - Sticky top navigation bar on internal app routes
 */
export default function UserMenu() {
  const [session, setSession] = useState<Session | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname() || '/';
  const menuRef = useRef<HTMLDivElement>(null);
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    const getSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      setSession(session);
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

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    setIsOpen(false);
    router.push('/auth');
  };

  // No global header/floating sign-in on the auth page itself
  if (pathname === '/auth') {
    return null;
  }

  const displayName =
    (typeof session?.user?.user_metadata?.full_name === 'string' &&
      session.user.user_metadata.full_name) ||
    session?.user?.email?.split('@')[0] ||
    'Account';

  const dropdownContent = session && isOpen && (
    <div
      className="absolute right-0 mt-2 w-56 bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-gray-800 z-50"
      role="menu"
    >
      {session.user?.email && (
        <div className="px-4 py-2 text-xs text-gray-500 border-b border-gray-100 truncate">
          {session.user.email}
        </div>
      )}
      <Link
        href="/dashboard"
        className="flex items-center px-4 py-2 text-sm hover:bg-gray-100"
        onClick={() => setIsOpen(false)}
      >
        <LayoutDashboard className="w-4 h-4 mr-2 text-gray-500" />
        Dashboard
      </Link>
      <Link
        href="/curricula"
        className="flex items-center px-4 py-2 text-sm hover:bg-gray-100"
        onClick={() => setIsOpen(false)}
      >
        <BookOpen className="w-4 h-4 mr-2 text-gray-500" />
        Curricula
      </Link>
      <Link
        href="/settings"
        className="flex items-center px-4 py-2 text-sm hover:bg-gray-100"
        onClick={() => setIsOpen(false)}
      >
        <Settings className="w-4 h-4 mr-2 text-gray-500" />
        Profile &amp; Settings
      </Link>
      <div className="border-t border-gray-100 my-1" />
      <button
        onClick={handleLogout}
        className="w-full text-left flex items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50"
      >
        <LogOut className="w-4 h-4 mr-2" />
        Logout
      </button>
    </div>
  );

  // Floating high-contrast control on the marketing landing page
  if (pathname === '/') {
    if (!session) {
      return (
        <div className="fixed top-3 right-4 z-50">
          <Link
            href="/auth"
            className="inline-flex items-center py-2 px-4 bg-slate-900/65 backdrop-blur-md text-white text-sm font-medium rounded-full border border-white/25 shadow-md hover:bg-slate-900/85 transition-colors"
          >
            Sign In
          </Link>
        </div>
      );
    }

    return (
      <div className="fixed top-3 right-4 z-50" ref={menuRef}>
        <button
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 py-1.5 px-3 bg-slate-900/65 backdrop-blur-md rounded-full text-white border border-white/25 shadow-md hover:bg-slate-900/85 transition-colors text-sm font-medium"
          aria-label="User menu"
          aria-expanded={isOpen}
        >
          <User className="w-4 h-4" />
          <span className="hidden sm:inline max-w-[120px] truncate">{displayName}</span>
          <ChevronDown className="w-4 h-4" />
        </button>
        {dropdownContent}
      </div>
    );
  }

  // Sticky white app navigation bar for all internal routes
  const navLinks = session
    ? [
        { href: '/dashboard', label: 'Dashboard' },
        { href: '/curricula', label: 'Curricula' },
        { href: '/demo', label: 'Demo' },
      ]
    : [
        { href: '/', label: 'Home' },
        { href: '/demo', label: 'Try Demo' },
      ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            href={session ? '/dashboard' : '/'}
            className="font-arabic text-xl font-bold text-blue-700 hover:text-blue-800 shrink-0"
          >
            كليمة Kalima
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Primary navigation">
            {navLinks.map((link) => {
              const isActive =
                link.href === '/'
                  ? pathname === '/'
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="relative" ref={menuRef}>
          {!session ? (
            <Link
              href="/auth"
              className="inline-flex items-center py-2 px-4 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors shrink-0"
            >
              Sign In
            </Link>
          ) : (
            <>
              <button
                onClick={() => setIsOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 py-1.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 rounded-full text-sm font-medium transition-colors"
                aria-label="User menu"
                aria-expanded={isOpen}
              >
                <User className="w-4 h-4 text-gray-600" />
                <span className="hidden sm:inline max-w-[140px] truncate">{displayName}</span>
                <ChevronDown className="w-4 h-4 text-gray-500" />
              </button>
              {dropdownContent}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
