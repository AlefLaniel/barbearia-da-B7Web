import { CalendarX2 } from 'lucide-react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';

export function CancelAppointmentPage() {
  return (
    <section aria-labelledby="cancel-page-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <CalendarX2 aria-hidden="true" className="h-3.5 w-3.5" />
          Área do Cliente
        </span>
        <h1
          id="cancel-page-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Cancelar Agendamento
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Localize e cancele seu agendamento informando o código identificador
          (ID) ou seu telefone com data e horário marcados.
        </p>
      </header>

      <FeedbackBanner
        variant="info"
        title="Módulo previsto para a Etapa F3"
        message="Os fluxos de cancelamento por telefone + data/hora e por ID do agendamento serão implementados na Etapa F3."
      />
    </section>
  );
}
