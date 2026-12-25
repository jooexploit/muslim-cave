import { apiOrigin } from './api-origin';
import type {
  ApiResponse,
  TelegramAuthPayload,
  TelegramAuthResponse,
  PublicUser,
  UserQuotaDetails,
} from '@muslim-cave/types';

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return '';
  }
  return apiOrigin;
}

export interface UserSessionData {
  user: PublicUser;
  quota: UserQuotaDetails;
}

export interface BotLoginTokenData {
  nonce: string;
  deepLink: string;
  botUsername: string;
  expiresAt: string;
}

export interface BotStatusResult {
  status: 'PENDING' | 'CONFIRMED' | 'EXPIRED';
  user?: PublicUser;
  quota?: UserQuotaDetails;
}

/**
 * Fetches current authenticated user session and quota.
 * Returns null if user is not logged in.
 */
export async function getUserSession(): Promise<UserSessionData | null> {
  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/auth/telegram/me`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });

    if (res.status === 401 || res.status === 403) {
      return null;
    }

    if (!res.ok) {
      return null;
    }

    const json: ApiResponse<UserSessionData> = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

/**
 * Generates a deep link token for Telegram Bot QR / mobile authorization.
 */
export async function getBotLoginToken(): Promise<BotLoginTokenData> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/auth/telegram/bot-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to create login token: HTTP ${res.status}`);
  }

  const json: ApiResponse<BotLoginTokenData> = await res.json();
  return json.data!;
}

/**
 * Polls confirmation status of a deep-link bot login token.
 */
export async function pollBotLoginStatus(nonce: string): Promise<BotStatusResult> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/auth/telegram/bot-status?nonce=${encodeURIComponent(nonce)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    return { status: 'EXPIRED' };
  }

  const json: ApiResponse<BotStatusResult> = await res.json();
  return json.data || { status: 'PENDING' };
}

/**
 * Verifies official Telegram Login Widget payload.
 */
export async function verifyTelegramWidget(payload: TelegramAuthPayload): Promise<TelegramAuthResponse> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/auth/telegram/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Telegram authentication failed: HTTP ${res.status}`);
  }

  const json: ApiResponse<TelegramAuthResponse> = await res.json();
  return json.data!;
}

/**
 * Logs out and clears user session cookie.
 */
export async function logoutUser(): Promise<void> {
  const baseUrl = getApiBaseUrl();
  try {
    await fetch(`${baseUrl}/api/auth/telegram/logout`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
  } catch {
    // Ignore network error on logout
  }
}
