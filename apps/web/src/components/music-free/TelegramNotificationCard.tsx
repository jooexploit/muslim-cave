'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  createTelegramLinkToken,
  getTelegramLinkStatus,
  getTelegramSessionStatus,
  disconnectTelegram,
} from '@/services/music-free';
import type { MusicFreeJob } from '@muslim-cave/types';

interface TelegramNotificationCardProps {
  job: MusicFreeJob;
  onConnected?: () => void;
  className?: string;
}

export function TelegramNotificationCard({
  job,
  onConnected,
  className = '',
}: TelegramNotificationCardProps) {
  // Card states: 'loading' | 'idle' | 'linking' | 'connected' | 'dismissed'
  const [viewState, setViewState] = useState<
    'loading' | 'idle' | 'linking' | 'connected' | 'dismissed'
  >('loading');
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null);
  const [linkingToken, setLinkingToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Check initial subscription status and job connection
  const checkInitialStatus = useCallback(async () => {
    try {
      if (job.telegramConnected) {
        setViewState('connected');
        return;
      }

      const status = await getTelegramSessionStatus();
      if (status.isConnected) {
        setViewState('connected');
        if (status.language === 'en') setLang('en');
      } else {
        // Check if user dismissed for this specific job in sessionStorage
        const isDismissed = sessionStorage.getItem(`mc_tg_dismissed_${job.id}`);
        setViewState(isDismissed ? 'dismissed' : 'idle');
      }
    } catch {
      setViewState('idle');
    }
  }, [job.id, job.telegramConnected]);

  useEffect(() => {
    checkInitialStatus();
  }, [checkInitialStatus]);

  // Clean up polling interval on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  // Handle "Connect Telegram" click
  const handleConnect = async () => {
    setErrorMessage(null);
    setViewState('linking');

    try {
      const { token, deepLink } = await createTelegramLinkToken(job.id, lang);
      setLinkingToken(token);
      setDeepLinkUrl(deepLink);

      // Attempt to open deep link in new window
      if (typeof window !== 'undefined') {
        const opened = window.open(deepLink, '_blank', 'noopener,noreferrer');
        if (!opened) {
          // If browser popup blocker prevented opening, user can click the manual button
        }
      }

      // Start polling for user pressing Start in the bot
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);

      let attempts = 0;
      pollTimerRef.current = setInterval(async () => {
        attempts++;
        try {
          const status = await getTelegramLinkStatus(token);
          if (status.status === 'CONNECTED') {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            setViewState('connected');
            if (onConnected) onConnected();
          } else if (status.status === 'EXPIRED' || attempts > 90) {
            // 3 minutes max polling
            if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            setErrorMessage(
              lang === 'ar'
                ? 'انتهت صلاحية رابط الربط. يرجى المحاولة مرة أخرى.'
                : 'Connection token expired. Please try again.',
            );
            setViewState('idle');
          }
        } catch (err: any) {
          console.error('Error polling Telegram link status:', err);
        }
      }, 2000);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          (lang === 'ar'
            ? 'فشل إنشاء رابط الربط بتيليجرام.'
            : 'Could not create Telegram link.'),
      );
      setViewState('idle');
    }
  };

  // Handle "Not Now" / "مش دلوقتي"
  const handleDismiss = () => {
    sessionStorage.setItem(`mc_tg_dismissed_${job.id}`, 'true');
    setViewState('dismissed');
  };

  // Handle Reopen from dismissed state
  const handleReopen = () => {
    sessionStorage.removeItem(`mc_tg_dismissed_${job.id}`);
    setViewState('idle');
  };

  // Handle Disconnect
  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      await disconnectTelegram();
      setViewState('idle');
    } catch (err: any) {
      console.error('Failed to disconnect Telegram:', err);
    } finally {
      setIsDisconnecting(false);
    }
  };

  // Cancel in-progress linking
  const handleCancelLinking = () => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    setViewState('idle');
  };

  if (viewState === 'loading') {
    return null;
  }

  const isRtl = lang === 'ar';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`relative overflow-hidden rounded-xl transition-all duration-300 border ${
        viewState === 'connected'
          ? 'bg-[#15241b] border-emerald-500/40'
          : 'bg-[#1b1e22] border-[#2e343d]'
      } p-4 md:p-5 shadow-lg ${className}`}
    >
      {/* Background glow accent */}
      <div
        className={`absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl pointer-events-none ${
          viewState === 'connected' ? 'bg-emerald-500/15' : 'bg-brand-green/10'
        }`}
      />

      {/* Language Switcher pill in top corner */}
      <div className={`flex items-center justify-between pb-3 mb-3 border-b border-white/5`}>
        <div className="flex items-center gap-2">
          {/* Telegram Airplane Icon */}
          <div className="w-7 h-7 rounded-full bg-[#229ED9]/20 flex items-center justify-center text-[#229ED9]">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .42z" />
            </svg>
          </div>
          <span className="text-xs font-semibold tracking-wide uppercase text-[#a3a3a3]">
            {isRtl ? 'إشعارات تيليجرام' : 'Telegram Notifications'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          className="text-[11px] text-[#8e8e93] hover:text-white px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 transition-colors"
        >
          {lang === 'ar' ? 'English' : 'عربي'}
        </button>
      </div>

      {/* 1. DISMISSED STATE: Compact pill allowing user to recall */}
      {viewState === 'dismissed' && (
        <div className="flex items-center justify-between text-xs py-1">
          <span className="text-[#a3a3a3]">
            {isRtl
              ? 'تود استلام رسالة على تيليجرام أول ما يجهز ملفك؟'
              : 'Want a Telegram notification when your audio is ready?'}
          </span>
          <button
            type="button"
            onClick={handleReopen}
            className="text-xs font-bold text-brand-green hover:underline px-2 py-1"
          >
            {isRtl ? 'ربط تيليجرام 🔔' : 'Connect Telegram 🔔'}
          </button>
        </div>
      )}

      {/* 2. IDLE STATE: Main Invitation Card */}
      {viewState === 'idle' && (
        <div className="space-y-3.5">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
              <span>{isRtl ? 'استلم إشعار على تيليجرام 🔔' : 'Get Notified on Telegram 🔔'}</span>
            </h4>
            <p className="text-xs text-[#b3b3b3] mt-1 leading-relaxed">
              {isRtl
                ? 'مش لازم تفضل مستني! اربط حسابك ببوت Muslim Cave وهنبعتلك رسالة أول ما ملفك يجهز.'
                : "Don't want to wait? Connect to our Telegram bot and we'll notify you when your audio is ready."}
            </p>
          </div>

          {errorMessage && (
            <p className="text-xs text-rose-400 bg-rose-950/40 border border-rose-900/60 p-2 rounded">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleConnect}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[#229ED9] text-white hover:bg-[#1d8bc0] active:scale-95 transition-all shadow-md flex items-center gap-2"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .42z" />
              </svg>
              <span>{isRtl ? 'ربط تيليجرام' : 'Connect Telegram'}</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              className="px-3 py-2 rounded-lg text-xs text-[#8e8e93] hover:text-white hover:bg-white/5 transition-colors"
            >
              {isRtl ? 'مش دلوقتي' : 'Not Now'}
            </button>
          </div>
        </div>
      )}

      {/* 3. LINKING IN-PROGRESS STATE: Waiting for user to tap Start */}
      {viewState === 'linking' && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-[#229ED9] border-t-transparent rounded-full animate-spin flex-shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-white">
                {isRtl
                  ? 'بانتظار تأكيد الربط من تيليجرام...'
                  : 'Waiting for Telegram confirmation...'}
              </h4>
              <p className="text-[11px] text-[#a3a3a3] mt-0.5">
                {isRtl
                  ? 'افتح البوت واضغط على زر "Start" لتفعيل الإشعار.'
                  : 'Open the bot and press "Start" to confirm notifications.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {deepLinkUrl && (
              <a
                href={deepLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#229ED9] text-white hover:bg-[#1d8bc0] transition-colors inline-flex items-center gap-1.5"
              >
                <span>{isRtl ? 'فتح تيليجرام' : 'Open Telegram'}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
            )}

            <button
              type="button"
              onClick={handleCancelLinking}
              className="px-3 py-1.5 rounded-lg text-xs text-[#8e8e93] hover:text-white transition-colors"
            >
              {isRtl ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* 4. CONNECTED STATE: Confirmation and disconnect option */}
      {viewState === 'connected' && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 border border-emerald-500/30">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <div>
              <h4 className="text-xs font-bold text-emerald-300">
                {isRtl
                  ? 'تم تفعيل إشعارات تيليجرام بنجاح! 🔔'
                  : 'Telegram Notifications Connected! 🔔'}
              </h4>
              <p className="text-[11px] text-[#a3a3a3] mt-0.5">
                {isRtl
                  ? 'سنرسل لك رسالة فور انتهاء إزالة الموسيقى من ملفك.'
                  : 'We will notify you immediately once vocal separation finishes.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isDisconnecting}
            onClick={handleDisconnect}
            className="text-[11px] text-[#8e8e93] hover:text-rose-400 hover:underline px-2 py-1 transition-colors flex-shrink-0"
          >
            {isDisconnecting
              ? isRtl
                ? 'جاري...'
                : 'Disconnecting...'
              : isRtl
              ? 'إلغاء الربط'
              : 'Disconnect'}
          </button>
        </div>
      )}
    </div>
  );
}
