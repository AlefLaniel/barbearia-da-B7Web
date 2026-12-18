import { CalendarClock } from 'lucide-react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';

export function ScheduleListPage() {
  return (
    <section aria-labelledby="schedule-list-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <CalendarClock
            aria-hidden="true"
            className="h-3.5 w-3.5 text-amber-700"
          />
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

      <FeedbackBanner
        variant="info"
        title="Módulo previsto para a Etapa F5"
        message="A listagem de agendamentos futuros com filtros combináveis e cancelamento administrativo será implementada na Etapa F5."
      />
    </section>
  );
}
