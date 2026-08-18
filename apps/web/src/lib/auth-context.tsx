'use client';

import { createContext, useContext, ReactNode, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthUser } from '@university-erp/shared';
import { api, clearTokens, getAccessToken, login as apiLogin } from './api';
import { clearAuthedCookie, setAuthedCookie } from './auth-cookie';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: async () => api<AuthUser>('/api/v1/auth/me'),
    enabled: Boolean(getAccessToken()),
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiLogin(email, password);
      setAuthedCookie();
      queryClient.removeQueries({ queryKey: ['me'], exact: true });
      queryClient.setQueryData(['me'], res.user);
      queryClient.invalidateQueries({ queryKey: ['me'], exact: true });
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    clearTokens();
    clearAuthedCookie();
    queryClient.removeQueries({ queryKey: ['me'], exact: true });
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}