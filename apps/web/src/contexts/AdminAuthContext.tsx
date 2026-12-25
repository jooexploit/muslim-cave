'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  adminGetSession,
  adminLogin as apiLogin,
  adminVerifyMfa as apiVerifyMfa,
  adminLogout as apiLogout,
} from '@/services/admin-api';
import { AdminUserPublic } from '@muslim-cave/types';

interface AdminAuthContextType {
  user: AdminUserPublic | null;
  isLoading: boolean;
  login: (identifier: string, pass: string) => Promise<{ requireMfa: boolean; sessionToken?: string; error?: string }>;
  verifyMfa: (code: string, sessionToken?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUserPublic | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await adminGetSession();
      if (data?.adminUser) {
        setUser(data.adminUser);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Only check admin session when on admin routes
    if (pathname.startsWith('/admin')) {
      refreshSession();
    } else {
      setIsLoading(false);
    }
  }, [pathname, refreshSession]);

  const login = async (identifier: string, pass: string) => {
    const res = await apiLogin(identifier, pass);
    if (res.error || !res.data) {
      return { requireMfa: false, error: res.error || 'Login failed' };
    }
    return { requireMfa: res.data.requireMfa, sessionToken: res.data.sessionToken };
  };

  const verifyMfa = async (code: string, sessionToken?: string) => {
    const res = await apiVerifyMfa(code, sessionToken);
    if (res.error || !res.data) {
      return { success: false, error: res.error || 'Verification failed' };
    }
    setUser(res.data.adminUser);
    return { success: true };
  };

  const logout = async () => {
    await apiLogout();
    setUser(null);
    router.push('/admin/login');
  };

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        verifyMfa,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}
