import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatDate, formatTime } from '../../../shared/formatters/datetime-formatter';
import type { CancelAppointmentRequest } from '../customer-appointments.api';

interface CancelConfirmationPanelProps {
  request: CancelAppointmentRequest;
  isSubmitting: boolean;
  onConfirm: () => void;
  onBack: () => void;
}

function describeRequest(request: CancelAppointmentRequest): string {
  if (request.mode === 'id') {
    return `ID ${request.values.appointmentId}`;
  }
  const { customerPhone, date, time } = request.values;
  return `telefone ${customerPhone}, em ${formatDate(date)} às ${formatTime(time)}`;
}

export function CancelConfirmationPanel({ request, isSubmitting, onConfirm, onBack }: CancelConfirmationPanelProps) {
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmButtonRef.current?.focus();
  }, []);

  return (
    <section
      role="alertdialog"
      aria-labelledby="cancel-confirm-heading"
      aria-describedby="cancel-confirm-description"
      className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-5"
    >
      <h2 id="cancel-confirm-heading" className="text-lg font-semibold text-amber-950">
        Confirmar cancelamento?
      </h2>
      <p id="cancel-confirm-description" className="text-sm text-amber-900">
        Você está prestes a cancelar o agendamento com <strong>{describeRequest(request)}</strong>.
        Esta ação não pode ser desfeita.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          ref={confirmButtonRef}
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
        >
          {isSubmitting ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
          {isSubmitting ? 'Cancelando...' : 'Sim, cancelar agendamento'}
        </button>
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed"
        >
          Voltar
        </button>
      </div>
    </section>
  );
}
