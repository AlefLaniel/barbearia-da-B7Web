import { CalendarX2 } from 'lucide-react';
import { useState } from 'react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { CancelByIdForm } from '../components/CancelByIdForm';
import { CancelByLookupForm } from '../components/CancelByLookupForm';
import { CancelConfirmationPanel } from '../components/CancelConfirmationPanel';
import { CancelledAppointmentSummary } from '../components/CancelledAppointmentSummary';
import type { CancelAppointmentRequest } from '../customer-appointments.api';
import { getCancelErrorMessage, useCancelAppointment } from '../hooks/useCancelAppointment';

type CancelMode = CancelAppointmentRequest['mode'];

const CANCEL_MODE_OPTIONS: ReadonlyArray<{ mode: CancelMode; label: string }> = [
  { mode: 'lookup', label: 'Telefone + Data/Hora' },
  { mode: 'id', label: 'ID do Agendamento' },
];

interface CancelModeToggleProps {
  activeMode: CancelMode;
  isDisabled: boolean;
  onChange: (mode: CancelMode) => void;
}

function CancelModeToggle({ activeMode, isDisabled, onChange }: CancelModeToggleProps) {
  return (
    <div role="group" aria-label="Forma de localizar o agendamento" className="inline-flex rounded-xl bg-stone-200 p-1">
      {CANCEL_MODE_OPTIONS.map(({ mode, label }) => (
        <button
          key={mode}
          type="button"
          aria-pressed={activeMode === mode}
          disabled={isDisabled}
          onClick={() => onChange(mode)}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-stone-700 transition-colors aria-pressed:bg-white aria-pressed:text-stone-950 aria-pressed:shadow-xs disabled:cursor-not-allowed"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function CancelAppointmentPage() {
  const [mode, setMode] = useState<CancelMode>('lookup');
  const [pendingRequest, setPendingRequest] = useState<CancelAppointmentRequest | null>(null);
  const cancelMutation = useCancelAppointment();

  const changeMode = (nextMode: CancelMode) => {
    setMode(nextMode);
    setPendingRequest(null);
    cancelMutation.reset();
  };

  const requestConfirmation = (request: CancelAppointmentRequest) => {
    cancelMutation.reset();
    setPendingRequest(request);
  };

  const confirmCancellation = () => {
    if (!pendingRequest) {
      return;
    }
    cancelMutation.mutate(pendingRequest, { onSettled: () => setPendingRequest(null) });
  };

  const resetFlow = () => {
    setPendingRequest(null);
    cancelMutation.reset();
  };

  const isBusy = cancelMutation.isPending || pendingRequest !== null;

  return (
    <section aria-labelledby="cancel-page-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <CalendarX2 aria-hidden="true" className="h-3.5 w-3.5" />
          Área do Cliente
        </span>
        <h1 id="cancel-page-heading" className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
          Cancelar Agendamento
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Localize e cancele seu agendamento informando o código identificador
          (ID) ou seu telefone com data e horário marcados.
        </p>
      </header>

      {cancelMutation.isSuccess ? (
        <CancelledAppointmentSummary appointment={cancelMutation.data} onReset={resetFlow} />
      ) : (
        <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <CancelModeToggle activeMode={mode} isDisabled={isBusy} onChange={changeMode} />

          {cancelMutation.isError ? (
            <FeedbackBanner
              variant="error"
              title="Não foi possível cancelar"
              message={getCancelErrorMessage(cancelMutation.error)}
              onDismiss={() => cancelMutation.reset()}
            />
          ) : null}

          {mode === 'lookup' ? (
            <CancelByLookupForm isDisabled={isBusy} onSubmit={(values) => requestConfirmation({ mode, values })} />
          ) : (
            <CancelByIdForm isDisabled={isBusy} onSubmit={(values) => requestConfirmation({ mode: 'id', values })} />
          )}

          {pendingRequest ? (
            <CancelConfirmationPanel
              request={pendingRequest}
              isSubmitting={cancelMutation.isPending}
              onConfirm={confirmCancellation}
              onBack={() => setPendingRequest(null)}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
