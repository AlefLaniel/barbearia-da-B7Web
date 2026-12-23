import { CheckCircle2, Copy } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCurrencyFromCents } from '../../../shared/formatters/currency-formatter';
import { useBarbershopTime } from '../../../app/BarbershopTime';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import type { Appointment } from '../booking.types';

interface BookingConfirmationProps {
  appointment: Appointment;
  isReceptionMode?: boolean;
  onNewBooking: () => void;
}

type CopyStatus = 'idle' | 'copied' | 'failed';

const COPY_STATUS_MESSAGES: Record<CopyStatus, string> = {
  idle: '',
  copied: 'ID copiado para a área de transferência.',
  failed: 'Não foi possível copiar automaticamente. Selecione o ID e copie manualmente.',
};

export function BookingConfirmation({
  appointment,
  isReceptionMode = false,
  onNewBooking,
}: BookingConfirmationProps) {
  const { formatLongDate, formatTime } = useBarbershopTime();
  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(appointment.id);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  }

  const summaryItems: Array<[string, string]> = [
    ['Serviço', appointment.service.name],
    ['Data', formatLongDate(appointment.startAt)],
    ['Horário', `${formatTime(appointment.startAt)} às ${formatTime(appointment.endAt)}`],
    ['Valor', formatCurrencyFromCents(appointment.service.priceInCents)],
    ['Cliente', appointment.customerName],
    ['Telefone', formatPhoneInput(appointment.customerPhone)],
    ['E-mail', appointment.customerEmail ?? 'Não informado'],
  ];

  return (
    <section aria-labelledby="confirmation-heading" className="space-y-6 rounded-2xl border border-emerald-300 bg-white p-5 shadow-sm sm:p-8">
      <header className="flex items-start gap-3">
        <CheckCircle2 aria-hidden="true" className="h-8 w-8 shrink-0 text-emerald-700" />
        <div>
          <h2 id="confirmation-heading" tabIndex={-1} className="text-xl font-bold text-stone-950 sm:text-2xl">
            Agendamento confirmado!
          </h2>
          <p className="text-sm text-stone-600">Guarde o ID abaixo para cancelar, se precisar.</p>
        </div>
      </header>

      <div className="rounded-xl bg-stone-950 p-4 text-stone-50">
        <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">ID do agendamento</p>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <code className="font-mono text-sm break-all" data-testid="appointment-id">{appointment.id}</code>
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400"
          >
            <Copy aria-hidden="true" className="h-4 w-4" />
            Copiar ID
          </button>
        </div>
        <p role="status" className="mt-2 text-xs text-emerald-300">{COPY_STATUS_MESSAGES[copyStatus]}</p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        {summaryItems.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-stone-200 p-3">
            <dt className="text-xs font-medium text-stone-600">{label}</dt>
            <dd className="font-semibold text-stone-950">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onNewBooking}
          className="rounded-xl bg-stone-950 px-5 py-3 font-semibold text-stone-50 hover:bg-stone-800"
        >
          Fazer novo agendamento
        </button>
        {isReceptionMode ? (
          <Link
            to="/admin/agenda"
            className="rounded-xl border border-stone-300 px-5 py-3 text-center font-semibold text-stone-800 hover:bg-stone-100"
          >
            Voltar para Agenda
          </Link>
        ) : (
          <>
            <Link
              to="/meus-agendamentos"
              className="rounded-xl bg-amber-500 px-5 py-3 text-center font-semibold text-stone-950 hover:bg-amber-400"
            >
              Ver Meus Agendamentos
            </Link>
            <Link
              to="/cancelar"
              className="rounded-xl border border-stone-300 px-5 py-3 text-center font-semibold text-stone-800 hover:bg-stone-100"
            >
              Precisa cancelar? Acesse aqui
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
