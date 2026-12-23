import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError, createApiClient } from '../../../infra/http/api-client';
import type { AuthUser } from '../../auth/auth.types';
import {
  createUsersManagementApi,
  type ManagedUser,
  type UpdateUserInput,
} from '../users-management.api';
import { UsersManagementPage } from './UsersManagementPage';

const mockedApi = vi.hoisted(() => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deactivateUser: vi.fn(),
  activateUser: vi.fn(),
}));

vi.mock('../users-management.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../users-management.api')>()),
  usersManagementApi: mockedApi,
}));

const LOGGED_ADMIN: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ana Administradora',
  email: 'admin@barbeariab7.local',
  phone: '11999990001',
  role: 'ADMIN',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const OTHER_ADMIN: ManagedUser = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Bruno Gestor',
  email: 'bruno@barbeariab7.local',
  phone: '11999990004',
  role: 'ADMIN',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const ACTIVE_EMPLOYEE: ManagedUser = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Felipe Barbeiro',
  email: 'funcionario@barbeariab7.local',
  phone: '11999990002',
  role: 'EMPLOYEE',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const INACTIVE_EMPLOYEE: ManagedUser = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Lucas Ex-Barbeiro',
  email: 'lucas@barbeariab7.local',
  phone: '11988887777',
  role: 'EMPLOYEE',
  isActive: false,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const ACTIVE_CUSTOMER: ManagedUser = {
  id: '55555555-5555-4555-8555-555555555555',
  name: 'Carlos Cliente',
  email: 'cliente@barbeariab7.local',
  phone: '11999990003',
  role: 'CUSTOMER',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const ALL_FIXTURE_USERS: ManagedUser[] = [
  LOGGED_ADMIN,
  OTHER_ADMIN,
  ACTIVE_EMPLOYEE,
  INACTIVE_EMPLOYEE,
  ACTIVE_CUSTOMER,
];

function renderPage(initialAuthUser: AuthUser = LOGGED_ADMIN) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  render(
    <AppProviders queryClient={queryClient} initialAuthUser={initialAuthUser}>
      <UsersManagementPage />
    </AppProviders>,
  );

  return { invalidateSpy };
}

describe('UsersManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listUsers.mockResolvedValue(ALL_FIXTURE_USERS);
  });

  it('exibe estado de carregamento e lista usuários com badges de perfil, status e telefone formatado', async () => {
    let resolveUsers!: (users: ManagedUser[]) => void;
    mockedApi.listUsers.mockImplementationOnce(
      () =>
        new Promise<ManagedUser[]>((resolve) => {
          resolveUsers = resolve;
        }),
    );

    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Carregando usuários...',
    );

    resolveUsers(ALL_FIXTURE_USERS);

    const employeeItem = await screen.findByRole('listitem', {
      name: 'Felipe Barbeiro',
    });
    expect(within(employeeItem).getByText('Funcionário')).toBeInTheDocument();
    expect(within(employeeItem).getByText('Ativo')).toBeInTheDocument();
    expect(
      within(employeeItem).getByText(
        /funcionario@barbeariab7\.local · \(11\) 99999-0002/,
      ),
    ).toBeInTheDocument();

    const inactiveItem = screen.getByRole('listitem', {
      name: 'Lucas Ex-Barbeiro',
    });
    expect(within(inactiveItem).getByText('Inativo')).toBeInTheDocument();

    const customerItem = screen.getByRole('listitem', {
      name: 'Carlos Cliente',
    });
    expect(within(customerItem).getByText('Cliente')).toBeInTheDocument();

    expect(mockedApi.listUsers).toHaveBeenCalledWith({
      role: undefined,
      includeInactive: true,
      search: undefined,
    });
  });

  it('filtra por perfil, status e busca por nome/e-mail/telefone com debounce e permite limpar filtros', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('listitem', { name: 'Felipe Barbeiro' });

    const roleGroup = screen.getByRole('group', { name: 'Filtrar por perfil' });
    const statusGroup = screen.getByRole('group', {
      name: 'Filtrar por status',
    });

    await user.click(
      within(roleGroup).getByRole('button', { name: 'Funcionários' }),
    );
    expect(
      await screen.findByRole('listitem', { name: 'Felipe Barbeiro' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('listitem', { name: 'Lucas Ex-Barbeiro' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('listitem', { name: 'Ana Administradora' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('listitem', { name: 'Carlos Cliente' }),
    ).not.toBeInTheDocument();
    expect(mockedApi.listUsers).toHaveBeenLastCalledWith({
      role: 'EMPLOYEE',
      includeInactive: true,
      search: undefined,
    });

    await user.click(
      within(statusGroup).getByRole('button', { name: 'Inativos' }),
    );
    expect(
      screen.queryByRole('listitem', { name: 'Felipe Barbeiro' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('listitem', { name: 'Lucas Ex-Barbeiro' }),
    ).toBeInTheDocument();

    await user.click(
      within(statusGroup).getByRole('button', { name: 'Ativos' }),
    );
    expect(
      screen.getByRole('listitem', { name: 'Felipe Barbeiro' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('listitem', { name: 'Lucas Ex-Barbeiro' }),
    ).not.toBeInTheDocument();

    await user.click(
      within(roleGroup).getByRole('button', { name: 'Clientes' }),
    );
    expect(
      await screen.findByRole('listitem', { name: 'Carlos Cliente' }),
    ).toBeInTheDocument();

    await user.click(
      within(roleGroup).getByRole('button', { name: 'Administradores' }),
    );
    expect(
      await screen.findByRole('listitem', { name: 'Ana Administradora' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('listitem', { name: 'Bruno Gestor' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(
      await screen.findByRole('listitem', { name: 'Lucas Ex-Barbeiro' }),
    ).toBeInTheDocument();

    const callsBeforeSearch = mockedApi.listUsers.mock.calls.length;
    const searchInput = screen.getByLabelText('Buscar usuário');
    await user.type(searchInput, '(11) 98888');

    expect(mockedApi.listUsers.mock.calls.length).toBe(callsBeforeSearch);

    await waitFor(
      () => {
        expect(mockedApi.listUsers).toHaveBeenLastCalledWith({
          role: undefined,
          includeInactive: true,
          search: '(11) 98888',
        });
      },
      { timeout: 1500 },
    );

    expect(
      screen.getByRole('listitem', { name: 'Lucas Ex-Barbeiro' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('listitem', { name: 'Felipe Barbeiro' }),
    ).not.toBeInTheDocument();
  });

  it('diferencia lista vazia sem cadastros de filtro sem resultados e trata erro de carregamento', async () => {
    const user = userEvent.setup();
    mockedApi.listUsers.mockResolvedValueOnce([]);

    const { unmount } = render(
      <AppProviders
        queryClient={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
        initialAuthUser={LOGGED_ADMIN}
      >
        <UsersManagementPage />
      </AppProviders>,
    );

    expect(
      await screen.findByText('Nenhum usuário cadastrado'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ainda não há usuários cadastrados no sistema.'),
    ).toBeInTheDocument();
    unmount();

    mockedApi.listUsers.mockResolvedValue([ACTIVE_EMPLOYEE]);
    renderPage();
    await screen.findByRole('listitem', { name: 'Felipe Barbeiro' });

    await user.click(screen.getByRole('button', { name: 'Inativos' }));
    expect(
      screen.getByText('Nenhum resultado para o filtro'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Nenhum usuário corresponde aos filtros selecionados\./,
      ),
    ).toBeInTheDocument();
  });

  it('exibe FeedbackBanner de erro quando a listagem inicial falha', async () => {
    mockedApi.listUsers.mockRejectedValueOnce(
      new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Acesso restrito a administradores.',
        statusCode: 403,
      }),
    );

    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar a equipe');
    expect(alert).toHaveTextContent('Acesso restrito a administradores.');
  });

  it('valida campos na criação e cadastra um novo funcionário invalidando a query ["users"]', async () => {
    const user = userEvent.setup();
    const createdEmployee: ManagedUser = {
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Marcos Barbeiro',
      email: 'marcos@barbeariab7.local',
      phone: '11977776666',
      role: 'EMPLOYEE',
      isActive: true,
      createdAt: '2026-12-23T12:00:00.000Z',
      updatedAt: '2026-12-23T12:00:00.000Z',
    };
    mockedApi.createUser.mockResolvedValue(createdEmployee);

    const { invalidateSpy } = renderPage();
    await screen.findByRole('listitem', { name: 'Felipe Barbeiro' });

    await user.click(screen.getByRole('button', { name: 'Novo membro' }));

    const roleSelect = screen.getByLabelText('Perfil de acesso *');
    expect(
      within(roleSelect).queryByRole('option', { name: 'Cliente' }),
    ).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Senha inicial *'), '12345');
    await user.click(screen.getByRole('button', { name: 'Cadastrar membro' }));

    expect(
      await screen.findByText('Informe o nome (mínimo de 2 caracteres).'),
    ).toBeInTheDocument();
    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Informe o telefone com DDD.')).toBeInTheDocument();
    expect(
      screen.getByText('A senha deve ter pelo menos 6 caracteres.'),
    ).toBeInTheDocument();
    expect(mockedApi.createUser).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText('Nome completo *'),
      'Marcos Barbeiro',
    );
    await user.type(
      screen.getByLabelText('E-mail *'),
      'Marcos@BarbeariaB7.local',
    );
    await user.type(
      screen.getByLabelText('Telefone (WhatsApp) *'),
      '11977776666',
    );
    await user.clear(screen.getByLabelText('Senha inicial *'));
    await user.type(
      screen.getByLabelText('Senha inicial *'),
      'SenhaInicial123',
    );
    await user.click(screen.getByRole('button', { name: 'Cadastrar membro' }));

    expect(
      await screen.findByText(
        'Usuário "Marcos Barbeiro" cadastrado com sucesso.',
      ),
    ).toBeInTheDocument();
    expect(mockedApi.createUser).toHaveBeenCalledWith({
      name: 'Marcos Barbeiro',
      email: 'marcos@barbeariab7.local',
      phone: '(11) 97777-6666',
      role: 'EMPLOYEE',
      password: 'SenhaInicial123',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] });
  });

  it('edita funcionário sem enviar password quando o campo de nova senha fica vazio e envia quando preenchido', async () => {
    const user = userEvent.setup();
    mockedApi.updateUser.mockResolvedValue({
      ...ACTIVE_EMPLOYEE,
      name: 'Felipe Sênior',
      role: 'ADMIN',
    });

    const { invalidateSpy } = renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Editar Felipe Barbeiro' }),
    );

    const nameInput = screen.getByLabelText('Nome completo *');
    expect(nameInput).toHaveValue('Felipe Barbeiro');
    expect(screen.getByLabelText('Telefone (WhatsApp) *')).toHaveValue(
      '(11) 99999-0002',
    );

    await user.clear(nameInput);
    await user.type(nameInput, 'Felipe Sênior');
    await user.selectOptions(
      screen.getByLabelText('Perfil de acesso *'),
      'ADMIN',
    );
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(
        'Usuário "Felipe Sênior" atualizado com sucesso.',
      ),
    ).toBeInTheDocument();

    const firstUpdatePayload = mockedApi.updateUser.mock
      .calls[0]?.[1] as UpdateUserInput;
    expect(mockedApi.updateUser).toHaveBeenNthCalledWith(
      1,
      ACTIVE_EMPLOYEE.id,
      {
        name: 'Felipe Sênior',
        email: 'funcionario@barbeariab7.local',
        phone: '(11) 99999-0002',
        role: 'ADMIN',
      },
    );
    expect(Object.hasOwn(firstUpdatePayload, 'password')).toBe(false);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] });

    await user.click(
      screen.getByRole('button', { name: 'Editar Felipe Barbeiro' }),
    );
    await user.type(screen.getByLabelText('Nova senha (opcional)'), '123');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText('A nova senha deve ter pelo menos 6 caracteres.'),
    ).toBeInTheDocument();
    expect(mockedApi.updateUser).toHaveBeenCalledTimes(1);

    await user.clear(screen.getByLabelText('Nova senha (opcional)'));
    await user.type(
      screen.getByLabelText('Nova senha (opcional)'),
      'NovaSenha@123',
    );
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(mockedApi.updateUser).toHaveBeenNthCalledWith(
        2,
        ACTIVE_EMPLOYEE.id,
        {
          name: 'Felipe Barbeiro',
          email: 'funcionario@barbeariab7.local',
          phone: '(11) 99999-0002',
          role: 'EMPLOYEE',
          password: 'NovaSenha@123',
        },
      );
    });
  });

  it('desativa e reativa contas de outros usuários invalidando a query ["users"]', async () => {
    const user = userEvent.setup();
    mockedApi.deactivateUser.mockResolvedValue({
      ...ACTIVE_EMPLOYEE,
      isActive: false,
    });
    mockedApi.activateUser.mockResolvedValue({
      ...INACTIVE_EMPLOYEE,
      isActive: true,
    });

    const { invalidateSpy } = renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Desativar Felipe Barbeiro' }),
    );
    expect(
      await screen.findByText(
        'Usuário "Felipe Barbeiro" desativado com sucesso.',
      ),
    ).toBeInTheDocument();
    expect(mockedApi.deactivateUser).toHaveBeenCalledWith(ACTIVE_EMPLOYEE.id);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] });

    await user.click(
      screen.getByRole('button', { name: 'Reativar Lucas Ex-Barbeiro' }),
    );
    expect(
      await screen.findByText(
        'Usuário "Lucas Ex-Barbeiro" reativado com sucesso.',
      ),
    ).toBeInTheDocument();
    expect(mockedApi.activateUser).toHaveBeenCalledWith(INACTIVE_EMPLOYEE.id);
  });

  it('protege visualmente o ADMIN logado contra auto-desativação e alteração do próprio role', async () => {
    const user = userEvent.setup();
    mockedApi.updateUser.mockResolvedValue({
      ...LOGGED_ADMIN,
      name: 'Ana Admin Atualizada',
    });

    renderPage(LOGGED_ADMIN);

    const selfItem = await screen.findByRole('listitem', {
      name: 'Ana Administradora',
    });
    expect(within(selfItem).getByText('Sua conta')).toBeInTheDocument();
    expect(
      within(selfItem).getByText(
        'Você não pode desativar a própria conta de administrador.',
      ),
    ).toBeInTheDocument();

    const selfDeactivateButton = within(selfItem).getByRole('button', {
      name: 'Desativar Ana Administradora',
    });
    expect(selfDeactivateButton).toBeDisabled();

    const otherAdminDeactivateButton = screen.getByRole('button', {
      name: 'Desativar Bruno Gestor',
    });
    expect(otherAdminDeactivateButton).toBeEnabled();

    await user.click(
      within(selfItem).getByRole('button', {
        name: 'Editar Ana Administradora',
      }),
    );

    const roleSelect = screen.getByLabelText('Perfil de acesso *');
    expect(roleSelect).toBeDisabled();
    expect(
      screen.getByText(
        'Por segurança, você não pode alterar o perfil da sua própria conta de administrador.',
      ),
    ).toBeInTheDocument();

    const nameInput = screen.getByLabelText('Nome completo *');
    await user.clear(nameInput);
    await user.type(nameInput, 'Ana Admin Atualizada');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(
        'Usuário "Ana Admin Atualizada" atualizado com sucesso.',
      ),
    ).toBeInTheDocument();

    const selfUpdatePayload = mockedApi.updateUser.mock
      .calls[0]?.[1] as UpdateUserInput;
    expect(mockedApi.updateUser).toHaveBeenCalledWith(LOGGED_ADMIN.id, {
      name: 'Ana Admin Atualizada',
      email: 'admin@barbeariab7.local',
      phone: '(11) 99999-0001',
    });
    expect(Object.hasOwn(selfUpdatePayload, 'role')).toBe(false);
    expect(mockedApi.deactivateUser).not.toHaveBeenCalled();
  });

  it('exibe erros 409 EMAIL_ALREADY_EXISTS e 422 SELF_ACTION_FORBIDDEN retornados pelo back-end', async () => {
    const user = userEvent.setup();
    mockedApi.createUser.mockRejectedValueOnce(
      new ApiClientError({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Já existe uma conta cadastrada com este e-mail.',
        statusCode: 409,
      }),
    );
    mockedApi.deactivateUser.mockRejectedValueOnce(
      new ApiClientError({
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'Não é permitido desativar a própria conta de administrador.',
        statusCode: 422,
      }),
    );

    renderPage(LOGGED_ADMIN);
    await screen.findByRole('listitem', { name: 'Felipe Barbeiro' });

    await user.click(screen.getByRole('button', { name: 'Novo membro' }));
    await user.type(
      screen.getByLabelText('Nome completo *'),
      'Duplicado Silva',
    );
    await user.type(
      screen.getByLabelText('E-mail *'),
      'funcionario@barbeariab7.local',
    );
    await user.type(
      screen.getByLabelText('Telefone (WhatsApp) *'),
      '11977776666',
    );
    await user.type(screen.getByLabelText('Senha inicial *'), 'Senha123');
    await user.click(screen.getByRole('button', { name: 'Cadastrar membro' }));

    expect(
      await screen.findByText(
        'Já existe uma conta cadastrada com este e-mail.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('form', { name: 'Novo membro da equipe' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(
      screen.getByRole('button', { name: 'Desativar Bruno Gestor' }),
    );

    expect(
      await screen.findByText(
        'Não é permitido desativar a própria conta de administrador.',
      ),
    ).toBeInTheDocument();
  });
});

describe('createUsersManagementApi', () => {
  it('mapeia corretamente GET, POST e PATCH nos endpoints de /api/users', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
      tokenProvider: () => 'jwt-admin',
    });
    const api = createUsersManagementApi(client);

    await api.listUsers({
      role: 'EMPLOYEE',
      includeInactive: true,
      search: 'Felipe',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:3333/api/users?role=EMPLOYEE&includeInactive=true&search=Felipe',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin',
        }),
      }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(ACTIVE_EMPLOYEE), { status: 201 }),
    );
    await api.createUser({
      name: 'Felipe Barbeiro',
      email: 'funcionario@barbeariab7.local',
      phone: '(11) 99999-0002',
      role: 'EMPLOYEE',
      password: 'Func@123',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'http://localhost:3333/api/users',
      expect.objectContaining({ method: 'POST' }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(ACTIVE_EMPLOYEE), { status: 200 }),
    );
    await api.updateUser(ACTIVE_EMPLOYEE.id, { name: 'Felipe Atualizado' });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `http://localhost:3333/api/users/${ACTIVE_EMPLOYEE.id}`,
      expect.objectContaining({ method: 'PATCH' }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(INACTIVE_EMPLOYEE), { status: 200 }),
    );
    await api.deactivateUser(ACTIVE_EMPLOYEE.id);
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `http://localhost:3333/api/users/${ACTIVE_EMPLOYEE.id}/deactivate`,
      expect.objectContaining({ method: 'PATCH' }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(ACTIVE_EMPLOYEE), { status: 200 }),
    );
    await api.activateUser(INACTIVE_EMPLOYEE.id);
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      `http://localhost:3333/api/users/${INACTIVE_EMPLOYEE.id}/activate`,
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
