import {
  Link,
  Navigate,
  useRoutes,
  type RouteObject,
} from 'react-router-dom';
import { BookingPage } from '../modules/booking/pages/BookingPage';
import { CancelAppointmentPage } from '../modules/customer-appointments/pages/CancelAppointmentPage';
import { BusinessHoursPage } from '../modules/schedule-management/pages/BusinessHoursPage';
import { ScheduleListPage } from '../modules/schedule-management/pages/ScheduleListPage';
import { ServicesManagementPage } from '../modules/services-management/pages/ServicesManagementPage';
import { AppLayout } from '../shared/components/AppLayout';
import { FeedbackBanner } from '../shared/components/FeedbackBanner';

function NotFoundPage() {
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
        message="Verifique o link digitado ou retorne para a página inicial de agendamento."
        action={
          <Link
            to="/"
            className="inline-flex items-center rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-stone-50 transition-colors hover:bg-stone-800"
          >
            Voltar para Agendar
          </Link>
        }
      />
    </section>
  );
}

export const appRoutes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      {
        path: '/',
        element: <BookingPage />,
      },
      {
        path: '/cancelar',
        element: <CancelAppointmentPage />,
      },
      {
        path: '/admin',
        element: <Navigate to="/admin/agenda" replace />,
      },
      {
        path: '/admin/agenda',
        element: <ScheduleListPage />,
      },
      {
        path: '/admin/servicos',
        element: <ServicesManagementPage />,
      },
      {
        path: '/admin/expediente',
        element: <BusinessHoursPage />,
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
];

export function AppRouter() {
  return useRoutes(appRoutes);
}
