import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { getHomePathForRole } from '../auth.types';

export interface GuestOnlyRouteProps {
  children?: ReactNode;
}

export function GuestOnlyRoute({ children }: GuestOnlyRouteProps) {
  const { user, isAuthenticated, isBootstrapping } = useAuth();

  if (isBootstrapping) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-stone-50 px-4 text-stone-700"
      >
        <div className="inline-flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-5 py-3.5 text-sm font-medium shadow-xs">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-amber-600" />
          <span>Verificando sua sessão...</span>
        </div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return <>{children ?? <Outlet />}</>;
}
