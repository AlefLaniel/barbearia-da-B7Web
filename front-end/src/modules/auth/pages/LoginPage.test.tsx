import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { AuthUser } from '../auth.types';
import { tokenStorage } from '../token-storage';
import { LoginPage } from './LoginPage';

const mockedAuthApi = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

vi.mock('../auth.api', () => ({
  authApi: mockedAuthApi,
}));

function buildUser(role: AuthUser['role']): AuthUser {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Carlos Pereira',
    email: 'carlos@barbeariab7.local',
    phone: '11999990003',
    role,
    isActive: true,
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  };
}

function renderLoginFlow() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/cadastro" element={<h1>Tela de Cadastro</h1>} />
          <Route path="/" element={<h1>Home Cliente Agendar</h1>} />
          <Route path="/admin/agenda" element={<h1>Painel Agenda</h1>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clearStoredToken();
  });

  it('valida campos obrigatórios, formato de e-mail e tamanho mínimo da senha', async () => {
    const user = userEvent.setup();
    renderLoginFlow();

    await user.type(screen.getByLabelText('E-mail *'), 'email-invalido');
    await user.type(screen.getByLabelText('Senha *'), '123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(
      await screen.findByText('Informe um e-mail válido.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('A senha deve ter pelo menos 6 caracteres.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail *')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(mockedAuthApi.login).not.toHaveBeenCalled();
  });

  it('autentica cliente (CUSTOMER), salva token JWT e redireciona para /', async () => {
    const user = userEvent.setup();
    mockedAuthApi.login.mockResolvedValue({
      token: 'jwt-cliente-123',
      user: buildUser('CUSTOMER'),
    });

    renderLoginFlow();

    await user.type(
      screen.getByLabelText('E-mail *'),
      'cliente@barbeariab7.local',
    );
    await user.type(screen.getByLabelText('Senha *'), 'Cliente@123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(
      await screen.findByRole('heading', { name: 'Home Cliente Agendar' }),
    ).toBeInTheDocument();
    expect(mockedAuthApi.login).toHaveBeenCalledWith({
      email: 'cliente@barbeariab7.local',
      password: 'Cliente@123',
    });
    expect(tokenStorage.getStoredToken()).toBe('jwt-cliente-123');
  });

  it.each(['EMPLOYEE', 'ADMIN'] as const)(
    'autentica perfil %s e redireciona para /admin/agenda',
    async (role) => {
      const user = userEvent.setup();
      mockedAuthApi.login.mockResolvedValue({
        token: `jwt-${role}`,
        user: buildUser(role),
      });

      renderLoginFlow();

      await user.type(
        screen.getByLabelText('E-mail *'),
        'equipe@barbeariab7.local',
      );
      await user.type(screen.getByLabelText('Senha *'), 'Equipe@123');
      await user.click(screen.getByRole('button', { name: 'Entrar' }));

      expect(
        await screen.findByRole('heading', { name: 'Painel Agenda' }),
      ).toBeInTheDocument();
      expect(tokenStorage.getStoredToken()).toBe(`jwt-${role}`);
    },
  );

  it('exibe FeedbackBanner de erro para credenciais inválidas (401) ou usuário inativo (403)', async () => {
    const user = userEvent.setup();
    mockedAuthApi.login
      .mockRejectedValueOnce(
        new ApiClientError({
          code: 'INVALID_CREDENTIALS',
          message: 'E-mail ou senha inválidos.',
          statusCode: 401,
        }),
      )
      .mockRejectedValueOnce(
        new ApiClientError({
          code: 'USER_INACTIVE',
          message: 'Esta conta está desativada. Entre em contato com a barbearia.',
          statusCode: 403,
        }),
      );

    renderLoginFlow();

    await user.type(
      screen.getByLabelText('E-mail *'),
      'cliente@barbeariab7.local',
    );
    await user.type(screen.getByLabelText('Senha *'), 'SenhaErrada');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    const firstAlert = await screen.findByRole('alert');
    expect(firstAlert).toHaveTextContent('Não foi possível entrar');
    expect(firstAlert).toHaveTextContent('E-mail ou senha inválidos.');

    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    const secondAlert = await screen.findByRole('alert');
    expect(secondAlert).toHaveTextContent(
      'Esta conta está desativada. Entre em contato com a barbearia.',
    );
  });

  it('permite navegar para a tela de cadastro pelo link de rodapé', async () => {
    const user = userEvent.setup();
    renderLoginFlow();

    await user.click(
      screen.getByRole('link', { name: 'Criar conta de cliente' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Tela de Cadastro' }),
    ).toBeInTheDocument();
  });
});
