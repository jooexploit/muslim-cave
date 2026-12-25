'use client';

import { ListenerTools } from './ListenerTools';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';

function TopBarContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [currentDir, setCurrentDir] = useState<'ltr' | 'rtl'>('ltr');
  const [searchVal, setSearchVal] = useState<string>('');

  const isExplorePage = pathname === '/explore' || pathname === '/browse';

  // Sync initial query if on /explore
  useEffect(() => {
    if (isExplorePage) {
      setSearchVal(searchParams.get('q') || '');
    } else {
      setSearchVal('');
    }
  }, [isExplorePage, searchParams]);

  // Sync direction and language from localStorage / document
  useEffect(() => {
    if (typeof document !== 'undefined') {
      try {
        const storedDir = localStorage.getItem('muslim_cave_dir') as 'ltr' | 'rtl' | null;
        if (storedDir === 'rtl' || storedDir === 'ltr') {
          document.documentElement.setAttribute('dir', storedDir);
          document.documentElement.setAttribute('lang', storedDir === 'rtl' ? 'ar' : 'en');
          setCurrentDir(storedDir);
          return;
        }
      } catch {
        // Safe fallback
      }
      const rootDir = (document.documentElement.getAttribute('dir') as 'ltr' | 'rtl') || 'ltr';
      setCurrentDir(rootDir);
    }
  }, []);

  const toggleDirection = () => {
    const nextDir = currentDir === 'ltr' ? 'rtl' : 'ltr';
    const nextLang = nextDir === 'rtl' ? 'ar' : 'en';
    setCurrentDir(nextDir);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('dir', nextDir);
      document.documentElement.setAttribute('lang', nextLang);
      try {
        localStorage.setItem('muslim_cave_dir', nextDir);
      } catch {
        // Safe fallback
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchVal.trim()) {
      router.push(`/explore?q=${encodeURIComponent(searchVal.trim())}`);
    } else {
      router.push('/explore');
    }
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 w-full bg-[#121212]/90 backdrop-blur-md border-b border-[#282828] h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-4 select-none">
      {/* 1. MOBILE BRAND IDENTITY (< md screens) */}
      <div className="flex md:hidden items-center gap-2">
        <Link
          href="/"
          className="flex items-center gap-2.5 group active:scale-95 transition-transform"
          aria-label="Muslim Cave Home"
        >
          <Image
            src="/brand/symbol-green-badge.svg"
            alt="Muslim Cave"
            width={32}
            height={32}
            priority
            unoptimized
            className="w-8 h-8 rounded-full object-contain shadow-sm group-hover:scale-105 transition-transform"
          />
          <span className="font-extrabold text-sm tracking-tight text-white group-hover:text-brand-green transition-colors">
            Muslim Cave
          </span>
        </Link>
      </div>

      {/* 2. DESKTOP HISTORY NAVIGATION & SEARCH PILL (>= md screens) */}
      <div className="hidden md:flex items-center gap-3 sm:gap-4 flex-1 max-w-2xl">
        {/* History Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="w-8 h-8 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="rtl:rotate-180"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => router.forward()}
            aria-label="Go forward"
            className="w-8 h-8 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="rtl:rotate-180"
              aria-hidden="true"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        {/* Desktop Global Search Pill Input */}
        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md relative group">
          <div className="absolute inset-y-0 start-0 flex items-center ps-3.5 pointer-events-none text-foreground-muted group-focus-within:text-white transition-colors">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <input
            type="search"
            value={searchVal}
            onChange={(e) => {
              setSearchVal(e.target.value);
              if (isExplorePage) {
                const val = e.target.value;
                router.replace(val ? `/explore?q=${encodeURIComponent(val)}` : '/explore');
              }
            }}
            onFocus={() => {
              if (!isExplorePage) {
                router.push('/explore');
              }
            }}
            placeholder="Search recitations, scholars, series, or topics..."
            className="w-full h-10 ps-10 pe-4 bg-surface-elevated hover:bg-surface-hover focus:bg-[#252525] border border-transparent focus:border-border-light text-sm text-white placeholder-foreground-muted rounded-full outline-none transition-all shadow-inset-border"
          />
        </form>
      </div>

      {/* 3. RIGHT ACTIONS: Language Toggle & Theme Indicator */}
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        <ListenerTools />
        <button
          type="button"
          onClick={toggleDirection}
          className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover text-xs font-semibold text-foreground-secondary hover:text-white border border-border-subtle transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green active:scale-95"
          aria-label={currentDir === 'ltr' ? 'Switch to Arabic layout' : 'التبديل إلى الإنجليزية'}
          title={currentDir === 'ltr' ? 'Switch to Arabic (RTL)' : 'Switch to English (LTR)'}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          <span className="font-bold">{currentDir === 'ltr' ? 'عربي' : 'EN'}</span>
        </button>


      </div>
    </header>
  );
}

export function TopBar() {
  return (
    <Suspense
      fallback={
        <header className="sticky top-0 z-30 w-full bg-[#121212]/85 backdrop-blur-md border-b border-[#282828] h-16 px-4 sm:px-6 flex items-center justify-between" />
      }
    >
      <TopBarContent />
    </Suspense>
  );
}
