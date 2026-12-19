import { CalendarClock, CalendarDays, Loader2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { useBarbershopTime } from '../../../app/BarbershopTime';
import type { Appointment } from '../../booking/booking.types';
import { useCancelScheduledAppointment, useFutureAppointments } from '../hooks/useAppointments';

const CUSTOMER_FILTER_DEBOUNCE_MS = 300;

interface ScheduleFiltersProps {
  date: string;
  customer: string;
  hasFilters: boolean;
  onDateChange: (date: string) => void;
  onCustomerChange: (customer: string) => void;
  onClear: () => void;
}

function ScheduleFilters({
  date,
  customer,
  hasFilters,
  onDateChange,
  onCustomerChange,
  onClear,
}: ScheduleFiltersProps) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(12rem,0.7fr)_minmax(16rem,1.3fr)_auto] sm:items-end">
        <div className="space-y-1.5">
          <label htmlFor="schedule-date-filter" className="text-sm font-semibold text-stone-800">
            Data
          </label>
          <div className="relative">
            <CalendarDays aria-hidden="true" className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-500" />
            <input
              id="schedule-date-filter"
              type="date"
              value={date}
              onChange={(event) => onDateChange(event.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-10 text-sm text-stone-900 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="schedule-customer-filter" className="text-sm font-semibold text-stone-800">
            Cliente
          </label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-500" />
            <input
              id="schedule-customer-filter"
              type="search"
              value={customer}
              onChange={(event) => onCustomerChange(event.target.value)}
              placeholder="Nome, telefone ou e-mail"
              className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-10 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasFilters}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Limpar filtros
        </button>
      </div>
    </div>
  );
}

interface AppointmentEntryProps {
  appointment: Appointment;
  isCancelling: boolean;
  onRequestCancellation: (appointment: Appointment) => void;
}

function AppointmentEntry({
  appointment,
  isCancelling,
  onRequestCancellation,
}: AppointmentEntryProps) {
  const { formatDate, formatTime } = useBarbershopTime();
  return (
    <article
      aria-label={`Agendamento de ${appointment.customerName}`}
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-950">{appointment.customerName}</h3>
          <p className="text-sm text-stone-600">{appointment.service.name}</p>
        </div>
        <p className="shrink-0 rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm font-semibold text-amber-950">
          {formatDate(appointment.startAt)}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div>
          <dt className="text-stone-500">Horário</dt>
          <dd className="font-medium text-stone-900">
            {formatTime(appointment.startAt)} – {formatTime(appointment.endAt)}
          </dd>
        </div>
        <div>
          <dt className="text-stone-500">Duração</dt>
          <dd className="font-medium text-stone-900">{appointment.service.durationMinutes} min</dd>
        </div>
        <div>
          <dt className="text-stone-500">Telefone</dt>
          <dd className="break-all font-medium text-stone-900">{appointment.customerPhone}</dd>
        </div>
        {appointment.customerEmail ? (
          <div>
            <dt className="text-stone-500">E-mail</dt>
            <dd className="break-all font-medium text-stone-900">{appointment.customerEmail}</dd>
          </div>
        ) : null}
        <div className="col-span-2">
          <dt className="text-stone-500">ID do agendamento</dt>
          <dd className="break-all font-mono text-xs text-stone-800">{appointment.id}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={() => onRequestCancellation(appointment)}
        disabled={isCancelling}
        className="w-full rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isCancelling ? 'Cancelando...' : `Cancelar agendamento de ${appointment.customerName}`}
      </button>
    </article>
  );
}

interface AppointmentListProps {
  appointments: Appointment[];
  cancelPending: boolean;
  pendingAppointmentId: string | undefined;
  onRequestCancellation: (appointment: Appointment) => void;
}

function AppointmentList({
  appointments,
  cancelPending,
  pendingAppointmentId,
  onRequestCancellation,
}: AppointmentListProps) {
  const { formatDate, formatTime } = useBarbershopTime();
  return (
    <>
      <ul aria-label="Agendamentos futuros" className="space-y-3 md:hidden">
        {appointments.map((appointment) => (
          <li key={appointment.id}>
            <AppointmentEntry
              appointment={appointment}
              isCancelling={cancelPending && pendingAppointmentId === appointment.id}
              onRequestCancellation={onRequestCancellation}
            />
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-xs md:block">
        <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
          <caption className="sr-only">Agendamentos futuros ordenados por data e horário</caption>
          <thead className="bg-stone-100 text-xs font-semibold tracking-wide text-stone-600 uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">Data</th>
              <th scope="col" className="px-4 py-3">Horário</th>
              <th scope="col" className="px-4 py-3">Serviço</th>
              <th scope="col" className="px-4 py-3">Cliente</th>
              <th scope="col" className="px-4 py-3">Telefone</th>
              <th scope="col" className="px-4 py-3">E-mail</th>
              <th scope="col" className="px-4 py-3">ID</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {appointments.map((appointment) => (
              <tr key={appointment.id} className="align-top text-stone-800">
                <td className="whitespace-nowrap px-4 py-3 font-medium">{formatDate(appointment.startAt)}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  {formatTime(appointment.startAt)} – {formatTime(appointment.endAt)}
                </td>
                <td className="px-4 py-3">
                  <span className="font-medium">{appointment.service.name}</span>
                  <span className="mt-1 block text-xs text-stone-500">{appointment.service.durationMinutes} min</span>
                </td>
                <td className="px-4 py-3 font-medium">{appointment.customerName}</td>
                <td className="whitespace-nowrap px-4 py-3">{appointment.customerPhone}</td>
                <td className="px-4 py-3">{appointment.customerEmail ?? '—'}</td>
                <td className="max-w-40 break-all px-4 py-3 font-mono text-xs">{appointment.id}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onRequestCancellation(appointment)}
                    disabled={cancelPending}
                    className="whitespace-nowrap rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-800 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {cancelPending && pendingAppointmentId === appointment.id ? 'Cancelando...' : 'Cancelar'}
                    <span className="sr-only"> agendamento de {appointment.customerName}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ScheduleListPage() {
  const { formatDate, formatTime } = useBarbershopTime();
  const [date, setDate] = useState('');
  const [customer, setCustomer] = useState('');
  const [debouncedCustomer, setDebouncedCustomer] = useState('');
  const [pendingAppointment, setPendingAppointment] = useState<Appointment | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => setDebouncedCustomer(customer.trim()),
      CUSTOMER_FILTER_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timeoutId);
  }, [customer]);

  const filters = {
    date: date || undefined,
    customer: debouncedCustomer || undefined,
  };
  const appointmentsQuery = useFutureAppointments(filters);
  const cancelMutation = useCancelScheduledAppointment();
  const appointments = appointmentsQuery.data ?? [];
  const hasFilters = Boolean(date || customer.trim());
  const isFiltered = Boolean(filters.date || filters.customer);

  function confirmCancellation() {
    if (!pendingAppointment) {
      return;
    }

    cancelMutation.mutate(pendingAppointment.id, {
      onSuccess: () => setFeedback({ variant: 'success', message: 'Agendamento cancelado com sucesso. O horário foi liberado na agenda.' }),
      onError: (error) => setFeedback({ variant: 'error', message: getUserFacingErrorMessage(error) }),
      onSettled: () => setPendingAppointment(null),
    });
  }

  function clearFilters() {
    setDate('');
    setCustomer('');
    setDebouncedCustomer('');
  }

  return (
    <section aria-labelledby="schedule-list-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
          Gestão da Barbearia
        </span>
        <h1
          id="schedule-list-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Agenda de Atendimentos
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Consulte os próximos agendamentos confirmados, filtre por data ou
          cliente e realize cancelamentos operacionais quando necessário.
        </p>
      </header>

      {feedback ? (
        <FeedbackBanner
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      <ScheduleFilters
        date={date}
        customer={customer}
        hasFilters={hasFilters}
        onDateChange={setDate}
        onCustomerChange={setCustomer}
        onClear={clearFilters}
      />

      {pendingAppointment ? (
        <section
          role="alertdialog"
          aria-labelledby="schedule-cancel-heading"
          aria-describedby="schedule-cancel-description"
          className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-5"
        >
          <h2 id="schedule-cancel-heading" className="text-lg font-semibold text-amber-950">
            Confirmar cancelamento?
          </h2>
          <p id="schedule-cancel-description" className="text-sm text-amber-900">
            Deseja cancelar o agendamento de <strong>{pendingAppointment.customerName}</strong> em{' '}
            <strong>{formatDate(pendingAppointment.startAt)} às {formatTime(pendingAppointment.startAt)}</strong>?
            Esta ação não pode ser desfeita.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={confirmCancellation}
              disabled={cancelMutation.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              {cancelMutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              {cancelMutation.isPending ? 'Cancelando...' : 'Sim, cancelar agendamento'}
            </button>
            <button
              type="button"
              onClick={() => setPendingAppointment(null)}
              disabled={cancelMutation.isPending}
              className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed"
            >
              Voltar
            </button>
          </div>
        </section>
      ) : null}

      {appointmentsQuery.isPending ? (
        <p role="status" className="text-sm text-stone-600">Carregando agendamentos futuros...</p>
      ) : appointmentsQuery.isError ? (
        <FeedbackBanner
          variant="error"
          title="Não foi possível carregar a agenda"
          message={getUserFacingErrorMessage(appointmentsQuery.error)}
        />
      ) : appointments.length === 0 ? (
        <FeedbackBanner
          variant="info"
          title={isFiltered ? 'Nenhum resultado para o filtro' : 'Sem agendamentos futuros'}
          message={
            isFiltered
              ? 'Nenhum agendamento futuro corresponde aos filtros informados. Ajuste ou limpe os filtros para tentar novamente.'
              : 'Ainda não há agendamentos futuros confirmados.'
          }
        />
      ) : (
        <AppointmentList
          appointments={appointments}
          cancelPending={cancelMutation.isPending}
          pendingAppointmentId={cancelMutation.variables}
          onRequestCancellation={(appointment) => {
            setFeedback(null);
            setPendingAppointment(appointment);
          }}
        />
      )}
    </section>
  );
}
