import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { AuthUser } from '../auth.types';
import { tokenStorage } from '../token-storage';
import { RegisterPage } from './RegisterPage';

const mockedAuthApi = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

vi.mock('../auth.api', () => ({
  authApi: mockedAuthApi,
}));

const REGISTERED_CUSTOMER: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Mariana Costa',
  email: 'mariana@email.com',
  phone: '11988887777',
  role: 'CUSTOMER',
  isActive: true,
  createdAt: '2026-12-23T12:00:00.000Z',
  updatedAt: '2026-12-23T12:00:00.000Z',
};

function renderRegisterFlow() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/cadastro']}>
        <Routes>
          <Route path="/cadastro" element={<RegisterPage />} />
          <Route path="/login" element={<h1>Tela de Login</h1>} />
          <Route path="/" element={<h1>Home Cliente Agendar</h1>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clearStoredToken();
  });

  it('valida nome, e-mail, telefone e senha mínima antes de enviar', async () => {
    const user = userEvent.setup();
    renderRegisterFlow();

    await user.type(screen.getByLabelText('Nome completo *'), 'A');
    await user.type(screen.getByLabelText('E-mail *'), 'invalido');
    await user.type(screen.getByLabelText('Telefone (WhatsApp) *'), '1199');
    await user.type(screen.getByLabelText('Senha *'), '12345');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      await screen.findByText('Informe seu nome (mínimo de 2 caracteres).'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Informe um e-mail válido.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Informe um telefone válido com DDD (ex.: (11) 99999-8888).',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('A senha deve ter pelo menos 6 caracteres.'),
    ).toBeInTheDocument();
    expect(mockedAuthApi.register).not.toHaveBeenCalled();
  });

  it('formata o telefone, cadastra o cliente, persiste o JWT e redireciona para /', async () => {
    const user = userEvent.setup();
    mockedAuthApi.register.mockResolvedValue({
      token: 'jwt-novo-cliente',
      user: REGISTERED_CUSTOMER,
    });

    renderRegisterFlow();

    await user.type(screen.getByLabelText('Nome completo *'), 'Mariana Costa');
    await user.type(screen.getByLabelText('E-mail *'), 'mariana@email.com');
    await user.type(
      screen.getByLabelText('Telefone (WhatsApp) *'),
      '11988887777',
    );
    await user.type(screen.getByLabelText('Senha *'), 'SenhaSegura123');

    expect(screen.getByLabelText('Telefone (WhatsApp) *')).toHaveValue(
      '(11) 98888-7777',
    );

    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      await screen.findByRole('heading', { name: 'Home Cliente Agendar' }),
    ).toBeInTheDocument();
    expect(mockedAuthApi.register).toHaveBeenCalledWith({
      name: 'Mariana Costa',
      email: 'mariana@email.com',
      phone: '(11) 98888-7777',
      password: 'SenhaSegura123',
    });
    expect(tokenStorage.getStoredToken()).toBe('jwt-novo-cliente');
  });

  it('exibe erro 409 EMAIL_ALREADY_EXISTS retornado pelo back-end no FeedbackBanner', async () => {
    const user = userEvent.setup();
    mockedAuthApi.register.mockRejectedValue(
      new ApiClientError({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Já existe uma conta cadastrada com este e-mail.',
        statusCode: 409,
      }),
    );

    renderRegisterFlow();

    await user.type(screen.getByLabelText('Nome completo *'), 'Mariana Costa');
    await user.type(screen.getByLabelText('E-mail *'), 'mariana@email.com');
    await user.type(
      screen.getByLabelText('Telefone (WhatsApp) *'),
      '11988887777',
    );
    await user.type(screen.getByLabelText('Senha *'), 'SenhaSegura123');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível concluir o cadastro');
    expect(alert).toHaveTextContent(
      'Já existe uma conta cadastrada com este e-mail.',
    );
  });

  it('permite navegar para /login caso o visitante já possua conta', async () => {
    const user = userEvent.setup();
    renderRegisterFlow();

    await user.click(screen.getByRole('link', { name: 'Entrar agora' }));
    expect(
      await screen.findByRole('heading', { name: 'Tela de Login' }),
    ).toBeInTheDocument();
  });
});
