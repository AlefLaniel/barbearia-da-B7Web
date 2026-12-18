import { Clock } from 'lucide-react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';

export function BusinessHoursPage() {
  return (
    <section aria-labelledby="business-hours-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
          Gestão da Barbearia
        </span>
        <h1
          id="business-hours-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Horário de Expediente
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Configure os dias de atendimento, horários de abertura e fechamento e
          o intervalo padrão da grade de agendamentos.
        </p>
      </header>

      <FeedbackBanner
        variant="info"
        title="Módulo previsto para a Etapa F4"
        message="A configuração semanal de expediente dos sete dias da semana será implementada na Etapa F4."
      />
    </section>
  );
}
