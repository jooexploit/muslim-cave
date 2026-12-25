'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { ListenerProvider, ListenerNotice } from './ListenerTools';
import { TopBar } from './TopBar';
import { MobileBottomNav } from './MobileBottomNav';
import { AudioPlayerBar } from '@/components/player/AudioPlayerBar';

export interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="flex pt-[env(safe-area-inset-top)] h-[100dvh] w-screen overflow-hidden bg-background-base text-foreground antialiased selection:bg-brand-green selection:text-black">
      {/* 260px Desktop Sidebar (Hidden on mobile) */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
        {/* TopBar with brand banner on mobile, and history nav & search pill on desktop */}
        <ListenerProvider>
          <TopBar />
          <ListenerNotice />

          {/* Scrollable Main Content Canvas with overscroll containment and safe bottom padding */}
          <div
            id="main-scroll-canvas"
            className="flex-1 overflow-y-auto overflow-x-hidden pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-28 overscroll-contain focus:outline-none scroll-smooth"
          >
            {children}
          </div>
        </ListenerProvider>
      </div>

      {/* Redesigned Global Audio Player */}
      <AudioPlayerBar />

      {/* Fixed Mobile Bottom Navigation (< 768px) */}
      <MobileBottomNav />
    </div>
  );
}
