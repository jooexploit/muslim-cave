'use client';

import React, { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'mc_pwa_install_dismissed_until';
const INSTALLED_KEY = 'mc_pwa_installed';

function isRunningInstalled(): boolean {
  if (typeof window === 'undefined') return true;
  if (localStorage.getItem(INSTALLED_KEY) === '1') return true;
  const standaloneMedia = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(standaloneMedia || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
  return isIos && isSafari;
}

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPopup, setShowPopup] = useState(false);
  const [iosGuide, setIosGuide] = useState(false);
  const [showIosSteps, setShowIosSteps] = useState(false);

  // 1. Register Service Worker for full offline support
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('[PWA] Service worker registration failed:', err);
    });
  }, []);

  // 2. Listen for installability & schedule a random popup if user hasn't installed the app
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isRunningInstalled()) return;

    try {
      const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || '0');
      if (dismissedUntil > Date.now()) return;
    } catch {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRandomPopup = () => {
      if (timer || isRunningInstalled()) return;
      // Random delay between 15s and 38s so it feels natural and non-intrusive
      const delayMs = 15000 + Math.floor(Math.random() * 23000);
      timer = setTimeout(() => {
        if (!isRunningInstalled() && !document.hidden) {
          setShowPopup(true);
        }
      }, delayMs);
    };

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      scheduleRandomPopup();
    };

    const onAppInstalled = () => {
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch {}
      setShowPopup(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    if (isIosSafari()) {
      setIosGuide(true);
      scheduleRandomPopup();
    }

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleDismiss = (days = 3) => {
    setShowPopup(false);
    setShowIosSteps(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + days * 24 * 60 * 60 * 1000));
    } catch {}
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        try {
          localStorage.setItem(INSTALLED_KEY, '1');
        } catch {}
        setShowPopup(false);
      } else {
        handleDismiss(3);
      }
      setDeferredPrompt(null);
      return;
    }

    if (iosGuide) {
      setShowIosSteps(true);
    }
  };

  if (!showPopup) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Muslim Cave App"
      className="fixed bottom-24 md:bottom-6 right-4 left-4 sm:left-auto sm:w-[360px] z-50 bg-[#181818]/95 backdrop-blur-md border border-[#2f2f2f] rounded-2xl p-4 shadow-2xl animate-fade-in"
    >
      <div className="flex items-start gap-3">
        <img
          src="/android-chrome-192x192.png"
          alt="Muslim Cave"
          className="w-11 h-11 rounded-xl flex-shrink-0 border border-white/10"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-white leading-tight">
              Install Muslim Cave App
            </h3>
            <button
              type="button"
              onClick={() => handleDismiss(3)}
              aria-label="Close install prompt"
              className="text-foreground-muted hover:text-white p-1 -mt-1 -mr-1 rounded-lg"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <p className="text-xs text-foreground-secondary mt-1 leading-relaxed">
            Save Quran &amp; audio for offline listening, launch faster, and enjoy a distraction-free app experience.
          </p>

          {showIosSteps ? (
            <div className="mt-3 p-2.5 rounded-xl bg-[#121212] border border-[#2a2a2a] text-[11px] text-foreground-secondary space-y-1">
              <p className="font-semibold text-white">On iPhone / iPad Safari:</p>
              <p>1. Tap the <span className="text-white font-medium">Share</span> button at the bottom.</p>
              <p>2. Tap <span className="text-white font-medium">Add to Home Screen</span>.</p>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex-1 py-2 px-3.5 rounded-full bg-brand-green hover:bg-brand-hover text-black text-xs font-bold transition-colors min-h-[38px]"
              >
                {iosGuide ? 'How to Install' : 'Download App'}
              </button>
              <button
                type="button"
                onClick={() => handleDismiss(7)}
                className="py-2 px-3 rounded-full bg-[#242424] hover:bg-[#303030] text-foreground-secondary hover:text-white text-xs font-medium transition-colors min-h-[38px]"
              >
                Not now
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
