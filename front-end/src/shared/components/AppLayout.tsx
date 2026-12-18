import {
  CalendarCheck,
  CalendarClock,
  CalendarX2,
  Clock,
  Menu,
  Scissors,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';

interface NavigationItem {
  label: string;
  to: string;
  exact?: boolean;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
}

const CUSTOMER_NAV_ITEMS: readonly NavigationItem[] = [
  {
    label: 'Agendar',
    to: '/',
    exact: true,
    Icon: CalendarCheck,
  },
  {
    label: 'Cancelar Agendamento',
    to: '/cancelar',
    Icon: CalendarX2,
  },
];

const ADMIN_NAV_ITEMS: readonly NavigationItem[] = [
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
];

export interface AppLayoutProps {
  children?: ReactNode;
}

function getCustomerNavLinkClass(isActive: boolean): string {
  const baseClass =
    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors';

  if (isActive) {
    return `${baseClass} bg-amber-500 text-stone-950 font-semibold shadow-xs`;
  }

  return `${baseClass} text-stone-200 hover:bg-stone-800/90 hover:text-white`;
}

function getAdminNavLinkClass(isActive: boolean): string {
  const baseClass =
    'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors';

  if (isActive) {
    return `${baseClass} bg-stone-800 text-amber-300 ring-1 ring-amber-500/40 font-semibold`;
  }

  return `${baseClass} text-stone-300 hover:bg-stone-800/80 hover:text-stone-100`;
}

export function AppLayout({ children }: AppLayoutProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isAdminArea = location.pathname.startsWith('/admin');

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
              to="/"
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
              aria-label="Área do Cliente"
              className="flex items-center gap-1.5"
            >
              {CUSTOMER_NAV_ITEMS.map(({ label, to, exact, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={exact}
                  className={({ isActive }) => getCustomerNavLinkClass(isActive)}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            <div
              aria-hidden="true"
              className="h-6 w-px bg-stone-800"
            />

            <nav
              aria-label="Gestão da Barbearia"
              className="flex items-center gap-1 rounded-xl border border-stone-800 bg-stone-900/90 px-2.5 py-1.5"
            >
              <span className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wider text-stone-400 uppercase">
                <Wrench aria-hidden="true" className="h-3.5 w-3.5 text-amber-400" />
                Gestão
              </span>

              {ADMIN_NAV_ITEMS.map(({ label, to, exact, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={exact}
                  className={({ isActive }) => getAdminNavLinkClass(isActive)}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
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
              <nav aria-label="Área do Cliente Mobile" className="space-y-1.5">
                <p className="px-2 text-xs font-semibold tracking-wider text-stone-400 uppercase">
                  Área do Cliente
                </p>
                <div className="flex flex-col gap-1">
                  {CUSTOMER_NAV_ITEMS.map(({ label, to, exact, Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={exact}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        getCustomerNavLinkClass(isActive)
                      }
                    >
                      <Icon aria-hidden="true" className="h-4 w-4" />
                      <span>{label}</span>
                    </NavLink>
                  ))}
                </div>
              </nav>

              <div className="border-t border-stone-800 pt-3">
                <nav
                  aria-label="Gestão da Barbearia Mobile"
                  className="space-y-1.5"
                >
                  <p className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wider text-amber-400 uppercase">
                    <Wrench aria-hidden="true" className="h-3.5 w-3.5" />
                    Gestão da Barbearia
                  </p>
                  <div className="flex flex-col gap-1">
                    {ADMIN_NAV_ITEMS.map(({ label, to, exact, Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={exact}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          getAdminNavLinkClass(isActive)
                        }
                      >
                        <Icon aria-hidden="true" className="h-4 w-4" />
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </nav>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <div
        className={`border-b text-xs font-medium ${
          isAdminArea
            ? 'border-amber-200 bg-amber-50/90 text-amber-950'
            : 'border-stone-200 bg-white text-stone-600'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 sm:px-6 lg:px-8">
          <span>
            {isAdminArea
              ? 'Painel da Barbearia — Gestão operacional de agenda, catálogo e expediente'
              : 'Autoatendimento do Cliente — Agende ou gerencie seu horário sem filas'}
          </span>
          <span className="hidden sm:inline text-stone-500">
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
