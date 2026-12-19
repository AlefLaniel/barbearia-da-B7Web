import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import type { Appointment } from '../../booking/booking.types';
import { ScheduleListPage } from './ScheduleListPage';

const mockedApi = vi.hoisted(() => ({
  listFutureAppointments: vi.fn(),
  cancelAppointment: vi.fn(),
}));

vi.mock('../appointments.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../appointments.api')>()),
  scheduleApi: mockedApi,
}));

const FIRST_APPOINTMENT: Appointment = {
  id: '11111111-1111-4111-8111-111111111111',
  serviceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  customerName: 'João Silva',
  customerPhone: '(11) 99999-8888',
  customerEmail: 'joao@example.com',
  startAt: '2030-07-08T12:00:00.000Z',
  endAt: '2030-07-08T12:30:00.000Z',
  status: 'SCHEDULED',
  createdAt: '2030-01-01T10:00:00.000Z',
  cancelledAt: null,
  service: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Corte Clássico',
    durationMinutes: 30,
    priceInCents: 4500,
  },
};

const SECOND_APPOINTMENT: Appointment = {
  ...FIRST_APPOINTMENT,
  id: '22222222-2222-4222-8222-222222222222',
  customerName: 'Maria Souza',
  customerPhone: '(21) 98888-7777',
  customerEmail: null,
  startAt: '2030-07-09T14:00:00.000Z',
  endAt: '2030-07-09T14:45:00.000Z',
  service: {
    ...FIRST_APPOINTMENT.service,
    name: 'Barba',
    durationMinutes: 45,
  },
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <AppProviders queryClient={queryClient}>
      <ScheduleListPage />
    </AppProviders>,
  );
  return { invalidateSpy };
}

describe('ScheduleListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listFutureAppointments.mockResolvedValue([
      SECOND_APPOINTMENT,
      FIRST_APPOINTMENT,
    ]);
  });

  it('lista os agendamentos em ordem cronológica com os dados do cliente e serviço', async () => {
    renderPage();

    const appointmentList = await screen.findByRole('list', {
      name: 'Agendamentos futuros',
    });
    const cards = within(appointmentList).getAllByRole('article');

    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
      'Agendamento de João Silva',
      'Agendamento de Maria Souza',
    ]);
    expect(within(cards[0]!).getByText('Corte Clássico')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('(11) 99999-8888')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('joao@example.com')).toBeInTheDocument();
    expect(within(cards[0]!).getByText(FIRST_APPOINTMENT.id)).toBeInTheDocument();
    expect(within(cards[1]!).queryByText('E-mail')).not.toBeInTheDocument();
    expect(mockedApi.listFutureAppointments).toHaveBeenCalledWith({
      date: undefined,
      customer: undefined,
    });
  });

  it('combina os filtros de data e cliente e permite limpá-los', async () => {
    const user = userEvent.setup();
    renderPage();

    const dateInput = screen.getByLabelText('Data');
    fireEvent.change(dateInput, { target: { value: '2030-07-08' } });
    await user.type(screen.getByLabelText('Cliente'), 'joao@example.com');

    await waitFor(() => {
      expect(mockedApi.listFutureAppointments).toHaveBeenLastCalledWith({
        date: '2030-07-08',
        customer: 'joao@example.com',
      });
    });

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(dateInput).toHaveValue('');
    expect(screen.getByLabelText('Cliente')).toHaveValue('');
    await waitFor(() => {
      expect(mockedApi.listFutureAppointments).toHaveBeenLastCalledWith({
        date: undefined,
        customer: undefined,
      });
    });
  });

  it('solicita confirmação e cancela o agendamento invalidando as queries de agenda e disponibilidade', async () => {
    const user = userEvent.setup();
    let isCancelled = false;
    mockedApi.listFutureAppointments.mockImplementation(() =>
      Promise.resolve(isCancelled ? [SECOND_APPOINTMENT] : [FIRST_APPOINTMENT, SECOND_APPOINTMENT]),
    );
    mockedApi.cancelAppointment.mockImplementation(async () => {
      isCancelled = true;
      return { ...FIRST_APPOINTMENT, status: 'CANCELLED', cancelledAt: '2030-07-01T10:00:00.000Z' };
    });
    const { invalidateSpy } = renderPage();

    const cancelButtons = await screen.findAllByRole('button', {
      name: 'Cancelar agendamento de João Silva',
    });
    await user.click(cancelButtons[0]!);

    expect(screen.getByRole('alertdialog', { name: 'Confirmar cancelamento?' })).toBeInTheDocument();
    expect(mockedApi.cancelAppointment).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Sim, cancelar agendamento' }));

    expect(await screen.findByText(/Agendamento cancelado com sucesso/)).toBeInTheDocument();
    expect(mockedApi.cancelAppointment).toHaveBeenCalledWith(FIRST_APPOINTMENT.id);
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['appointments'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['availability'] });
    });
    expect(screen.queryByRole('article', { name: 'Agendamento de João Silva' })).not.toBeInTheDocument();
  });

  it('distingue agenda sem agendamentos de resultados vazios após filtrar', async () => {
    const user = userEvent.setup();
    mockedApi.listFutureAppointments.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText('Sem agendamentos futuros')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Data'), {
      target: { value: '2030-07-08' },
    });

    expect(await screen.findByText('Nenhum resultado para o filtro')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  });

  it('exibe erro de carregamento da API', async () => {
    mockedApi.listFutureAppointments.mockRejectedValue(new Error('falha'));
    renderPage();

    expect(await screen.findByText('Não foi possível carregar a agenda')).toBeInTheDocument();
    expect(screen.getByText('Ocorreu um erro inesperado. Tente novamente.')).toBeInTheDocument();
  });
});
