'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';

export interface GlobalHeaderProps {
  isHealthy?: boolean;
}

export function GlobalHeader({ isHealthy = true }: GlobalHeaderProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [currentDir, setCurrentDir] = useState<'ltr' | 'rtl'>('ltr');

  // Sync document direction and restore user preference
  useEffect(() => {
    if (typeof document !== 'undefined') {
      try {
        const stored = localStorage.getItem('muslim_cave_dir') as 'ltr' | 'rtl' | null;
        if (stored === 'rtl' || stored === 'ltr') {
          document.documentElement.setAttribute('dir', stored);
          setCurrentDir(stored);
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
    setCurrentDir(nextDir);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('dir', nextDir);
      try {
        localStorage.setItem('muslim_cave_dir', nextDir);
      } catch {
        // Safe fallback
      }
    }
  };

  const handleSearchClick = () => {
    const catalogElement = document.getElementById('catalog-explorer');
    if (catalogElement) {
      catalogElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="w-full border-b border-border-subtle bg-background-base/90 backdrop-blur-md sticky top-0 z-40 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-18 flex items-center justify-between gap-4">
        {/* Branding */}
        <Link
          href="/"
          className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green rounded-lg p-1"
          aria-label="Muslim Cave Home"
        >
          {/* Desktop Horizontal Brand Logo */}
          <div className="hidden sm:block">
            <Image
              src="/brand/logo-horizontal-on-dark.svg"
              alt="Muslim Cave"
              width={148}
              height={44}
              priority
              unoptimized
              className="h-9 w-auto object-contain group-hover:brightness-110 transition-all duration-200"
            />
          </div>

          {/* Mobile Compact Emblem & Wordmark */}
          <div className="sm:hidden flex items-center gap-2">
            <Image
              src="/brand/symbol-green-badge.svg"
              alt="Muslim Cave"
              width={32}
              height={32}
              priority
              unoptimized
              className="w-8 h-8 rounded-full object-contain shadow-sm group-hover:scale-105 transition-transform"
            />
            <span className="font-extrabold text-base tracking-tight text-white group-hover:text-brand-green transition-colors">
              Muslim Cave
            </span>
          </div>
        </Link>

        {/* Desktop Quick Search Affordance */}
        <div className="hidden md:flex items-center flex-1 max-w-sm mx-4">
          <button
            type="button"
            onClick={handleSearchClick}
            aria-label="Jump to search and catalog filters"
            className="w-full flex items-center gap-2.5 px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-border-subtle hover:border-brand-green/50 text-foreground-secondary hover:text-white text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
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
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span className="truncate">Search reciters, surahs, lessons...</span>
          </button>
        </div>

        {/* Desktop Nav Links & Controls */}
        <div className="hidden lg:flex items-center gap-5">
          <nav aria-label="Main Navigation" className="flex items-center gap-4 text-sm font-semibold">
            <a
              href="#catalog-explorer"
              className="text-foreground-secondary hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green rounded px-2 py-1"
            >
              Catalog
            </a>
            <a
              href="#curated-series-heading"
              className="text-foreground-secondary hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green rounded px-2 py-1"
            >
              Series
            </a>
            <a
              href="#creators-heading"
              className="text-foreground-secondary hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green rounded px-2 py-1"
            >
              Reciters
            </a>
          </nav>

          <div className="h-4 w-[1px] bg-border-subtle" aria-hidden="true" />

          {/* LTR / RTL Direction Toggle */}
          <button
            type="button"
            onClick={toggleDirection}
            aria-label={`Switch layout direction, currently ${currentDir.toUpperCase()}`}
            title="Toggle LTR / RTL"
            className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white border border-border-subtle text-xs font-bold transition-all flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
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
              <path d="M4 12h16M4 12l6-6M4 12l6 6" />
            </svg>
            <span className="font-mono uppercase">{currentDir === 'ltr' ? 'عربي (RTL)' : 'LTR (English)'}</span>
          </button>

          {/* Platform Status Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-elevated border border-border-subtle">
            <span
              className={`w-2 h-2 rounded-full ${
                isHealthy ? 'bg-brand-green animate-pulse' : 'bg-status-warning'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-foreground-primary tracking-wide">
              {isHealthy ? 'Operational' : 'Connecting'}
            </span>
          </div>
        </div>

        {/* Mobile Actions: LTR/RTL Toggle + Hamburger Drawer Toggle */}
        <div className="flex lg:hidden items-center gap-2">
          {/* Mobile LTR / RTL Toggle */}
          <button
            type="button"
            onClick={toggleDirection}
            aria-label="Toggle LTR / RTL Layout"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white border border-border-subtle flex items-center justify-center text-xs font-bold font-mono uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            {currentDir === 'ltr' ? 'ع' : 'EN'}
          </button>

          {/* Hamburger Menu Toggle (Minimum 44x44px touch target) */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-label="Toggle navigation drawer"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-surface-elevated hover:bg-surface-hover text-white border border-border-subtle flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            {isMobileMenuOpen ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div
          role="dialog"
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-border-subtle bg-surface p-5 space-y-4 shadow-heavy animate-in slide-in-from-top-2 duration-200"
        >
          {/* Quick Search Button */}
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              handleSearchClick();
            }}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-surface-elevated border border-border-subtle text-foreground-secondary text-xs"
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
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span>Search reciters, surahs, lessons...</span>
          </button>

          {/* Navigation Links with 44px min tap height */}
          <nav aria-label="Mobile Menu Links" className="space-y-1">
            <a
              href="#catalog-explorer"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 py-2 rounded-lg text-white font-semibold hover:bg-surface-elevated transition-colors"
            >
              Audio Catalog
            </a>
            <a
              href="#curated-series-heading"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 py-2 rounded-lg text-white font-semibold hover:bg-surface-elevated transition-colors"
            >
              Curated Series
            </a>
            <a
              href="#creators-heading"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 py-2 rounded-lg text-white font-semibold hover:bg-surface-elevated transition-colors"
            >
              Reciters & Scholars
            </a>
          </nav>

          {/* Platform Status */}
          <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-foreground-secondary">
            <span>System Status:</span>
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isHealthy ? 'bg-brand-green animate-pulse' : 'bg-status-warning'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold text-white">
                {isHealthy ? 'Baseline Operational' : 'Connecting'}
              </span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
