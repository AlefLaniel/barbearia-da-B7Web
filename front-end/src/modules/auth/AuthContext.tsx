import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiClient } from '../../infra/http/api-client';
import { authApi } from './auth.api';
import type {
  AuthSession,
  AuthUser,
  LoginCredentials,
  RegisterCustomerPayload,
} from './auth.types';
import { tokenStorage } from './token-storage';

apiClient.setTokenProvider(() => tokenStorage.getStoredToken());

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthSession>;
  register: (payload: RegisterCustomerPayload) => Promise<AuthSession>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  initialUser?: AuthUser | null;
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const hasExplicitInitialUser = initialUser !== undefined;

  const [user, setUser] = useState<AuthUser | null>(() =>
    hasExplicitInitialUser ? initialUser : null,
  );
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(() => {
    if (hasExplicitInitialUser) {
      return false;
    }

    return tokenStorage.getStoredToken() !== null;
  });

  const clearSessionAndCache = useCallback(() => {
    tokenStorage.clearStoredToken();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    apiClient.setTokenProvider(() => tokenStorage.getStoredToken());
    apiClient.setOnUnauthorized(() => {
      clearSessionAndCache();
    });

    return () => {
      apiClient.setOnUnauthorized(null);
    };
  }, [clearSessionAndCache]);

  useEffect(() => {
    if (hasExplicitInitialUser) {
      setUser(initialUser);
      setIsBootstrapping(false);
      return;
    }

    const storedToken = tokenStorage.getStoredToken();
    if (!storedToken) {
      setIsBootstrapping(false);
      return;
    }

    let isMounted = true;

    async function restoreSession() {
      try {
        const currentUser = await authApi.me();
        if (isMounted) {
          setUser(currentUser);
        }
      } catch {
        tokenStorage.clearStoredToken();
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsBootstrapping(false);
        }
      }
    }

    void restoreSession();

    return () => {
      isMounted = false;
    };
  }, [hasExplicitInitialUser, initialUser]);

  const login = useCallback(
    async (credentials: LoginCredentials): Promise<AuthSession> => {
      const session = await authApi.login(credentials);
      tokenStorage.setStoredToken(session.token);
      setUser(session.user);
      return session;
    },
    [],
  );

  const register = useCallback(
    async (payload: RegisterCustomerPayload): Promise<AuthSession> => {
      const session = await authApi.register(payload);
      tokenStorage.setStoredToken(session.token);
      setUser(session.user);
      return session;
    },
    [],
  );

  const logout = useCallback(() => {
    clearSessionAndCache();
  }, [clearSessionAndCache]);

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isBootstrapping,
      login,
      register,
      logout,
    }),
    [user, isBootstrapping, login, register, logout],
  );

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider.');
  }

  return context;
}
