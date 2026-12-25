'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useAdminAuth } from '@/contexts/AdminAuthContext';

interface NavItem {
  name: string;
  nameAr: string;
  href: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { name: 'Overview', nameAr: 'نظرة عامة', href: '/admin', icon: '📊' },
  { name: 'System Health & Queue', nameAr: 'صحة النظام وقائمة الانتظار', href: '/admin/monitoring', icon: '⚡' },
  { name: 'Listener insights', nameAr: 'آراء المستمعين والإحصاءات', href: '/admin/insights', icon: '◉' },
  { name: 'Audio Library', nameAr: 'المكتبة الصوتية', href: '/admin/audio-items', icon: '🎵' },
  { name: 'Live Radio', nameAr: 'الإذاعات المباشرة', href: '/admin/radio-stations', icon: '📻' },
  { name: 'Quran Sources', nameAr: 'مصادر القرآن', href: '/admin/quran', icon: '📖' },
  { name: 'Categories', nameAr: 'التصنيفات', href: '/admin/categories', icon: '📁' },
  { name: 'Creators', nameAr: 'المنشدون والقراء', href: '/admin/creators', icon: '🎙️' },
  { name: 'Series', nameAr: 'السلاسل', href: '/admin/series', icon: '📚' },
  { name: 'Browse Sections', nameAr: 'أقسام التصفح', href: '/admin/browse', icon: '🧭' },
  { name: 'Music-Free AI', nameAr: 'عزل الصوت الذكي', href: '/admin/music-free', icon: '🎙️' },
  { name: 'Validation & Ingest', nameAr: 'فحص الصوت والرفع', href: '/admin/validation', icon: '🛡️' },
  { name: 'Audit Logs', nameAr: 'سجل العمليات', href: '/admin/audit-logs', icon: '📋' },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading, logout } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [isRtl, setIsRtl] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (!isLoading && !user && !isLoginPage) {
      router.push('/admin/login');
    }
  }, [isLoading, user, isLoginPage, router]);

  // If on login page, render clean container without sidebar
  if (isLoginPage) {
    return <div className="min-h-screen bg-black text-white">{children}</div>;
  }

  // Loading skeleton while validating session
  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative w-12 h-12 flex items-center justify-center">
            <Image
              src="/brand/symbol-green-badge.svg"
              alt="Muslim Cave"
              width={40}
              height={40}
              priority
              unoptimized
              className="w-10 h-10 rounded-full animate-pulse object-contain"
            />
            <div className="absolute inset-0 border-2 border-brand-green/30 border-t-brand-green rounded-full animate-spin" />
          </div>
          <p className="text-xs font-mono tracking-wider text-white/60 uppercase">Verifying Super Admin session...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-black text-white flex flex-col md:flex-row antialiased"
    >
      {/* Mobile Top Bar */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-white/10 bg-neutral-950">
        <Link href="/admin" className="flex items-center gap-2">
          <Image
            src="/brand/symbol-green-badge.svg"
            alt="Muslim Cave"
            width={24}
            height={24}
            unoptimized
            className="w-6 h-6 rounded-full object-contain"
          />
          <span className="font-bold text-sm tracking-wider text-white">
            MUSLIM CAVE
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-brand-green font-mono">
            ADMIN
          </span>
        </Link>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 text-white/80 hover:text-white"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? '✕' : '☰'}
        </button>
      </header>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } md:block w-full md:w-64 bg-neutral-950 border-r border-white/10 flex-shrink-0 flex flex-col justify-between`}
      >
        <div>
          {/* Logo / Header */}
          <div className="p-4 border-b border-white/10 hidden md:flex items-center justify-between">
            <Link href="/admin" className="flex items-center gap-2">
              <Image
                src="/brand/logo-horizontal-on-dark.svg"
                alt="Muslim Cave Admin"
                width={130}
                height={38}
                priority
                unoptimized
                className="h-7 w-auto object-contain"
              />
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-brand-green font-mono uppercase font-bold tracking-wider">
                ADMIN
              </span>
            </Link>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded text-sm transition-colors ${
                    isActive
                      ? 'bg-white text-black font-semibold'
                      : 'text-white/70 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="text-base">{item.icon}</span>
                  <span>{isRtl ? item.nameAr : item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between text-xs text-white/60">
            <div className="truncate">
              <span className="font-mono text-white/90">{user.username}</span>
              <div className="text-[11px] truncate text-white/40">{user.email}</div>
            </div>
            <button
              onClick={() => setIsRtl(!isRtl)}
              className="px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-[11px] text-white/80"
              title="Toggle LTR / RTL layout"
            >
              {isRtl ? 'English' : 'عربي'}
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Link
              href="/"
              target="_blank"
              className="flex-1 text-center py-1.5 px-2 text-xs bg-white/5 hover:bg-white/10 rounded text-white/80 transition-colors"
            >
              Public Site ↗
            </Link>
            <button
              onClick={() => logout()}
              className="flex-1 text-center py-1.5 px-2 text-xs bg-red-950/40 hover:bg-red-900/60 text-red-200 border border-red-800/40 rounded transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="min-w-0 flex-1 overflow-y-auto min-h-screen bg-black p-4 sm:p-6 md:p-8">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
