import {
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  CalendarX2,
  Clock,
  LogOut,
  Menu,
  Scissors,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../modules/auth/AuthContext';
import {
  getHomePathForRole,
  ROLE_LABELS,
  type UserRole,
} from '../../modules/auth/auth.types';

interface NavigationItem {
  label: string;
  to: string;
  exact?: boolean;
  isShortcut?: boolean;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
}

const NAV_ITEMS_BY_ROLE: Record<UserRole, readonly NavigationItem[]> = {
  CUSTOMER: [
    {
      label: 'Agendar',
      to: '/',
      exact: true,
      Icon: CalendarCheck,
    },
    {
      label: 'Meus Agendamentos',
      to: '/meus-agendamentos',
      Icon: CalendarRange,
    },
    {
      label: 'Cancelar',
      to: '/cancelar',
      Icon: CalendarX2,
    },
  ],
  EMPLOYEE: [
    {
      label: 'Agenda',
      to: '/admin/agenda',
      Icon: CalendarClock,
    },
    {
      label: 'Agendar',
      to: '/',
      exact: true,
      isShortcut: true,
      Icon: CalendarCheck,
    },
  ],
  ADMIN: [
    {
      label: 'Agenda',
      to: '/admin/agenda',
      Icon: CalendarClock,
    },
    {
      label: 'Serviços',
      to: '/admin/servicos',
      Icon: Sparkles,
    },
    {
      label: 'Expediente',
      to: '/admin/expediente',
      Icon: Clock,
    },
    {
      label: 'Equipe',
      to: '/admin/equipe',
      Icon: Users,
    },
    {
      label: 'Agendar',
      to: '/',
      exact: true,
      isShortcut: true,
      Icon: CalendarCheck,
    },
  ],
};

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  CUSTOMER:
    'border-stone-700 bg-stone-800/90 text-stone-200',
  EMPLOYEE:
    'border-amber-500/30 bg-stone-800 text-amber-200',
  ADMIN:
    'border-amber-400/50 bg-amber-500/15 text-amber-300',
};

export interface AppLayoutProps {
  children?: ReactNode;
}

function getNavLinkClass(isActive: boolean, isShortcut = false): string {
  const baseClass =
    'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors';

  if (isActive) {
    return `${baseClass} bg-amber-500 text-stone-950 font-semibold shadow-xs`;
  }

  if (isShortcut) {
    return `${baseClass} border border-stone-700 bg-stone-900/90 text-amber-300 hover:border-amber-500/40 hover:bg-stone-800 hover:text-amber-200`;
  }

  return `${baseClass} text-stone-200 hover:bg-stone-800/90 hover:text-white`;
}

function getContextBannerText(role: UserRole, pathname: string): string {
  if (role === 'CUSTOMER') {
    return 'Autoatendimento do Cliente — Agende, acompanhe ou gerencie seu horário sem filas';
  }

  if (pathname === '/') {
    return 'Modo Recepção — Agendamento rápido para atendimento de clientes na barbearia';
  }

  if (role === 'EMPLOYEE') {
    return 'Operação da Barbearia — Acompanhamento e controle da agenda de atendimentos';
  }

  return 'Painel Administrativo — Gestão completa de agenda, catálogo, expediente e equipe';
}

export function AppLayout({ children }: AppLayoutProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const activeRole: UserRole = user?.role ?? 'CUSTOMER';
  const navigationItems = NAV_ITEMS_BY_ROLE[activeRole];
  const homePath = getHomePathForRole(activeRole);
  const isStaffRole = activeRole === 'EMPLOYEE' || activeRole === 'ADMIN';

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  function handleLogout() {
    setIsMobileMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-amber-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-stone-950 focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>

      <header className="sticky top-0 z-40 border-b border-stone-800 bg-stone-950 text-stone-50 shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              to={homePath}
              className="group inline-flex items-center gap-3 rounded-lg py-1 pr-2 text-left"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-stone-950 shadow-xs transition-transform group-hover:scale-105">
                <Scissors aria-hidden="true" className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-base font-bold tracking-tight text-stone-50">
                  Barbearia B7Web
                </span>
                <span className="block text-xs font-medium text-amber-400">
                  Corte clássico &amp; cuidado moderno
                </span>
              </span>
            </Link>
          </div>

          <div className="hidden lg:flex lg:items-center lg:gap-4">
            <nav
              aria-label="Navegação principal"
              className="flex items-center gap-1.5"
            >
              {navigationItems.map(({ label, to, exact, isShortcut, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={exact}
                  className={({ isActive }) =>
                    getNavLinkClass(isActive, isShortcut)
                  }
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            {user ? (
              <>
                <div aria-hidden="true" className="h-6 w-px bg-stone-800" />

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-right">
                    <span className="max-w-44 truncate text-sm font-medium text-stone-100">
                      {user.name}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_CLASSES[user.role]}`}
                    >
                      {ROLE_LABELS[user.role]}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-200 transition-colors hover:border-stone-600 hover:bg-stone-800 hover:text-white"
                  >
                    <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Sair</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((previous) => !previous)}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation-panel"
            aria-label={
              isMobileMenuOpen
                ? 'Fechar menu de navegação'
                : 'Abrir menu de navegação'
            }
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-100 transition-colors hover:bg-stone-800 lg:hidden"
          >
            {isMobileMenuOpen ? (
              <X aria-hidden="true" className="h-5 w-5" />
            ) : (
              <Menu aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        </div>

        {isMobileMenuOpen ? (
          <div
            id="mobile-navigation-panel"
            className="border-t border-stone-800 bg-stone-950 px-4 pt-3 pb-5 sm:px-6 lg:hidden"
          >
            <div className="space-y-4">
              {user ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/90 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-stone-100">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-stone-400">
                      {user.email}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_CLASSES[user.role]}`}
                  >
                    {ROLE_LABELS[user.role]}
                  </span>
                </div>
              ) : null}

              <nav
                aria-label="Navegação principal mobile"
                className="flex flex-col gap-1"
              >
                {navigationItems.map(
                  ({ label, to, exact, isShortcut, Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={exact}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        getNavLinkClass(isActive, isShortcut)
                      }
                    >
                      <Icon aria-hidden="true" className="h-4 w-4" />
                      <span>{label}</span>
                    </NavLink>
                  ),
                )}
              </nav>

              {user ? (
                <div className="border-t border-stone-800 pt-3">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-stone-200 transition-colors hover:bg-stone-800 hover:text-white"
                  >
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    <span>Sair da conta</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>

      <div
        className={`border-b text-xs font-medium ${
          isStaffRole
            ? 'border-amber-200 bg-amber-50/90 text-amber-950'
            : 'border-stone-200 bg-white text-stone-600'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 sm:px-6 lg:px-8">
          <span>{getContextBannerText(activeRole, location.pathname)}</span>
          <span className="hidden text-stone-500 sm:inline">
            Seg a Sáb • Horário agendado
          </span>
        </div>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none sm:px-6 lg:px-8"
      >
        {children ?? <Outlet />}
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-stone-600 sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium text-stone-700">
            Barbearia B7Web — Sistema de Agendamento &amp; Gestão
          </p>
          <p>Atendimento com hora marcada • Ambiente 100% local</p>
        </div>
      </footer>
    </div>
  );
}
