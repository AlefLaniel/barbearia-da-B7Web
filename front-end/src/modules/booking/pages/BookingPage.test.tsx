import { QueryClient } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { ApiClientError } from '../../../infra/http/api-client';
import type { AuthUser } from '../../auth/auth.types';
import type { Appointment, BookableService, DayAvailability } from '../booking.types';
import { BookingPage } from './BookingPage';

const mockedBookingApi = vi.hoisted(() => ({
  listActiveServices: vi.fn(),
  getAvailability: vi.fn(),
  createAppointment: vi.fn(),
}));

vi.mock('../booking.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../booking.api')>()),
  bookingApi: mockedBookingApi,
}));

const SERVICES: BookableService[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Corte Clássico',
    durationMinutes: 30,
    priceInCents: 4500,
    description: 'Tesoura e máquina',
    isActive: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Barba',
    durationMinutes: 45,
    priceInCents: 3000,
    description: null,
    isActive: true,
  },
];

const TODAY = '2030-01-07';

const OPEN_DAY: DayAvailability = {
  date: TODAY,
  serviceId: SERVICES[0]!.id,
  serviceDurationMinutes: 30,
  isOpen: true,
  slots: [
    { time: '09:00', startAt: '2030-01-07T12:00:00.000Z', endAt: '2030-01-07T12:30:00.000Z' },
    { time: '09:30', startAt: '2030-01-07T12:30:00.000Z', endAt: '2030-01-07T13:00:00.000Z' },
  ],
};

const CREATED_APPOINTMENT: Appointment = {
  id: '99999999-9999-4999-8999-999999999999',
  serviceId: SERVICES[0]!.id,
  customerName: 'João Silva',
  customerPhone: '11999998888',
  customerEmail: null,
  startAt: OPEN_DAY.slots[0]!.startAt,
  endAt: OPEN_DAY.slots[0]!.endAt,
  status: 'SCHEDULED',
  createdAt: '2030-01-01T10:00:00.000Z',
  cancelledAt: null,
  service: { id: SERVICES[0]!.id, name: 'Corte Clássico', durationMinutes: 30, priceInCents: 4500 },
};

function renderBookingPage(initialAuthUser?: AuthUser | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <AppProviders queryClient={queryClient} initialAuthUser={initialAuthUser}>
      <MemoryRouter>
        <BookingPage />
      </MemoryRouter>
    </AppProviders>,
  );
}

async function selectServiceAndFirstSlot(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: /Corte Clássico/ }));
  await user.click(await screen.findByRole('radio', { name: '09:00' }));
}

async function fillValidCustomerDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Nome completo/), 'João Silva');
  await user.type(screen.getByLabelText(/Telefone/), '11999998888');
}

describe('BookingPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-07T11:00:00Z'));
    mockedBookingApi.listActiveServices.mockResolvedValue(SERVICES);
    mockedBookingApi.getAvailability.mockResolvedValue(OPEN_DAY);
  });

  it('lista serviços ativos com preço em BRL, duração e descrição opcional', async () => {
    renderBookingPage();

    const servicesGroup = await screen.findByRole('radiogroup', { name: 'Serviços disponíveis' });
    expect(within(servicesGroup).getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByText('R$ 45,00')).toBeInTheDocument();
    expect(screen.getByText('30 minutos')).toBeInTheDocument();
    expect(screen.getByText('Tesoura e máquina')).toBeInTheDocument();
  });

  it('consulta a disponibilidade ao selecionar o serviço e exibe os horários livres', async () => {
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(await screen.findByRole('radio', { name: /Corte Clássico/ }));

    const slotsGroup = await screen.findByRole('radiogroup', { name: 'Horários disponíveis' });
    expect(within(slotsGroup).getAllByRole('radio')).toHaveLength(2);
    expect(mockedBookingApi.getAvailability).toHaveBeenCalledWith(TODAY, SERVICES[0]!.id);
    expect(screen.getByLabelText('Data do atendimento')).toHaveAttribute('min', TODAY);
  });

  it('informa quando a barbearia está fechada no dia', async () => {
    mockedBookingApi.getAvailability.mockResolvedValue({ ...OPEN_DAY, isOpen: false, slots: [] });
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(await screen.findByRole('radio', { name: /Barba/ }));

    expect(await screen.findByText('Barbearia fechada')).toBeInTheDocument();
  });

  it('informa quando não há horários livres no dia', async () => {
    mockedBookingApi.getAvailability.mockResolvedValue({ ...OPEN_DAY, slots: [] });
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(await screen.findByRole('radio', { name: /Barba/ }));

    expect(await screen.findByText('Sem horários livres')).toBeInTheDocument();
  });

  it('exibe erros de validação e não envia quando os dados são inválidos', async () => {
    const user = userEvent.setup();
    renderBookingPage();
    await selectServiceAndFirstSlot(user);

    await user.type(screen.getByLabelText(/E-mail/), 'invalido');
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));

    expect(await screen.findByText(/Informe seu nome/)).toBeInTheDocument();
    expect(screen.getByText(/Informe seu telefone/)).toBeInTheDocument();
    expect(screen.getByText(/Informe um e-mail válido/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nome completo/)).toHaveAttribute('aria-invalid', 'true');
    expect(mockedBookingApi.createAppointment).not.toHaveBeenCalled();
  });

  it('cria o agendamento e exibe a confirmação com o ID copiável', async () => {
    mockedBookingApi.createAppointment.mockResolvedValue(CREATED_APPOINTMENT);
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderBookingPage();
    await selectServiceAndFirstSlot(user);
    await fillValidCustomerDetails(user);

    expect(screen.getByLabelText(/Telefone/)).toHaveValue('(11) 99999-8888');
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));

    expect(await screen.findByRole('heading', { name: 'Agendamento confirmado!' })).toBeInTheDocument();
    expect(mockedBookingApi.createAppointment).toHaveBeenCalledWith({
      serviceId: SERVICES[0]!.id,
      startAt: OPEN_DAY.slots[0]!.startAt,
      customerName: 'João Silva',
      customerPhone: '(11) 99999-8888',
      customerEmail: null,
    });
    expect(screen.getByText('09:00 às 09:30')).toBeInTheDocument();
    expect(screen.getByTestId('appointment-id')).toHaveTextContent(CREATED_APPOINTMENT.id);
    expect(screen.getByRole('link', { name: /cancelar/i })).toHaveAttribute('href', '/cancelar');

    await user.click(screen.getByRole('button', { name: 'Copiar ID' }));
    expect(writeText).toHaveBeenCalledWith(CREATED_APPOINTMENT.id);
    expect(await screen.findByText(/ID copiado/)).toBeInTheDocument();
  });

  it('trata conflito 409 com feedback claro e recarrega a disponibilidade', async () => {
    mockedBookingApi.createAppointment.mockRejectedValue(
      new ApiClientError({
        code: 'APPOINTMENT_CONFLICT',
        message: 'O horário selecionado não está mais disponível.',
        statusCode: 409,
      }),
    );
    const user = userEvent.setup();
    renderBookingPage();
    await selectServiceAndFirstSlot(user);
    await fillValidCustomerDetails(user);
    const availabilityCallsBeforeSubmit = mockedBookingApi.getAvailability.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));

    expect(await screen.findByText('Horário acabou de ser ocupado')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '09:00' })).not.toBeChecked();
    expect(mockedBookingApi.getAvailability.mock.calls.length).toBeGreaterThan(availabilityCallsBeforeSubmit);
  });

  it('exibe mensagem amigável quando a API está offline', async () => {
    mockedBookingApi.listActiveServices.mockRejectedValue(
      new ApiClientError({ code: 'NETWORK_ERROR', message: 'API offline.', statusCode: null, isNetworkError: true }),
    );
    renderBookingPage();

    expect(await screen.findByText('Erro ao carregar serviços')).toBeInTheDocument();
    expect(screen.getByText('API offline.')).toBeInTheDocument();
  });

  it('pré-preenche dados da conta autenticada para CUSTOMER e exibe link para /meus-agendamentos na confirmação', async () => {
    const customerUser: AuthUser = {
      id: 'customer-1',
      name: 'Cliente B7Web',
      email: 'cliente@barbeariab7.local',
      phone: '11999990003',
      role: 'CUSTOMER',
      isActive: true,
      createdAt: '2030-01-01T10:00:00.000Z',
      updatedAt: '2030-01-01T10:00:00.000Z',
    };
    mockedBookingApi.createAppointment.mockResolvedValue({
      ...CREATED_APPOINTMENT,
      customerId: customerUser.id,
      customerName: customerUser.name,
      customerPhone: customerUser.phone,
      customerEmail: customerUser.email,
    });
    const user = userEvent.setup();

    renderBookingPage(customerUser);

    expect(screen.queryByText('Modo Recepção ativo')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue('Cliente B7Web');
    expect(screen.getByLabelText(/Telefone/)).toHaveValue('(11) 99999-0003');
    expect(screen.getByLabelText(/E-mail/)).toHaveValue('cliente@barbeariab7.local');

    await selectServiceAndFirstSlot(user);
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));

    expect(await screen.findByRole('heading', { name: 'Agendamento confirmado!' })).toBeInTheDocument();
    expect(mockedBookingApi.createAppointment).toHaveBeenCalledWith({
      serviceId: SERVICES[0]!.id,
      startAt: OPEN_DAY.slots[0]!.startAt,
      customerName: 'Cliente B7Web',
      customerPhone: '(11) 99999-0003',
      customerEmail: 'cliente@barbeariab7.local',
    });
    expect(
      screen.getByRole('link', { name: 'Ver Meus Agendamentos' }),
    ).toHaveAttribute('href', '/meus-agendamentos');
  });

  it.each(['EMPLOYEE', 'ADMIN'] as const)(
    'exibe banner de Modo Recepção, mantém formulário em branco e oferece retorno para /admin/agenda para %s',
    async (staffRole) => {
      const staffUser: AuthUser = {
        id: `staff-${staffRole.toLowerCase()}`,
        name: 'Operador Recepção',
        email: 'equipe@barbeariab7.local',
        phone: '11999990002',
        role: staffRole,
        isActive: true,
        createdAt: '2030-01-01T10:00:00.000Z',
        updatedAt: '2030-01-01T10:00:00.000Z',
      };
      mockedBookingApi.createAppointment.mockResolvedValue({
        ...CREATED_APPOINTMENT,
        customerId: null,
      });
      const user = userEvent.setup();

      renderBookingPage(staffUser);

      expect(screen.getByText('Modo Recepção ativo')).toBeInTheDocument();
      expect(screen.getByLabelText(/Nome completo/)).toHaveValue('');
      expect(screen.getByLabelText(/Telefone/)).toHaveValue('');
      expect(screen.getByLabelText(/E-mail/)).toHaveValue('');

      await selectServiceAndFirstSlot(user);
      await fillValidCustomerDetails(user);
      await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));

      expect(await screen.findByRole('heading', { name: 'Agendamento confirmado!' })).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Voltar para Agenda' }),
      ).toHaveAttribute('href', '/admin/agenda');
      expect(
        screen.queryByRole('link', { name: 'Ver Meus Agendamentos' }),
      ).not.toBeInTheDocument();
    },
  );
});
