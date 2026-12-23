import { QueryClient } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { Appointment } from '../../booking/booking.types';
import { MyAppointmentsPage } from './MyAppointmentsPage';

const mockedCustomerAppointmentsApi = vi.hoisted(() => ({
  listMyAppointments: vi.fn(),
  cancelByLookup: vi.fn(),
  cancelById: vi.fn(),
}));

vi.mock('../customer-appointments.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../customer-appointments.api')>()),
  customerAppointmentsApi: mockedCustomerAppointmentsApi,
}));

const FUTURE_APPOINTMENT: Appointment = {
  id: 'aaaa1111-1111-4111-8111-111111111111',
  serviceId: '11111111-1111-4111-8111-111111111111',
  customerId: 'customer-1',
  customerName: 'Cliente B7Web',
  customerPhone: '11999990003',
  customerEmail: 'cliente@barbeariab7.local',
  startAt: '2030-01-08T13:00:00.000Z',
  endAt: '2030-01-08T13:30:00.000Z',
  status: 'SCHEDULED',
  createdAt: '2030-01-07T10:00:00.000Z',
  cancelledAt: null,
  service: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Corte Masculino',
    durationMinutes: 30,
    priceInCents: 4500,
  },
};

const PAST_APPOINTMENT: Appointment = {
  id: 'bbbb2222-2222-4222-8222-222222222222',
  serviceId: '22222222-2222-4222-8222-222222222222',
  customerId: 'customer-1',
  customerName: 'Cliente B7Web',
  customerPhone: '11999990003',
  customerEmail: 'cliente@barbeariab7.local',
  startAt: '2030-01-05T14:00:00.000Z',
  endAt: '2030-01-05T14:30:00.000Z',
  status: 'SCHEDULED',
  createdAt: '2030-01-02T10:00:00.000Z',
  cancelledAt: null,
  service: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Barba Completa',
    durationMinutes: 30,
    priceInCents: 3500,
  },
};

const CANCELLED_APPOINTMENT: Appointment = {
  id: 'cccc3333-3333-4333-8333-333333333333',
  serviceId: '33333333-3333-4333-8333-333333333333',
  customerId: null,
  customerName: 'Cliente B7Web',
  customerPhone: '11999990003',
  customerEmail: null,
  startAt: '2030-01-09T18:00:00.000Z',
  endAt: '2030-01-09T19:00:00.000Z',
  status: 'CANCELLED',
  createdAt: '2030-01-06T10:00:00.000Z',
  cancelledAt: '2030-01-06T15:00:00.000Z',
  service: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Combo Corte + Barba',
    durationMinutes: 60,
    priceInCents: 7000,
  },
};

function renderMyAppointmentsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const view = render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/meus-agendamentos']}>
        <MyAppointmentsPage />
      </MemoryRouter>
    </AppProviders>,
  );

  return { ...view, queryClient };
}

describe('MyAppointmentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-07T11:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('lista agendamentos futuros ativos por padrão (includeHistory=false) exibindo serviço, preço, status, telefone e ID', async () => {
    mockedCustomerAppointmentsApi.listMyAppointments.mockResolvedValue([
      FUTURE_APPOINTMENT,
    ]);

    renderMyAppointmentsPage();

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Corte Masculino' }),
    ).toBeInTheDocument();
    expect(
      mockedCustomerAppointmentsApi.listMyAppointments,
    ).toHaveBeenCalledWith(false);
    expect(screen.getByText('Confirmado')).toBeInTheDocument();
    expect(screen.getByText(/30 min • R\$ 45,00/)).toBeInTheDocument();
    expect(screen.getByText('(11) 99999-0003')).toBeInTheDocument();
    expect(screen.getByText(FUTURE_APPOINTMENT.id)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Cancelar agendamento/i }),
    ).toBeInTheDocument();
  });

  it('alterna exibição do histórico (includeHistory=true) e oculta botão de cancelar para itens passados ou já cancelados', async () => {
    const user = userEvent.setup();
    mockedCustomerAppointmentsApi.listMyAppointments.mockImplementation(
      async (includeHistory: boolean) =>
        includeHistory
          ? [CANCELLED_APPOINTMENT, FUTURE_APPOINTMENT, PAST_APPOINTMENT]
          : [FUTURE_APPOINTMENT],
    );

    renderMyAppointmentsPage();

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Corte Masculino' }),
    ).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', {
      name: 'Exibir histórico',
    });
    expect(toggleButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggleButton);

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Combo Corte + Barba',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Barba Completa' }),
    ).toBeInTheDocument();
    expect(
      mockedCustomerAppointmentsApi.listMyAppointments,
    ).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole('button', { name: 'Ocultar histórico' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Cancelado')).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole('button', {
      name: /Cancelar agendamento/i,
    });
    expect(cancelButtons).toHaveLength(1);
  });

  it('cancela um agendamento futuro ativo mediante confirmação explícita e invalida caches de appointments e availability', async () => {
    const user = userEvent.setup();
    mockedCustomerAppointmentsApi.listMyAppointments
      .mockResolvedValueOnce([FUTURE_APPOINTMENT])
      .mockResolvedValueOnce([]);
    mockedCustomerAppointmentsApi.cancelById.mockResolvedValue({
      ...FUTURE_APPOINTMENT,
      status: 'CANCELLED',
      cancelledAt: '2030-01-07T11:05:00.000Z',
    });

    const { queryClient } = renderMyAppointmentsPage();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const cancelButton = await screen.findByRole('button', {
      name: /Cancelar agendamento/i,
    });
    await user.click(cancelButton);

    const dialog = screen.getByRole('alertdialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Confirmar cancelamento?' }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', {
        name: 'Sim, cancelar agendamento',
      }),
    );

    expect(mockedCustomerAppointmentsApi.cancelById).toHaveBeenCalledWith(
      FUTURE_APPOINTMENT.id,
    );
    expect(
      await screen.findByText(/Agendamento cancelado com sucesso/i),
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['appointments'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['availability'],
    });
  });

  it('exibe estado vazio com link para novo agendamento e trata erro da API', async () => {
    mockedCustomerAppointmentsApi.listMyAppointments.mockResolvedValueOnce([]);

    const { unmount } = renderMyAppointmentsPage();

    expect(
      await screen.findByText('Você não possui agendamentos futuros ativos'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Agendar novo horário' }),
    ).toHaveAttribute('href', '/');
    unmount();

    mockedCustomerAppointmentsApi.listMyAppointments.mockRejectedValueOnce(
      new ApiClientError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Falha temporária no servidor.',
        statusCode: 500,
      }),
    );

    renderMyAppointmentsPage();

    expect(
      await screen.findByText(
        'Não foi possível carregar seus agendamentos',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Falha temporária no servidor.'),
    ).toBeInTheDocument();
  });
});
