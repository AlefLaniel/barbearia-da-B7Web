import {
  Link,
  Navigate,
  useRoutes,
  type RouteObject,
} from 'react-router-dom';
import { useAuth } from '../modules/auth/AuthContext';
import { getHomePathForRole } from '../modules/auth/auth.types';
import { GuestOnlyRoute } from '../modules/auth/components/GuestOnlyRoute';
import { RoleGuard } from '../modules/auth/components/RoleGuard';
import { LoginPage } from '../modules/auth/pages/LoginPage';
import { RegisterPage } from '../modules/auth/pages/RegisterPage';
import { BookingPage } from '../modules/booking/pages/BookingPage';
import { CancelAppointmentPage } from '../modules/customer-appointments/pages/CancelAppointmentPage';
import { BusinessHoursPage } from '../modules/schedule-management/pages/BusinessHoursPage';
import { ScheduleListPage } from '../modules/schedule-management/pages/ScheduleListPage';
import { ServicesManagementPage } from '../modules/services-management/pages/ServicesManagementPage';
import { AppLayout } from '../shared/components/AppLayout';
import { FeedbackBanner } from '../shared/components/FeedbackBanner';

function MyAppointmentsPlaceholderPage() {
  return (
    <section
      aria-labelledby="my-appointments-placeholder-heading"
      className="space-y-6"
    >
      <header className="space-y-2">
        <h1
          id="my-appointments-placeholder-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Meus Agendamentos
        </h1>
        <p className="text-sm text-stone-600 sm:text-base">
          Consulte e gerencie os horários vinculados à sua conta de cliente.
        </p>
      </header>

      <FeedbackBanner
        variant="info"
        title="Área em preparação"
        message="A consulta detalhada e o histórico dos seus agendamentos estarão disponíveis na próxima etapa."
        action={
          <Link
            to="/"
            className="inline-flex items-center rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-stone-50 transition-colors hover:bg-stone-800"
          >
            Agendar novo horário
          </Link>
        }
      />
    </section>
  );
}

function TeamManagementPlaceholderPage() {
  return (
    <section
      aria-labelledby="team-management-placeholder-heading"
      className="space-y-6"
    >
      <header className="space-y-2">
        <h1
          id="team-management-placeholder-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Gestão de Equipe
        </h1>
        <p className="text-sm text-stone-600 sm:text-base">
          Administre contas de funcionários, administradores e clientes da
          barbearia.
        </p>
      </header>

      <FeedbackBanner
        variant="info"
        title="Módulo em preparação"
        message="O cadastro, a edição de perfis e a ativação ou desativação de membros da equipe serão disponibilizados na próxima etapa."
        action={
          <Link
            to="/admin/agenda"
            className="inline-flex items-center rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-stone-50 transition-colors hover:bg-stone-800"
          >
            Voltar para Agenda
          </Link>
        }
      />
    </section>
  );
}

function NotFoundPage() {
  const { user } = useAuth();
  const homePath = user ? getHomePathForRole(user.role) : '/login';
  const homeLabel =
    user && user.role !== 'CUSTOMER'
      ? 'Voltar para Agenda'
      : 'Voltar para Agendar';

  return (
    <section aria-labelledby="not-found-heading" className="space-y-6">
      <header className="space-y-2">
        <h1
          id="not-found-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Página não encontrada
        </h1>
        <p className="text-sm text-stone-600 sm:text-base">
          O endereço acessado não corresponde a nenhuma página disponível no
          sistema.
        </p>
      </header>

      <FeedbackBanner
        variant="warning"
        title="Endereço inválido (404)"
        message="Verifique o link digitado ou retorne para a página inicial do seu perfil."
        action={
          <Link
            to={homePath}
            className="inline-flex items-center rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-stone-50 transition-colors hover:bg-stone-800"
          >
            {homeLabel}
          </Link>
        }
      />
    </section>
  );
}

export const appRoutes: RouteObject[] = [
  {
    element: <GuestOnlyRoute />,
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        path: '/cadastro',
        element: <RegisterPage />,
      },
    ],
  },
  {
    element: <RoleGuard />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: '/',
            element: (
              <RoleGuard allowedRoles={['CUSTOMER', 'EMPLOYEE', 'ADMIN']}>
                <BookingPage />
              </RoleGuard>
            ),
          },
          {
            path: '/meus-agendamentos',
            element: (
              <RoleGuard allowedRoles={['CUSTOMER']}>
                <MyAppointmentsPlaceholderPage />
              </RoleGuard>
            ),
          },
          {
            path: '/cancelar',
            element: (
              <RoleGuard allowedRoles={['CUSTOMER']}>
                <CancelAppointmentPage />
              </RoleGuard>
            ),
          },
          {
            path: '/admin',
            element: (
              <RoleGuard allowedRoles={['EMPLOYEE', 'ADMIN']}>
                <Navigate to="/admin/agenda" replace />
              </RoleGuard>
            ),
          },
          {
            path: '/admin/agenda',
            element: (
              <RoleGuard allowedRoles={['EMPLOYEE', 'ADMIN']}>
                <ScheduleListPage />
              </RoleGuard>
            ),
          },
          {
            path: '/admin/servicos',
            element: (
              <RoleGuard allowedRoles={['ADMIN']}>
                <ServicesManagementPage />
              </RoleGuard>
            ),
          },
          {
            path: '/admin/expediente',
            element: (
              <RoleGuard allowedRoles={['ADMIN']}>
                <BusinessHoursPage />
              </RoleGuard>
            ),
          },
          {
            path: '/admin/equipe',
            element: (
              <RoleGuard allowedRoles={['ADMIN']}>
                <TeamManagementPlaceholderPage />
              </RoleGuard>
            ),
          },
          {
            path: '*',
            element: <NotFoundPage />,
          },
        ],
      },
    ],
  },
];

export function AppRouter() {
  return useRoutes(appRoutes);
}
