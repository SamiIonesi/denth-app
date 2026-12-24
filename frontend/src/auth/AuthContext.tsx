import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import i18n from '@/i18n';
import { api, SESSION_EXPIRED_EVENT, tokens } from '@/lib/api';
import type { CurrentUser, Lang } from './types';

type Status = 'loading' | 'anonymous' | 'authenticated';

export type AuthContextValue = {
  user: CurrentUser | null;
  status: Status;
  login: (email: string, password: string) => Promise<CurrentUser>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  setLanguage: (lang: Lang) => Promise<void>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [status, setStatus] = useState<Status>(tokens.access ? 'loading' : 'anonymous');

  const loadUser = useCallback(async () => {
    const me = await api<CurrentUser>('/users/me');
    setUser(me);
    setStatus('authenticated');
    return me;
  }, []);

  // Restore the session after a page reload.
  useEffect(() => {
    if (!tokens.access) return;
    let cancelled = false;
    api<CurrentUser>('/users/me')
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus('authenticated');
      })
      .catch(() => {
        if (cancelled) return;
        tokens.clear();
        setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The API client emits this when the refresh token is no longer valid.
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setStatus('anonymous');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<{ accessToken: string; refreshToken: string }>('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      tokens.set(res.accessToken, res.refreshToken);
      const me = await loadUser();
      void i18n.changeLanguage(me.preferredLanguage);
      return me;
    },
    [loadUser],
  );

  const logout = useCallback(() => {
    tokens.clear();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const refreshUser = useCallback(async () => {
    await loadUser();
  }, [loadUser]);

  const setLanguage = useCallback(
    async (lang: Lang) => {
      await i18n.changeLanguage(lang);
      if (user) {
        await api('/users/me', { method: 'PATCH', body: { preferredLanguage: lang } });
        setUser({ ...user, preferredLanguage: lang });
      }
    },
    [user],
  );

  const value = useMemo(
    () => ({ user, status, login, logout, refreshUser, setLanguage }),
    [user, status, login, logout, refreshUser, setLanguage],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
