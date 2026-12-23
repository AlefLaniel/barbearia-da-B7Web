import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AuthProvider } from '../modules/auth/AuthContext';
import type { AuthUser } from '../modules/auth/auth.types';

const DEFAULT_STALE_TIME_MS = 30_000;

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME_MS,
        refetchOnWindowFocus: false,
        retry: 1,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export interface AppProvidersProps {
  children: ReactNode;
  queryClient?: QueryClient;
  initialAuthUser?: AuthUser | null;
}

export function AppProviders({
  children,
  queryClient,
  initialAuthUser,
}: AppProvidersProps) {
  const [defaultQueryClient] = useState(createAppQueryClient);
  const activeClient = queryClient ?? defaultQueryClient;

  return (
    <QueryClientProvider client={activeClient}>
      <AuthProvider initialUser={initialAuthUser}>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
