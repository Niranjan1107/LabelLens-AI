import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import { firebaseSignOut, signInWithGooglePopup } from '../lib/firebaseAuth';
import type { Language, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  language: Language;
  setLanguage: (lang: Language, persist?: boolean) => void;
  login: (email: string, password: string, rememberMe: boolean) => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  updateUserLocal: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguageState] = useState<Language>('en');
  const userRef = useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/me');
      userRef.current = res.user;
      setUser(res.user);
      setLanguageState(res.user.preferredLanguage || 'en');
      return res.user;
    } catch {
      userRef.current = null;
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setLanguage = useCallback((lang: Language, persist = true) => {
    setLanguageState(lang);
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, preferredLanguage: lang };
      userRef.current = next;
      return next;
    });
    if (persist && userRef.current) {
      void apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          preferredLanguage: lang,
        }),
      }).catch(() => {});
    }
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setAuthToken(res.token);
    userRef.current = res.user;
    setUser(res.user);
    setLanguageState(res.user.preferredLanguage || 'en');
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const { idToken } = await signInWithGooglePopup();
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/firebase-google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setAuthToken(res.token);
    userRef.current = res.user;
    setUser(res.user);
    setLanguageState(res.user.preferredLanguage || 'en');
    return res.user;
  }, []);

  const register = useCallback(
    async (data: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      acceptedTerms: boolean;
    }) => {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setAuthToken(res.token);
      userRef.current = res.user;
      setUser(res.user);
      setLanguageState(res.user.preferredLanguage || 'en');
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await firebaseSignOut();
    setAuthToken(null);
    userRef.current = null;
    setUser(null);
  }, []);

  const updateUserLocal = useCallback((updated: User) => {
    userRef.current = updated;
    setUser(updated);
    setLanguageState(updated.preferredLanguage || 'en');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        language,
        setLanguage,
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
