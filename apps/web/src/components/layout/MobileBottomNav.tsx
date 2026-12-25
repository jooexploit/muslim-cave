'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function MobileBottomNav() {
  const pathname = usePathname();

  const isHome = pathname === '/';
  const isExplore = pathname === '/explore' || pathname === '/browse';
  const isMusicFree = pathname === '/music-free';
  const isLibrary = pathname === '/library';

  return (
    <nav
      data-testid="mobile-bottomnav"
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-[#121212] border-t border-[#262626] z-40 flex items-center justify-around px-2 select-none shadow-heavy"
    >
      {/* 1. Home */}
      <Link
        href="/"
        className={`relative flex flex-col items-center justify-center flex-1 h-14 min-h-[48px] min-w-[48px] rounded-lg transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
          isHome ? 'text-brand-green font-bold' : 'text-[#a3a3a3] hover:text-white'
        }`}
        aria-label="Home"
        aria-current={isHome ? 'page' : undefined}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill={isHome ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={isHome ? '1' : '2.2'}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
        <span className="text-[10px] tracking-tight mt-0.5 font-medium">Home</span>
        {isHome && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-brand-green" />}
      </Link>

      {/* 2. Explore (Replaces Browse, moved to 2nd position) */}
      <Link
        href="/explore"
        className={`relative flex flex-col items-center justify-center flex-1 h-14 min-h-[48px] min-w-[48px] rounded-lg transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
          isExplore ? 'text-brand-green font-bold' : 'text-[#a3a3a3] hover:text-white'
        }`}
        aria-label="Explore"
        aria-current={isExplore ? 'page' : undefined}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polygon
            points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"
            fill={isExplore ? 'currentColor' : 'none'}
          />
        </svg>
        <span className="text-[10px] tracking-tight mt-0.5 font-medium">Explore</span>
        {isExplore && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-brand-green" />}
      </Link>

      {/* 3. Music-Free (Vocals Only) */}
      <Link
        href="/music-free"
        className={`relative flex flex-col items-center justify-center flex-1 h-14 min-h-[48px] min-w-[48px] rounded-lg transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
          isMusicFree ? 'text-brand-green font-bold' : 'text-[#a3a3a3] hover:text-white'
        }`}
        aria-label="Music-Free"
        aria-current={isMusicFree ? 'page' : undefined}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        <span className="text-[10px] tracking-tight mt-0.5 font-medium whitespace-nowrap">Music-Free</span>
        {isMusicFree && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-brand-green" />}
      </Link>

      {/* 4. Library */}
      <Link
        href="/library"
        className={`relative flex flex-col items-center justify-center flex-1 h-14 min-h-[48px] min-w-[48px] rounded-lg transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
          isLibrary ? 'text-brand-green font-bold' : 'text-[#a3a3a3] hover:text-white'
        }`}
        aria-label="Library"
        aria-current={isLibrary ? 'page' : undefined}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          {isLibrary && <path d="M12 6v6" stroke="currentColor" strokeWidth="2" />}
        </svg>
        <span className="text-[10px] tracking-tight mt-0.5 font-medium">Library</span>
        {isLibrary && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-brand-green" />}
      </Link>
    </nav>
  );
}
