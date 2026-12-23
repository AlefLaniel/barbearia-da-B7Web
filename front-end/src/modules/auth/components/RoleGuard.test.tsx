import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { AppRouter } from '../../../app/router';
import { ApiClientError, apiClient } from '../../../infra/http/api-client';
import type { AuthUser, UserRole } from '../auth.types';
import { tokenStorage } from '../token-storage';

const mockedAuthApi = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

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

vi.mock('../auth.api', () => ({
  authApi: mockedAuthApi,
}));

vi.mock('../../booking/booking.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../booking/booking.api')>()),
  bookingApi: mockedBookingApi,
}));

vi.mock(
  '../../schedule-management/appointments.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../schedule-management/appointments.api')
    >()),
    scheduleApi: mockedScheduleApi,
  }),
);

vi.mock(
  '../../services-management/services-management.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../services-management/services-management.api')
    >()),
    servicesManagementApi: mockedServicesApi,
  }),
);

vi.mock(
  '../../schedule-management/business-hours.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../schedule-management/business-hours.api')
    >()),
    businessHoursApi: mockedBusinessHoursApi,
  }),
);

vi.mock(
  '../../users-management/users-management.api',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../users-management/users-management.api')
    >()),
    usersManagementApi: mockedUsersManagementApi,
  }),
);

function buildAuthUser(role: UserRole): AuthUser {
  return {
    id: `id-${role.toLowerCase()}`,
    name: `Usuário ${role}`,
    email: `${role.toLowerCase()}@barbeariab7.local`,
    phone: '11999990000',
    role,
    isActive: true,
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  };
}

function renderAppAt(
  initialPath: string,
  initialAuthUser?: AuthUser | null,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <AppProviders queryClient={queryClient} initialAuthUser={initialAuthUser}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRouter />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('RoleGuard, GuestOnlyRoute e restauração de sessão no AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clearStoredToken();
    mockedBookingApi.listActiveServices.mockResolvedValue([]);
    mockedScheduleApi.listFutureAppointments.mockResolvedValue([]);
    mockedServicesApi.listAllServices.mockResolvedValue([]);
    mockedBusinessHoursApi.listBusinessHours.mockResolvedValue([]);
    mockedUsersManagementApi.listUsers.mockResolvedValue([]);
  });

  it.each([
    '/',
    '/cancelar',
    '/meus-agendamentos',
    '/admin',
    '/admin/agenda',
    '/admin/servicos',
    '/admin/expediente',
    '/admin/equipe',
  ])(
    'redireciona visitante não autenticado de %s para /login',
    (protectedPath) => {
      renderAppAt(protectedPath, null);

      expect(
        screen.getByRole('heading', { level: 1, name: 'Entrar na Barbearia' }),
      ).toBeInTheDocument();
    },
  );

  it.each(['/login', '/cadastro'])(
    'GuestOnlyRoute redireciona CUSTOMER já autenticado em %s para /',
    (guestPath) => {
      renderAppAt(guestPath, buildAuthUser('CUSTOMER'));

      expect(
        screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
      ).toBeInTheDocument();
    },
  );

  it.each([
    ['/login', 'EMPLOYEE'],
    ['/cadastro', 'EMPLOYEE'],
    ['/login', 'ADMIN'],
    ['/cadastro', 'ADMIN'],
  ] as const)(
    'GuestOnlyRoute redireciona %s autenticado como %s para /admin/agenda',
    (guestPath, role) => {
      renderAppAt(guestPath, buildAuthUser(role));

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Agenda de Atendimentos',
        }),
      ).toBeInTheDocument();
    },
  );

  it.each([
    '/admin',
    '/admin/agenda',
    '/admin/servicos',
    '/admin/expediente',
    '/admin/equipe',
  ])(
    'bloqueia CUSTOMER tentando acessar %s e redireciona para /',
    (restrictedPath) => {
      renderAppAt(restrictedPath, buildAuthUser('CUSTOMER'));

      expect(
        screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
      ).toBeInTheDocument();
    },
  );

  it.each([
    '/admin/servicos',
    '/admin/expediente',
    '/admin/equipe',
    '/meus-agendamentos',
    '/cancelar',
  ])(
    'bloqueia EMPLOYEE tentando acessar %s e redireciona para /admin/agenda',
    (restrictedPath) => {
      renderAppAt(restrictedPath, buildAuthUser('EMPLOYEE'));

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Agenda de Atendimentos',
        }),
      ).toBeInTheDocument();
    },
  );

  it('permite a EMPLOYEE acessar /admin/agenda e o atalho de recepção /', () => {
    const employee = buildAuthUser('EMPLOYEE');

    const { unmount } = renderAppAt('/admin/agenda', employee);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda de Atendimentos' }),
    ).toBeInTheDocument();
    unmount();

    renderAppAt('/', employee);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
    ).toBeInTheDocument();
  });

  it('permite a ADMIN acessar todas as rotas administrativas (incluindo /admin/equipe) e redireciona rotas exclusivas de cliente para /admin/agenda', () => {
    const admin = buildAuthUser('ADMIN');

    const { unmount } = renderAppAt('/admin/equipe', admin);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Gestão de Equipe' }),
    ).toBeInTheDocument();
    unmount();

    renderAppAt('/meus-agendamentos', admin);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda de Atendimentos' }),
    ).toBeInTheDocument();
  });

  it('restaura a sessão via GET /api/auth/me ao iniciar com token salvo no localStorage', async () => {
    tokenStorage.setStoredToken('jwt-persistido');
    mockedAuthApi.me.mockResolvedValue(buildAuthUser('ADMIN'));

    renderAppAt('/admin/agenda');

    expect(screen.getByText('Verificando sua sessão...')).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Agenda de Atendimentos',
      }),
    ).toBeInTheDocument();
    expect(mockedAuthApi.me).toHaveBeenCalledTimes(1);
  });

  it('limpa o token inválido e redireciona para /login quando GET /api/auth/me falha no bootstrap', async () => {
    tokenStorage.setStoredToken('jwt-expirado');
    mockedAuthApi.me.mockRejectedValue(
      new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Token expirado.',
        statusCode: 401,
      }),
    );

    renderAppAt('/admin/agenda');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Entrar na Barbearia',
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(tokenStorage.getStoredToken()).toBeNull();
    });
  });

  it('encerra a sessão, limpa o cache e redireciona para /login quando uma requisição autenticada recebe 401', async () => {
    tokenStorage.setStoredToken('jwt-ativo');
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    queryClient.setQueryData(['appointments'], [{ id: '1' }]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Conta desativada.' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders
        queryClient={queryClient}
        initialAuthUser={buildAuthUser('EMPLOYEE')}
      >
        <MemoryRouter initialEntries={['/admin/agenda']}>
          <AppRouter />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda de Atendimentos' }),
    ).toBeInTheDocument();

    await act(async () => {
      await expect(apiClient.get('/appointments')).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Entrar na Barbearia',
      }),
    ).toBeInTheDocument();
    expect(tokenStorage.getStoredToken()).toBeNull();
    expect(queryClient.getQueryData(['appointments'])).toBeUndefined();

    fetchSpy.mockRestore();
  });
});
