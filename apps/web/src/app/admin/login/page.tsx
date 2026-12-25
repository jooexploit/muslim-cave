'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '@/contexts/AdminAuthContext';

export default function AdminLoginPage() {
  const router = useRouter();
  const { login, verifyMfa } = useAdminAuth();

  const [step, setStep] = useState<'CREDENTIALS' | 'MFA'>('CREDENTIALS');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [sessionToken, setSessionToken] = useState<string | undefined>();
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await login(identifier, password);
      if (result.error) {
        setError(result.error);
      } else if (result.requireMfa) {
        setSessionToken(result.sessionToken);
        setStep('MFA');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await verifyMfa(mfaCode, sessionToken);
      if (result.error) {
        setError(result.error);
      } else if (result.success) {
        router.push('/admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-neutral-950 border border-white/10 rounded-lg p-6 sm:p-8 space-y-6">
        {/* Header with Official Stacked Brand Logo */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Image
              src="/brand/logo-stacked-on-dark.svg"
              alt="Muslim Cave"
              width={120}
              height={108}
              priority
              unoptimized
              className="h-20 w-auto object-contain"
            />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-white/5 border border-white/10 text-xs font-mono uppercase tracking-wider text-white/70">
            <span>🛡️</span> Super Admin Portal
          </div>
          <p className="text-xs text-white/50">
            {step === 'CREDENTIALS'
              ? 'Enter your administrative credentials to continue'
              : isRecoveryMode
              ? 'Enter an emergency one-time recovery code'
              : 'Enter the 6-digit TOTP code from your authenticator app'}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs leading-relaxed">
            {error}
          </div>
        )}

        {/* Step 1: Credentials Form */}
        {step === 'CREDENTIALS' && (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="identifier"
                className="block text-xs font-medium text-white/70 mb-1"
              >
                Username or Email
              </label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin"
                className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white focus:outline-none focus:border-white transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-white/70 mb-1"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white focus:outline-none focus:border-white transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 bg-white text-black hover:bg-white/90 font-medium rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <span>Next: Two-Factor Verification →</span>
              )}
            </button>
          </form>
        )}

        {/* Step 2: Mandatory TOTP / Recovery Code Form */}
        {step === 'MFA' && (
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="mfaCode"
                className="block text-xs font-medium text-white/70 mb-1"
              >
                {isRecoveryMode ? 'Emergency Recovery Code' : '6-Digit TOTP Code'}
              </label>
              <input
                id="mfaCode"
                type="text"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={isRecoveryMode ? 20 : 6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder={isRecoveryMode ? 'A1B2-C3D4-E5F6' : '000000'}
                className="w-full px-3 py-2 bg-black border border-white/20 rounded text-center text-xl font-mono tracking-widest text-white focus:outline-none focus:border-white transition-colors"
              />
              <p className="text-[11px] text-white/40 mt-1">
                {isRecoveryMode
                  ? 'Each recovery code can only be used once.'
                  : 'Time-based one-time code (updates every 30 seconds).'}
              </p>
            </div>

            <button
              type="submit"
              disabled={isLoading || !mfaCode.trim()}
              className="w-full py-2.5 px-4 bg-white text-black hover:bg-white/90 font-medium rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  <span>Authorizing Session...</span>
                </>
              ) : (
                <span>Verify & Enter Dashboard</span>
              )}
            </button>

            <div className="pt-2 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsRecoveryMode(!isRecoveryMode);
                  setMfaCode('');
                  setError(null);
                }}
                className="text-white/60 hover:text-white underline underline-offset-4"
              >
                {isRecoveryMode
                  ? '← Use 6-Digit Authenticator App'
                  : 'Use Emergency Recovery Code'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('CREDENTIALS');
                  setPassword('');
                  setMfaCode('');
                  setError(null);
                }}
                className="text-white/40 hover:text-white/70"
              >
                Restart Login
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
