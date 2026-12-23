import { CalendarPlus, CalendarRange, History, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useBarbershopTime } from '../../../app/BarbershopTime';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { formatCurrencyFromCents } from '../../../shared/formatters/currency-formatter';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import type { Appointment, AppointmentStatus } from '../../booking/booking.types';
import { getCancelErrorMessage } from '../hooks/useCancelAppointment';
import {
  useCancelMyAppointment,
  useMyAppointments,
} from '../hooks/useMyAppointments';

const STATUS_BADGE_CONFIG: Record<
  AppointmentStatus,
  { label: string; className: string }
> = {
  SCHEDULED: {
    label: 'Confirmado',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  CANCELLED: {
    label: 'Cancelado',
    className: 'border-stone-300 bg-stone-100 text-stone-700',
  },
};

function isCancellableFutureAppointment(appointment: Appointment): boolean {
  return (
    appointment.status === 'SCHEDULED' &&
    new Date(appointment.startAt).getTime() >= Date.now()
  );
}

interface MyAppointmentCardProps {
  appointment: Appointment;
  canCancel: boolean;
  isCancelling: boolean;
  onRequestCancel: (appointment: Appointment) => void;
}

function MyAppointmentCard({
  appointment,
  canCancel,
  isCancelling,
  onRequestCancel,
}: MyAppointmentCardProps) {
  const { formatDate, formatTime } = useBarbershopTime();
  const statusConfig = STATUS_BADGE_CONFIG[appointment.status];
  const formattedDate = formatDate(appointment.startAt);
  const formattedStart = formatTime(appointment.startAt);
  const formattedEnd = formatTime(appointment.endAt);

  return (
    <article
      aria-label={`${appointment.service.name} em ${formattedDate} às ${formattedStart}`}
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-stone-950">
              {appointment.service.name}
            </h2>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusConfig.className}`}
            >
              {statusConfig.label}
            </span>
          </div>
          <p className="text-sm font-medium text-stone-600">
            {appointment.service.durationMinutes} min •{' '}
            {formatCurrencyFromCents(appointment.service.priceInCents)}
          </p>
        </div>

        <div className="rounded-xl bg-amber-50 px-3 py-2 text-right">
          <p className="text-sm font-bold text-amber-950">{formattedDate}</p>
          <p className="text-xs font-semibold text-amber-900">
            {formattedStart} – {formattedEnd}
          </p>
        </div>
      </div>

      <dl className="grid gap-3 border-t border-stone-100 pt-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-stone-500">Telefone</dt>
          <dd className="font-medium text-stone-900">
            {formatPhoneInput(appointment.customerPhone) ||
              appointment.customerPhone}
          </dd>
        </div>
        {appointment.customerEmail ? (
          <div>
            <dt className="text-xs font-medium text-stone-500">E-mail</dt>
            <dd className="break-all font-medium text-stone-900">
              {appointment.customerEmail}
            </dd>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <dt className="text-xs font-medium text-stone-500">
            ID do agendamento
          </dt>
          <dd className="break-all font-mono text-xs text-stone-800">
            {appointment.id}
          </dd>
        </div>
      </dl>

      {canCancel ? (
        <div className="border-t border-stone-100 pt-3">
          <button
            type="button"
            onClick={() => onRequestCancel(appointment)}
            disabled={isCancelling}
            className="inline-flex w-full items-center justify-center rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isCancelling ? 'Cancelando...' : 'Cancelar agendamento'}
            <span className="sr-only">
              {' '}
              de {appointment.service.name} em {formattedDate} às{' '}
              {formattedStart}
            </span>
          </button>
        </div>
      ) : null}
    </article>
  );
}

export function MyAppointmentsPage() {
  const { formatDate, formatTime } = useBarbershopTime();
  const [includeHistory, setIncludeHistory] = useState(false);
  const [pendingCancellation, setPendingCancellation] =
    useState<Appointment | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const appointmentsQuery = useMyAppointments(includeHistory);
  const cancelMutation = useCancelMyAppointment();
  const appointments = appointmentsQuery.data ?? [];

  function handleConfirmCancellation() {
    if (!pendingCancellation) {
      return;
    }

    cancelMutation.mutate(pendingCancellation.id, {
      onSuccess: () => {
        setFeedback({
          variant: 'success',
          message:
            'Agendamento cancelado com sucesso. O horário foi liberado na agenda.',
        });
      },
      onError: (error) => {
        setFeedback({
          variant: 'error',
          message: getCancelErrorMessage(error),
        });
      },
      onSettled: () => {
        setPendingCancellation(null);
      },
    });
  }

  return (
    <section aria-labelledby="my-appointments-heading" className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            <CalendarRange aria-hidden="true" className="h-3.5 w-3.5" />
            Área do Cliente
          </span>
          <h1
            id="my-appointments-heading"
            className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
          >
            Meus Agendamentos
          </h1>
          <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
            Acompanhe seus horários confirmados, consulte o histórico de
            atendimentos e cancele agendamentos futuros quando precisar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={includeHistory}
            onClick={() => {
              setPendingCancellation(null);
              setIncludeHistory((previous) => !previous);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 aria-pressed:border-stone-950 aria-pressed:bg-stone-950 aria-pressed:text-stone-50"
          >
            <History aria-hidden="true" className="h-4 w-4" />
            <span>
              {includeHistory ? 'Ocultar histórico' : 'Exibir histórico'}
            </span>
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-400"
          >
            <CalendarPlus aria-hidden="true" className="h-4 w-4" />
            <span>Novo agendamento</span>
          </Link>
        </div>
      </header>

      {feedback ? (
        <FeedbackBanner
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {pendingCancellation ? (
        <section
          role="alertdialog"
          aria-labelledby="my-appointments-cancel-heading"
          aria-describedby="my-appointments-cancel-description"
          className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-5"
        >
          <h2
            id="my-appointments-cancel-heading"
            className="text-lg font-semibold text-amber-950"
          >
            Confirmar cancelamento?
          </h2>
          <p
            id="my-appointments-cancel-description"
            className="text-sm text-amber-900"
          >
            Deseja cancelar <strong>{pendingCancellation.service.name}</strong>{' '}
            em{' '}
            <strong>
              {formatDate(pendingCancellation.startAt)} às{' '}
              {formatTime(pendingCancellation.startAt)}
            </strong>
            ? Esta ação não pode ser desfeita.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleConfirmCancellation}
              disabled={cancelMutation.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              {cancelMutation.isPending ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : null}
              {cancelMutation.isPending
                ? 'Cancelando...'
                : 'Sim, cancelar agendamento'}
            </button>
            <button
              type="button"
              onClick={() => setPendingCancellation(null)}
              disabled={cancelMutation.isPending}
              className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed"
            >
              Voltar
            </button>
          </div>
        </section>
      ) : null}

      {appointmentsQuery.isPending ? (
        <p role="status" className="text-sm text-stone-600">
          Carregando seus agendamentos...
        </p>
      ) : appointmentsQuery.isError ? (
        <FeedbackBanner
          variant="error"
          title="Não foi possível carregar seus agendamentos"
          message={getCancelErrorMessage(appointmentsQuery.error)}
        />
      ) : appointments.length === 0 ? (
        <FeedbackBanner
          variant="info"
          title={
            includeHistory
              ? 'Nenhum agendamento encontrado'
              : 'Você não possui agendamentos futuros ativos'
          }
          message={
            includeHistory
              ? 'Ainda não há agendamentos ativos, passados ou cancelados vinculados à sua conta.'
              : 'Nenhum horário futuro confirmado foi encontrado. Você pode agendar um novo atendimento ou exibir o histórico.'
          }
          action={
            <Link
              to="/"
              className="inline-flex items-center rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-stone-50 transition-colors hover:bg-stone-800"
            >
              Agendar novo horário
            </Link>
          }
        />
      ) : (
        <ul aria-label="Meus agendamentos" className="space-y-4">
          {appointments.map((appointment) => (
            <li key={appointment.id}>
              <MyAppointmentCard
                appointment={appointment}
                canCancel={isCancellableFutureAppointment(appointment)}
                isCancelling={
                  cancelMutation.isPending &&
                  cancelMutation.variables === appointment.id
                }
                onRequestCancel={(selected) => {
                  setFeedback(null);
                  setPendingCancellation(selected);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
