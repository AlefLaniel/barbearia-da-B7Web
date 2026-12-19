import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { formatCurrencyFromCents } from '../../../shared/formatters/currency-formatter';
import { useBarbershopTime } from '../../../app/BarbershopTime';
import type { Appointment } from '../../booking/booking.types';

interface CancelledAppointmentSummaryProps {
  appointment: Appointment;
  onReset: () => void;
}

export function CancelledAppointmentSummary({ appointment, onReset }: CancelledAppointmentSummaryProps) {
  const { formatDateTime } = useBarbershopTime();
  return (
    <div className="space-y-4">
      <FeedbackBanner
        variant="success"
        title="Agendamento cancelado com sucesso"
        message="O horário foi liberado na agenda da barbearia."
      />
      <dl className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-stone-500">Cliente</dt>
          <dd className="font-medium text-stone-950">{appointment.customerName}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Serviço</dt>
          <dd className="font-medium text-stone-950">
            {appointment.service.name} ({formatCurrencyFromCents(appointment.service.priceInCents)})
          </dd>
        </div>
        <div>
          <dt className="text-stone-500">Data e horário</dt>
          <dd className="font-medium text-stone-950">{formatDateTime(appointment.startAt)}</dd>
        </div>
        <div>
          <dt className="text-stone-500">ID do agendamento</dt>
          <dd data-testid="cancelled-appointment-id" className="break-all font-mono text-stone-950">
            {appointment.id}
          </dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onReset}
        className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-800 transition-colors hover:bg-stone-100"
      >
        Cancelar outro agendamento
      </button>
    </div>
  );
}
