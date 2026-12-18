'use client';

import { createContext, useContext, ReactNode, useCallback } from 'react';
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthUser } from '@university-erp/shared';
import { api, ApiError, clearTokens, getAccessToken, login as apiLogin } from './api';
import { clearAuthedCookie, setAuthedCookie } from './auth-cookie';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Forgets everything except who is signed in. The ['me'] entry is updated in place and never
 * removed: this provider stays mounted and watches it, and a removed entry would leave it
 * showing the previous user until the page is reloaded.
 */
function dropOtherQueries(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user, isLoading } = useQuery<AuthUser | null>({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<AuthUser>('/api/v1/auth/me');
      } catch (err) {
        // The session is no longer valid: drop the marker the middleware trusts, so
        // the sign-in page is reachable instead of bouncing back to the dashboard.
        if (err instanceof ApiError && err.status === 401) {
          clearTokens();
          clearAuthedCookie();
        }
        throw err;
      }
    },
    enabled: Boolean(getAccessToken()),
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiLogin(email, password);
      setAuthedCookie();
      // Nothing cached by a previous user may be shown to this one.
      dropOtherQueries(queryClient);
      queryClient.setQueryData(['me'], res.user);
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    clearTokens();
    clearAuthedCookie();
    queryClient.setQueryData(['me'], null);
    dropOtherQueries(queryClient);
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