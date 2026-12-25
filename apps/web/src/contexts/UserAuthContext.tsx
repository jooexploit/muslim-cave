'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  getUserSession,
  logoutUser,
  type UserSessionData,
} from '@/services/user-auth';
import type { PublicUser, UserQuotaDetails } from '@muslim-cave/types';

interface UserAuthContextType {
  user: PublicUser | null;
  quota: UserQuotaDetails | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isLoginModalOpen: boolean;
  openLoginModal: (onSuccessCallback?: () => void) => void;
  closeLoginModal: () => void;
  refreshSession: () => Promise<UserSessionData | null>;
  logout: () => Promise<void>;
  notifyLoginSuccess: (session: UserSessionData) => void;
}

const UserAuthContext = createContext<UserAuthContextType | undefined>(undefined);

export function UserAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [quota, setQuota] = useState<UserQuotaDetails | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const successCallbackRef = useRef<(() => void) | null>(null);

  const refreshSession = useCallback(async (): Promise<UserSessionData | null> => {
    try {
      const session = await getUserSession();
      if (session?.user) {
        setUser(session.user);
        setQuota(session.quota);
        return session;
      } else {
        setUser(null);
        setQuota(null);
        return null;
      }
    } catch {
      setUser(null);
      setQuota(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const openLoginModal = useCallback((onSuccessCallback?: () => void) => {
    if (onSuccessCallback) {
      successCallbackRef.current = onSuccessCallback;
    } else {
      successCallbackRef.current = null;
    }
    setIsLoginModalOpen(true);
  }, []);

  const closeLoginModal = useCallback(() => {
    setIsLoginModalOpen(false);
    successCallbackRef.current = null;
  }, []);

  const notifyLoginSuccess = useCallback((session: UserSessionData) => {
    setUser(session.user);
    setQuota(session.quota);
    setIsLoginModalOpen(false);
    if (successCallbackRef.current) {
      const cb = successCallbackRef.current;
      successCallbackRef.current = null;
      cb();
    }
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setQuota(null);
  }, []);

  return (
    <UserAuthContext.Provider
      value={{
        user,
        quota,
        isAuthenticated: !!user,
        isLoading,
        isLoginModalOpen,
        openLoginModal,
        closeLoginModal,
        refreshSession,
        logout,
        notifyLoginSuccess,
      }}
    >
      {children}
    </UserAuthContext.Provider>
  );
}

export function useUserAuth(): UserAuthContextType {
  const context = useContext(UserAuthContext);
  if (!context) {
    throw new Error('useUserAuth must be used within a UserAuthProvider');
  }
  return context;
}
