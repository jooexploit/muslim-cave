'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useLibrary } from '@/contexts/LibraryContext';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { playlists, createPlaylist } = useLibrary();
  const [isCreating, setIsCreating] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const isHome = pathname === '/';
  const isExplore = pathname === '/explore' || pathname === '/browse';
  const isMusicFree = pathname === '/music-free';
  const isLibrary = pathname.startsWith('/library');

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setIsCreating(false);
    router.push(`/library?tab=playlists&id=${pl.id}`);
  };

  return (
    <aside
      aria-label="Sidebar Navigation"
      className="hidden md:flex flex-col w-[250px] flex-shrink-0 bg-[#121212] border-r border-[#262626] h-full select-none text-foreground"
    >
      {/* Brand Logo & Name */}
      <div className="p-5 pb-4 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green rounded-lg p-1 -m-1"
          aria-label="Muslim Cave Home"
        >
          <Image
            src="/brand/logo-horizontal-on-dark.svg"
            alt="Muslim Cave — Islamic Audio Sanctuary"
            width={148}
            height={44}
            priority
            unoptimized
            className="h-9 w-auto max-w-[170px] object-contain group-hover:brightness-110 transition-all duration-200"
          />
        </Link>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-6 scrollbar-thin scrollbar-thumb-[#262626]">
        {/* Primary 4 Destinations */}
        <nav className="space-y-1" aria-label="Primary navigation">
          {/* 1. Home */}
          <Link
            href="/"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
              isHome
                ? 'bg-surface-elevated text-brand-green shadow-sm'
                : 'text-[#a3a3a3] hover:text-white hover:bg-surface'
            }`}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill={isHome ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={isHome ? '1' : '2'}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            <span>Home</span>
          </Link>

          {/* 2. Explore */}
          <Link
            href="/explore"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
              isExplore
                ? 'bg-surface-elevated text-brand-green shadow-sm'
                : 'text-[#a3a3a3] hover:text-white hover:bg-surface'
            }`}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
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
            <span>Explore</span>
          </Link>

          {/* 3. Music-Free (Vocals Only AI) */}
          <Link
            href="/music-free"
            className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
              isMusicFree
                ? 'bg-surface-elevated text-brand-green shadow-sm'
                : 'text-[#a3a3a3] hover:text-white hover:bg-surface'
            }`}
          >
            <div className="flex items-center gap-3">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" x2="12" y1="19" y2="22" />
              </svg>
              <span>Music-Free</span>
            </div>
            <span className="text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-brand-green/20 text-brand-green border border-brand-green/30">
              AI
            </span>
          </Link>

          {/* 4. Library */}
          <Link
            href="/library"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
              isLibrary && pathname === '/library'
                ? 'bg-surface-elevated text-brand-green shadow-sm'
                : 'text-[#a3a3a3] hover:text-white hover:bg-surface'
            }`}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            <span>Library</span>
          </Link>
        </nav>

        {/* Your Personal Library Subsection */}
        <div className="pt-4 border-t border-[#262626]">
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
              Personal Sanctuary
            </span>
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              title="Create new playlist"
              aria-label="Create new playlist"
              className="p-1 rounded text-[#a3a3a3] hover:text-white hover:bg-surface-elevated transition-colors"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </div>

          {/* New Playlist Inline Input Form */}
          {isCreating && (
            <form onSubmit={handleCreatePlaylist} className="px-2 mb-3">
              <div className="flex items-center gap-1.5 bg-surface-elevated rounded-lg p-1.5 border border-brand-green shadow-inner">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Playlist title..."
                  autoFocus
                  className="bg-transparent text-xs text-white placeholder-[#737373] focus:outline-none flex-1 px-1 min-w-0"
                />
                <button
                  type="submit"
                  className="px-2 py-0.5 text-[11px] font-bold bg-brand-green text-black rounded hover:bg-brand-hover active:scale-95 transition-all"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="text-[#737373] hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              </div>
            </form>
          )}

          <nav className="space-y-1" aria-label="Library collections">
            <Link
              href="/library?tab=favorites"
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                pathname === '/library' && typeof window !== 'undefined' && window.location.search.includes('tab=favorites')
                  ? 'text-white bg-surface-elevated'
                  : 'text-[#a3a3a3] hover:text-white hover:bg-surface'
              }`}
            >
              <div className="w-5 h-5 rounded bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center flex-shrink-0 text-white">
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </div>
              <span>Liked Tracks</span>
            </Link>

            <Link
              href="/library?tab=history"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-[#a3a3a3] hover:text-white hover:bg-surface transition-colors"
            >
              <div className="w-5 h-5 rounded bg-surface-elevated flex items-center justify-center flex-shrink-0 text-[#a3a3a3]">
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <span>Recently Played</span>
            </Link>

            {/* Custom Playlists */}
            {playlists.length > 0 && (
              <div className="pt-2 pl-2 space-y-0.5 border-t border-[#222]">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#737373]">
                  Playlists ({playlists.length})
                </div>
                {playlists.map((pl) => (
                  <Link
                    key={pl.id}
                    href={`/library?tab=playlists&id=${pl.id}`}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-[#a3a3a3] hover:text-white hover:bg-surface transition-colors truncate group"
                  >
                    <span className="truncate group-hover:text-white">{pl.name}</span>
                    <span className="text-[10px] text-[#737373] font-mono ml-2">
                      {pl.items.length}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </nav>
        </div>
      </div>
    </aside>
  );
}
