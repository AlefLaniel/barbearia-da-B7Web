import { QueryClient } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { ManagedService } from '../services-management.api';
import { ServicesManagementPage } from './ServicesManagementPage';

const mockedApi = vi.hoisted(() => ({
  listAllServices: vi.fn(),
  createService: vi.fn(),
  updateService: vi.fn(),
  deactivateService: vi.fn(),
  activateService: vi.fn(),
}));

vi.mock('../services-management.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services-management.api')>()),
  servicesManagementApi: mockedApi,
}));

const ACTIVE_SERVICE: ManagedService = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Corte Clássico',
  durationMinutes: 30,
  priceInCents: 4500,
  description: 'Corte com tesoura e máquina',
  isActive: true,
  createdAt: '2030-01-01T10:00:00.000Z',
  updatedAt: '2030-01-01T10:00:00.000Z',
};

const INACTIVE_SERVICE: ManagedService = {
  ...ACTIVE_SERVICE,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Barba Completa',
  priceInCents: 3000,
  description: null,
  isActive: false,
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <AppProviders queryClient={queryClient}>
      <ServicesManagementPage />
    </AppProviders>,
  );
  return { invalidateSpy };
}

type InvalidateSpy = ReturnType<typeof renderPage>['invalidateSpy'];

function expectCachesInvalidated(invalidateSpy: InvalidateSpy) {
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['services'] });
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['availability'] });
}

describe('ServicesManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listAllServices.mockResolvedValue([ACTIVE_SERVICE, INACTIVE_SERVICE]);
  });

  it('lista serviços ativos e desativados e permite filtrar por status', async () => {
    const user = userEvent.setup();
    renderPage();

    const activeItem = await screen.findByRole('listitem', { name: 'Corte Clássico' });
    expect(within(activeItem).getByText('Ativo')).toBeInTheDocument();
    expect(within(activeItem).getByText(/R\$ 45,00/)).toBeInTheDocument();
    const inactiveItem = screen.getByRole('listitem', { name: 'Barba Completa' });
    expect(within(inactiveItem).getByText('Desativado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Desativados' }));
    expect(screen.queryByRole('listitem', { name: 'Corte Clássico' })).not.toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Barba Completa' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ativos' }));
    expect(screen.getByRole('listitem', { name: 'Corte Clássico' })).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Barba Completa' })).not.toBeInTheDocument();
  });

  it('cadastra um novo serviço convertendo o preço para centavos', async () => {
    const user = userEvent.setup();
    mockedApi.createService.mockResolvedValue({ ...ACTIVE_SERVICE, id: 'new', name: 'Pigmentação' });
    const { invalidateSpy } = renderPage();
    await screen.findByRole('listitem', { name: 'Corte Clássico' });

    await user.click(screen.getByRole('button', { name: 'Novo serviço' }));
    await user.type(screen.getByLabelText('Nome *'), 'Pigmentação');
    await user.clear(screen.getByLabelText('Duração (minutos) *'));
    await user.type(screen.getByLabelText('Duração (minutos) *'), '45');
    await user.type(screen.getByLabelText('Preço (R$) *'), '1.250,9');
    await user.click(screen.getByRole('button', { name: 'Cadastrar serviço' }));

    expect(await screen.findByText('Serviço "Pigmentação" cadastrado com sucesso.')).toBeInTheDocument();
    expect(mockedApi.createService).toHaveBeenCalledWith({
      name: 'Pigmentação',
      durationMinutes: 45,
      priceInCents: 125090,
      description: null,
    });
    expectCachesInvalidated(invalidateSpy);
  });

  it('exibe erros de validação e não envia formulário inválido', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('listitem', { name: 'Corte Clássico' });

    await user.click(screen.getByRole('button', { name: 'Novo serviço' }));
    await user.type(screen.getByLabelText('Preço (R$) *'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Cadastrar serviço' }));

    expect(await screen.findByText(/Informe o nome/)).toBeInTheDocument();
    expect(screen.getByText('Informe um preço válido (ex.: 45,00).')).toBeInTheDocument();
    expect(mockedApi.createService).not.toHaveBeenCalled();
  });

  it('edita um serviço existente com valores pré-preenchidos', async () => {
    const user = userEvent.setup();
    mockedApi.updateService.mockResolvedValue({ ...ACTIVE_SERVICE, priceInCents: 5000 });
    const { invalidateSpy } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Editar Corte Clássico' }));
    const priceInput = screen.getByLabelText('Preço (R$) *');
    expect(priceInput).toHaveValue('45,00');
    await user.clear(priceInput);
    await user.type(priceInput, '50');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText('Serviço "Corte Clássico" atualizado com sucesso.')).toBeInTheDocument();
    expect(mockedApi.updateService).toHaveBeenCalledWith(ACTIVE_SERVICE.id, {
      name: 'Corte Clássico',
      durationMinutes: 30,
      priceInCents: 5000,
      description: 'Corte com tesoura e máquina',
    });
    expectCachesInvalidated(invalidateSpy);
  });

  it('desativa e reativa serviços', async () => {
    const user = userEvent.setup();
    mockedApi.deactivateService.mockResolvedValue({ ...ACTIVE_SERVICE, isActive: false });
    mockedApi.activateService.mockResolvedValue({ ...INACTIVE_SERVICE, isActive: true });
    const { invalidateSpy } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Desativar Corte Clássico' }));
    expect(await screen.findByText('Serviço "Corte Clássico" desativado com sucesso.')).toBeInTheDocument();
    expect(mockedApi.deactivateService).toHaveBeenCalledWith(ACTIVE_SERVICE.id);
    expectCachesInvalidated(invalidateSpy);

    await user.click(screen.getByRole('button', { name: 'Reativar Barba Completa' }));
    expect(await screen.findByText('Serviço "Barba Completa" reativado com sucesso.')).toBeInTheDocument();
    expect(mockedApi.activateService).toHaveBeenCalledWith(INACTIVE_SERVICE.id);
  });

  it('exibe a mensagem do back-end quando a mutação falha', async () => {
    const user = userEvent.setup();
    mockedApi.deactivateService.mockRejectedValue(
      new ApiClientError({ code: 'SERVICE_NOT_FOUND', message: 'Serviço não encontrado.', statusCode: 404 }),
    );
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Desativar Corte Clássico' }));
    expect(await screen.findByText('Serviço não encontrado.')).toBeInTheDocument();
  });
});
