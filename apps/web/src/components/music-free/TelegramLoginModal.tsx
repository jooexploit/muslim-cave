'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useUserAuth } from '@/contexts/UserAuthContext';
import {
  getBotLoginToken,
  pollBotLoginStatus,
  verifyTelegramWidget,
  type BotLoginTokenData,
} from '@/services/user-auth';
import type { TelegramAuthPayload } from '@muslim-cave/types';

interface TelegramLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  reason?: string;
}

export function TelegramLoginModal({ isOpen, onClose, reason }: TelegramLoginModalProps) {
  const { notifyLoginSuccess } = useUserAuth();

  const [loading, setLoading] = useState(false);
  const [tokenData, setTokenData] = useState<BotLoginTokenData | null>(null);
  const [pollStatus, setPollStatus] = useState<'IDLE' | 'WAITING' | 'SUCCESS' | 'EXPIRED' | 'ERROR'>('IDLE');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const widgetContainerRef = useRef<HTMLDivElement>(null);

  // Initialize bot login token whenever modal opens
  const initToken = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    setPollStatus('IDLE');

    try {
      const data = await getBotLoginToken();
      setTokenData(data);
      setPollStatus('WAITING');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to initialize Telegram login.');
      setPollStatus('ERROR');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      initToken();
    } else {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setTokenData(null);
      setPollStatus('IDLE');
    }
  }, [isOpen, initToken]);

  // Polling loop for deep link confirmation
  useEffect(() => {
    if (!isOpen || pollStatus !== 'WAITING' || !tokenData?.nonce) {
      return;
    }

    let pollCount = 0;
    const maxPolls = 150; // 5 minutes at 2-second intervals

    pollIntervalRef.current = setInterval(async () => {
      pollCount++;
      if (pollCount > maxPolls) {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setPollStatus('EXPIRED');
        return;
      }

      try {
        const res = await pollBotLoginStatus(tokenData.nonce);
        if (res.status === 'CONFIRMED' && res.user && res.quota) {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setPollStatus('SUCCESS');
          setTimeout(() => {
            notifyLoginSuccess({ user: res.user!, quota: res.quota! });
          }, 600);
        } else if (res.status === 'EXPIRED') {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setPollStatus('EXPIRED');
        }
      } catch {
        // Continue polling silently
      }
    }, 2000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [isOpen, pollStatus, tokenData, notifyLoginSuccess]);

  // Open Telegram App / Web
  const handleOpenTelegram = () => {
    if (!tokenData?.deepLink) return;
    window.open(tokenData.deepLink, '_blank', 'noopener,noreferrer');
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-login-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
    >
      <div
        className="relative w-full max-w-md bg-background-elevated border border-border-subtle rounded-2xl p-6 shadow-2xl text-left overflow-hidden"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-foreground-muted hover:text-foreground hover:bg-white/5 rounded-full transition-colors"
          aria-label="Close"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Header with Telegram Icon */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-[#2AABEE]/15 flex items-center justify-center text-[#2AABEE]">
            <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
              <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.461c.537-.197 1.006.128.832.926z" />
            </svg>
          </div>
          <div>
            <h2 id="telegram-login-title" className="text-lg font-semibold text-foreground">
              Sign in with Telegram
            </h2>
            <p className="text-xs text-foreground-muted">
              Required for AI Music Removal
            </p>
          </div>
        </div>

        {/* Reason / Notice */}
        <div className="mb-5 bg-brand-green/10 border border-brand-green/20 rounded-xl p-3.5 text-xs text-brand-green-light">
          <p className="font-medium mb-1">
            {reason || 'Music removal requires Telegram authentication.'}
          </p>
          <p className="text-foreground-muted leading-relaxed">
            AI separation is computationally intensive. Logging in grants you a generous daily quota of <strong>30 minutes</strong> while protecting server resources for the community.
          </p>
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="py-8 flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-foreground-muted">Preparing secure login...</span>
          </div>
        ) : pollStatus === 'SUCCESS' ? (
          <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-12 h-12 rounded-full bg-brand-green/20 text-brand-green flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-sm font-medium text-foreground">Authentication Successful!</p>
            <p className="text-xs text-foreground-muted">Starting your session...</p>
          </div>
        ) : pollStatus === 'EXPIRED' ? (
          <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-xs text-amber-400">Login link expired. Please generate a new one.</p>
            <button
              type="button"
              onClick={initToken}
              className="px-4 py-2 bg-brand-green hover:bg-brand-green-hover text-black text-xs font-semibold rounded-lg transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Primary Action: Direct Bot Authorization */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleOpenTelegram}
                disabled={!tokenData?.deepLink}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] active:scale-[0.99] text-white font-medium text-sm transition-all shadow-md shadow-[#2AABEE]/20"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.461c.537-.197 1.006.128.832.926z" />
                </svg>
                <span>Open in Telegram &amp; Authorize</span>
              </button>

              <div className="flex items-center justify-center gap-2 text-xs text-foreground-muted pt-1">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-green opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-green"></span>
                </span>
                <span>Waiting for authorization in Telegram...</span>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">
                {errorMessage}
              </div>
            )}

            {/* Privacy & Guest Assurance */}
            <div className="pt-2 border-t border-border-subtle/50 text-[11px] text-foreground-muted space-y-1">
              <p className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-brand-green shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>No phone number or personal passwords are shared.</span>
              </p>
              <p className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-brand-green shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>Quran, radio, and lectures remain open without login.</span>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
