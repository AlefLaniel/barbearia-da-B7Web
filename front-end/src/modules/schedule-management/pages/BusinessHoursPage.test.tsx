import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { BusinessHoursDay } from '../business-hours.api';
import { BusinessHoursPage } from './BusinessHoursPage';

const mockedApi = vi.hoisted(() => ({
  listBusinessHours: vi.fn(),
  updateBusinessHours: vi.fn(),
}));

vi.mock('../business-hours.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../business-hours.api')>()),
  businessHoursApi: mockedApi,
}));

const SUNDAY = 0;

function buildWeek(): BusinessHoursDay[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    id: `id-${dayOfWeek}`,
    dayOfWeek,
    isOpen: dayOfWeek !== SUNDAY,
    openTime: '09:00',
    closeTime: '19:00',
    slotIntervalMinutes: 30,
    updatedAt: '2030-01-01T10:00:00.000Z',
  })).reverse();
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <AppProviders queryClient={queryClient}>
      <BusinessHoursPage />
    </AppProviders>,
  );
  return { invalidateSpy };
}

describe('BusinessHoursPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listBusinessHours.mockResolvedValue(buildWeek());
  });

  it('carrega os 7 dias ordenados de Domingo a Sábado com status aberto/fechado', async () => {
    renderPage();

    const dayGroups = await screen.findAllByRole('group');
    expect(dayGroups.map((group) => group.getAttribute('aria-label'))).toEqual([
      'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado',
    ]);
    expect(screen.getByLabelText('Domingo aberto')).not.toBeChecked();
    expect(screen.queryByLabelText('Abertura (Domingo)')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Abertura (Segunda-feira)')).toHaveValue('09:00');
  });

  it('impede salvar quando a abertura não é anterior ao fechamento', async () => {
    const user = userEvent.setup();
    renderPage();

    const closeInput = await screen.findByLabelText('Fechamento (Segunda-feira)');
    await user.clear(closeInput);
    await user.type(closeInput, '08:00');
    await user.click(screen.getByRole('button', { name: 'Salvar expediente' }));

    expect(await screen.findByText('O fechamento deve ser posterior à abertura.')).toBeInTheDocument();
    expect(mockedApi.updateBusinessHours).not.toHaveBeenCalled();
  });

  it('salva o expediente alterado e invalida os caches relacionados', async () => {
    const user = userEvent.setup();
    mockedApi.updateBusinessHours.mockImplementation(async ({ days }) =>
      days.map((day: BusinessHoursDay) => ({ ...day, id: `id-${day.dayOfWeek}`, updatedAt: '2030-01-02T10:00:00.000Z' })),
    );
    const { invalidateSpy } = renderPage();

    await user.click(await screen.findByLabelText('Domingo aberto'));
    const sundayOpen = screen.getByLabelText('Abertura (Domingo)');
    await user.clear(sundayOpen);
    await user.type(sundayOpen, '10:00');
    const sundayClose = screen.getByLabelText('Fechamento (Domingo)');
    await user.clear(sundayClose);
    await user.type(sundayClose, '14:00');
    await user.click(screen.getByLabelText('Sábado aberto'));
    const mondayInterval = screen.getByLabelText('Intervalo em minutos (Segunda-feira)');
    await user.clear(mondayInterval);
    await user.type(mondayInterval, '15');
    await user.click(screen.getByRole('button', { name: 'Salvar expediente' }));

    expect(await screen.findByText('Expediente atualizado com sucesso.')).toBeInTheDocument();
    const payload = mockedApi.updateBusinessHours.mock.calls[0]?.[0];
    expect(payload.days).toHaveLength(7);
    expect(payload.days[0]).toEqual({ dayOfWeek: 0, isOpen: true, openTime: '10:00', closeTime: '14:00', slotIntervalMinutes: 30 });
    expect(payload.days[1]).toMatchObject({ dayOfWeek: 1, isOpen: true, slotIntervalMinutes: 15 });
    expect(payload.days[6]).toMatchObject({ dayOfWeek: 6, isOpen: false });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['business-hours'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['services'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['availability'] });
  });

  it('exibe a mensagem do back-end quando o salvamento falha', async () => {
    const user = userEvent.setup();
    mockedApi.updateBusinessHours.mockRejectedValue(
      new ApiClientError({ code: 'VALIDATION_ERROR', message: 'Configuração inválida.', statusCode: 400 }),
    );
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Salvar expediente' }));
    expect(await screen.findByText('Configuração inválida.')).toBeInTheDocument();
  });
});
