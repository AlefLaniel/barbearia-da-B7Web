import { QueryClient } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AppRouter } from '../../app/router';
import type { AuthUser, UserRole } from '../../modules/auth/auth.types';
import { tokenStorage } from '../../modules/auth/token-storage';
import { FeedbackBanner } from './FeedbackBanner';

const mockedBookingApi = vi.hoisted(() => ({
  listActiveServices: vi.fn(),
  getAvailability: vi.fn(),
  createAppointment: vi.fn(),
}));

const mockedScheduleApi = vi.hoisted(() => ({
  listFutureAppointments: vi.fn(),
  cancelAppointment: vi.fn(),
}));

const mockedServicesApi = vi.hoisted(() => ({
  listAllServices: vi.fn(),
  createService: vi.fn(),
  updateService: vi.fn(),
  deactivateService: vi.fn(),
  activateService: vi.fn(),
}));

const mockedBusinessHoursApi = vi.hoisted(() => ({
  listBusinessHours: vi.fn(),
  updateBusinessHours: vi.fn(),
}));

const mockedUsersManagementApi = vi.hoisted(() => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deactivateUser: vi.fn(),
  activateUser: vi.fn(),
}));

const mockedCustomerAppointmentsApi = vi.hoisted(() => ({
  listMyAppointments: vi.fn(),
  cancelByLookup: vi.fn(),
  cancelById: vi.fn(),
}));

vi.mock('../../modules/booking/booking.api', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../modules/booking/booking.api')
  >()),
  bookingApi: mockedBookingApi,
}));

vi.mock(
  '../../modules/schedule-management/appointments.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../modules/schedule-management/appointments.api')
    >()),
    scheduleApi: mockedScheduleApi,
  }),
);

vi.mock(
  '../../modules/services-management/services-management.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../modules/services-management/services-management.api')
    >()),
    servicesManagementApi: mockedServicesApi,
  }),
);

vi.mock(
  '../../modules/schedule-management/business-hours.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../modules/schedule-management/business-hours.api')
    >()),
    businessHoursApi: mockedBusinessHoursApi,
  }),
);

vi.mock(
  '../../modules/users-management/users-management.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../modules/users-management/users-management.api')
    >()),
    usersManagementApi: mockedUsersManagementApi,
  }),
);

vi.mock(
  '../../modules/customer-appointments/customer-appointments.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../modules/customer-appointments/customer-appointments.api')
    >()),
    customerAppointmentsApi: mockedCustomerAppointmentsApi,
  }),
);

const USERS_BY_ROLE: Record<UserRole, AuthUser> = {
  CUSTOMER: {
    id: 'customer-1',
    name: 'Carlos Cliente',
    email: 'cliente@barbeariab7.local',
    phone: '11999990003',
    role: 'CUSTOMER',
    isActive: true,
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  },
  EMPLOYEE: {
    id: 'employee-1',
    name: 'Felipe Barbeiro',
    email: 'funcionario@barbeariab7.local',
    phone: '11999990002',
    role: 'EMPLOYEE',
    isActive: true,
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  },
  ADMIN: {
    id: 'admin-1',
    name: 'Ana Administradora',
    email: 'admin@barbeariab7.local',
    phone: '11999990001',
    role: 'ADMIN',
    isActive: true,
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  },
};

function renderWithRole(
  role: UserRole,
  initialEntries: string[] = [role === 'CUSTOMER' ? '/' : '/admin/agenda'],
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const view = render(
    <AppProviders
      queryClient={queryClient}
      initialAuthUser={USERS_BY_ROLE[role]}
    >
      <MemoryRouter initialEntries={initialEntries}>
        <AppRouter />
      </MemoryRouter>
    </AppProviders>,
  );

  return { ...view, queryClient };
}

describe('AppLayout por perfil e roteamento autenticado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clearStoredToken();
    mockedBookingApi.listActiveServices.mockResolvedValue([]);
    mockedScheduleApi.listFutureAppointments.mockResolvedValue([]);
    mockedServicesApi.listAllServices.mockResolvedValue([]);
    mockedBusinessHoursApi.listBusinessHours.mockResolvedValue([]);
    mockedUsersManagementApi.listUsers.mockResolvedValue([]);
    mockedCustomerAppointmentsApi.listMyAppointments.mockResolvedValue([]);
  });

  it('renderiza menu, nome, badge Cliente e navegação completa do perfil CUSTOMER', async () => {
    const user = userEvent.setup();
    renderWithRole('CUSTOMER', ['/']);

    expect(
      screen.getByRole('link', { name: /Barbearia B7Web/i }),
    ).toHaveAttribute('href', '/');
    expect(screen.getByText('Carlos Cliente')).toBeInTheDocument();
    expect(screen.getByText('Cliente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();

    const mainNav = screen.getByRole('navigation', {
      name: 'Navegação principal',
    });
    const links = within(mainNav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Agendar',
      'Meus Agendamentos',
      'Cancelar',
    ]);
    expect(
      within(mainNav).getByRole('link', { name: 'Agendar' }),
    ).toHaveAttribute('aria-current', 'page');

    await user.click(
      within(mainNav).getByRole('link', { name: 'Meus Agendamentos' }),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Meus Agendamentos' }),
    ).toBeInTheDocument();

    await user.click(within(mainNav).getByRole('link', { name: 'Cancelar' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Cancelar Agendamento' }),
    ).toBeInTheDocument();
  });

  it('renderiza menu enxuto (Agenda + atalho Agendar), nome e badge Funcionário para EMPLOYEE', async () => {
    const user = userEvent.setup();
    renderWithRole('EMPLOYEE', ['/admin/agenda']);

    expect(
      screen.getByRole('link', { name: /Barbearia B7Web/i }),
    ).toHaveAttribute('href', '/admin/agenda');
    expect(screen.getByText('Felipe Barbeiro')).toBeInTheDocument();
    expect(screen.getByText('Funcionário')).toBeInTheDocument();

    const mainNav = screen.getByRole('navigation', {
      name: 'Navegação principal',
    });
    const links = within(mainNav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Agenda',
      'Agendar',
    ]);

    expect(
      within(mainNav).queryByRole('link', { name: 'Serviços' }),
    ).not.toBeInTheDocument();
    expect(
      within(mainNav).queryByRole('link', { name: 'Expediente' }),
    ).not.toBeInTheDocument();
    expect(
      within(mainNav).queryByRole('link', { name: 'Equipe' }),
    ).not.toBeInTheDocument();

    await user.click(within(mainNav).getByRole('link', { name: 'Agendar' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
    ).toBeInTheDocument();
  });

  it('renderiza menu administrativo completo + atalho Agendar, nome e badge Admin para ADMIN', async () => {
    const user = userEvent.setup();
    renderWithRole('ADMIN', ['/admin/agenda']);

    expect(screen.getByText('Ana Administradora')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();

    const mainNav = screen.getByRole('navigation', {
      name: 'Navegação principal',
    });
    const links = within(mainNav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Agenda',
      'Serviços',
      'Expediente',
      'Equipe',
      'Agendar',
    ]);

    await user.click(within(mainNav).getByRole('link', { name: 'Serviços' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Catálogo de Serviços' }),
    ).toBeInTheDocument();

    await user.click(within(mainNav).getByRole('link', { name: 'Expediente' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Horário de Expediente' }),
    ).toBeInTheDocument();

    await user.click(within(mainNav).getByRole('link', { name: 'Equipe' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Gestão de Equipe' }),
    ).toBeInTheDocument();

    await user.click(within(mainNav).getByRole('link', { name: 'Agendar' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
    ).toBeInTheDocument();
  });

  it('executa logout limpando token, cache do QueryClient e redirecionando para /login', async () => {
    const user = userEvent.setup();
    tokenStorage.setStoredToken('jwt-admin-ativo');
    const { queryClient } = renderWithRole('ADMIN', ['/admin/agenda']);
    queryClient.setQueryData(['dados-sensiveis'], { segredo: true });
    const clearSpy = vi.spyOn(queryClient, 'clear');

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['dados-sensiveis'])).toBeUndefined();
    expect(tokenStorage.getStoredToken()).toBeNull();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Entrar na Barbearia',
      }),
    ).toBeInTheDocument();
  });

  it('redireciona /admin para /admin/agenda e exibe página 404 para rotas inexistentes quando autenticado', () => {
    const { unmount } = renderWithRole('ADMIN', ['/admin']);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Agenda de Atendimentos',
      }),
    ).toBeInTheDocument();
    unmount();

    renderWithRole('CUSTOMER', ['/rota-inexistente']);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Página não encontrada',
      }),
    ).toBeInTheDocument();
  });

  it('abre e fecha o menu mobile de forma acessível pelo botão e pela tecla Escape', async () => {
    const user = userEvent.setup();
    renderWithRole('ADMIN', ['/admin/agenda']);

    const openButton = screen.getByRole('button', {
      name: 'Abrir menu de navegação',
    });
    expect(openButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(openButton);

    const closeButton = screen.getByRole('button', {
      name: 'Fechar menu de navegação',
    });
    expect(closeButton).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('navigation', { name: 'Navegação principal mobile' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sair da conta' }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.getByRole('button', { name: 'Abrir menu de navegação' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('FeedbackBanner', () => {
  it('usa role="alert" para erros e aciona callback ao fechar aviso', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <FeedbackBanner
        variant="error"
        title="Falha de conexão"
        message="Não foi possível carregar os serviços."
        onDismiss={onDismiss}
      />,
    );

    const alertElement = screen.getByRole('alert');
    expect(alertElement).toHaveTextContent('Falha de conexão');
    expect(alertElement).toHaveTextContent(
      'Não foi possível carregar os serviços.',
    );

    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
