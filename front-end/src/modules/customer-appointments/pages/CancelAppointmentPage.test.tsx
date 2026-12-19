import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { Appointment } from '../../booking/booking.types';
import { CancelAppointmentPage } from './CancelAppointmentPage';

const mockedApi = vi.hoisted(() => ({
  cancelByLookup: vi.fn(),
  cancelById: vi.fn(),
}));

vi.mock('../customer-appointments.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../customer-appointments.api')>()),
  customerAppointmentsApi: mockedApi,
}));

const APPOINTMENT_ID = '99999999-9999-4999-8999-999999999999';

const CANCELLED_APPOINTMENT: Appointment = {
  id: APPOINTMENT_ID,
  serviceId: '11111111-1111-4111-8111-111111111111',
  customerName: 'João Silva',
  customerPhone: '11999998888',
  customerEmail: null,
  startAt: '2030-01-07T12:00:00.000Z',
  endAt: '2030-01-07T12:30:00.000Z',
  status: 'CANCELLED',
  createdAt: '2030-01-01T10:00:00.000Z',
  cancelledAt: '2030-01-02T10:00:00.000Z',
  service: { id: '11111111-1111-4111-8111-111111111111', name: 'Corte Clássico', durationMinutes: 30, priceInCents: 4500 },
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter>
        <CancelAppointmentPage />
      </MemoryRouter>
    </AppProviders>,
  );
  return { invalidateSpy };
}

type User = ReturnType<typeof userEvent.setup>;

async function submitById(user: User, id = APPOINTMENT_ID) {
  await user.click(screen.getByRole('button', { name: 'ID do Agendamento' }));
  await user.type(screen.getByLabelText(/ID do agendamento \*/), id);
  await user.click(screen.getByRole('button', { name: 'Localizar e cancelar' }));
}

describe('CancelAppointmentPage', () => {
  beforeEach(() => {
    mockedApi.cancelByLookup.mockReset();
    mockedApi.cancelById.mockReset();
  });

  it('alterna entre os modos de cancelamento de forma acessível', async () => {
    const user = userEvent.setup();
    renderPage();

    const lookupToggle = screen.getByRole('button', { name: 'Telefone + Data/Hora' });
    expect(lookupToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/Telefone usado/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ID do Agendamento' }));
    expect(screen.getByRole('button', { name: 'ID do Agendamento' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/ID do agendamento \*/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Telefone usado/)).not.toBeInTheDocument();
  });

  it('valida os campos do modo telefone + data/hora sem chamar a API', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Localizar e cancelar' }));

    expect(await screen.findByText(/Informe o telefone usado/)).toBeInTheDocument();
    expect(screen.getByText(/Informe a data do agendamento/)).toBeInTheDocument();
    expect(screen.getByText(/Informe o horário do agendamento/)).toBeInTheDocument();
    expect(mockedApi.cancelByLookup).not.toHaveBeenCalled();
  });

  it('cancela por telefone + data/hora após confirmação explícita e invalida os caches', async () => {
    mockedApi.cancelByLookup.mockResolvedValue(CANCELLED_APPOINTMENT);
    const user = userEvent.setup();
    const { invalidateSpy } = renderPage();

    await user.type(screen.getByLabelText(/Telefone usado/), '11999998888');
    await user.type(screen.getByLabelText(/Data do agendamento/), '2030-01-07');
    await user.type(screen.getByLabelText(/Horário do agendamento/), '09:00');
    await user.click(screen.getByRole('button', { name: 'Localizar e cancelar' }));

    expect(await screen.findByRole('alertdialog', { name: 'Confirmar cancelamento?' })).toBeInTheDocument();
    expect(mockedApi.cancelByLookup).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Sim, cancelar agendamento' }));

    expect(await screen.findByText('Agendamento cancelado com sucesso')).toBeInTheDocument();
    expect(mockedApi.cancelByLookup).toHaveBeenCalledWith({
      customerPhone: '(11) 99999-8888',
      date: '2030-01-07',
      time: '09:00',
    });
    expect(screen.getByText('João Silva')).toBeInTheDocument();
    expect(screen.getByTestId('cancelled-appointment-id')).toHaveTextContent(APPOINTMENT_ID);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['availability'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['appointments'] });
  });

  it('cancela por ID após confirmação explícita', async () => {
    mockedApi.cancelById.mockResolvedValue(CANCELLED_APPOINTMENT);
    const user = userEvent.setup();
    renderPage();

    await submitById(user);
    await user.click(await screen.findByRole('button', { name: 'Sim, cancelar agendamento' }));

    expect(await screen.findByText('Agendamento cancelado com sucesso')).toBeInTheDocument();
    expect(mockedApi.cancelById).toHaveBeenCalledWith(APPOINTMENT_ID);
    expect(screen.getByText(/Corte Clássico/)).toBeInTheDocument();
  });

  it('não dispara o cancelamento quando o usuário volta na confirmação', async () => {
    const user = userEvent.setup();
    renderPage();

    await submitById(user);
    await user.click(await screen.findByRole('button', { name: 'Voltar' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mockedApi.cancelById).not.toHaveBeenCalled();
  });

  it('rejeita ID em formato inválido', async () => {
    const user = userEvent.setup();
    renderPage();

    await submitById(user, 'abc');

    expect(await screen.findByText(/Informe um ID válido/)).toBeInTheDocument();
    expect(mockedApi.cancelById).not.toHaveBeenCalled();
  });

  it('exibe mensagem amigável quando o agendamento não é encontrado (404)', async () => {
    mockedApi.cancelById.mockRejectedValue(
      new ApiClientError({ code: 'APPOINTMENT_NOT_FOUND', message: 'not found', statusCode: 404 }),
    );
    const user = userEvent.setup();
    renderPage();

    await submitById(user);
    await user.click(await screen.findByRole('button', { name: 'Sim, cancelar agendamento' }));

    expect(await screen.findByText(/Não encontramos nenhum agendamento ativo/)).toBeInTheDocument();
  });

  it('exibe mensagem amigável quando o agendamento já está cancelado (409)', async () => {
    mockedApi.cancelByLookup.mockRejectedValue(
      new ApiClientError({ code: 'APPOINTMENT_ALREADY_CANCELLED', message: 'conflict', statusCode: 409 }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/Telefone usado/), '11999998888');
    await user.type(screen.getByLabelText(/Data do agendamento/), '2030-01-07');
    await user.type(screen.getByLabelText(/Horário do agendamento/), '09:00');
    await user.click(screen.getByRole('button', { name: 'Localizar e cancelar' }));
    await user.click(await screen.findByRole('button', { name: 'Sim, cancelar agendamento' }));

    expect(await screen.findByText(/já havia sido cancelado/)).toBeInTheDocument();
  });
});
