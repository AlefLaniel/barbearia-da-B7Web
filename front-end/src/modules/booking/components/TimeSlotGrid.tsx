import { Loader2 } from 'lucide-react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import type { AvailabilitySlot, DayAvailability } from '../booking.types';

interface TimeSlotGridProps {
  availability: DayAvailability | undefined;
  isLoading: boolean;
  errorMessage: string | null;
  selectedStartAt: string | null;
  onSelect: (slot: AvailabilitySlot) => void;
}

export function TimeSlotGrid({
  availability,
  isLoading,
  errorMessage,
  selectedStartAt,
  onSelect,
}: TimeSlotGridProps) {
  if (isLoading) {
    return (
      <p role="status" className="inline-flex items-center gap-2 text-sm text-stone-700">
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
        Carregando horários disponíveis...
      </p>
    );
  }
  if (errorMessage) {
    return <FeedbackBanner variant="error" title="Erro ao consultar horários" message={errorMessage} />;
  }
  if (!availability) {
    return null;
  }
  if (!availability.isOpen) {
    return (
      <FeedbackBanner
        variant="warning"
        title="Barbearia fechada"
        message="Não abrimos nesta data. Escolha outro dia."
      />
    );
  }
  if (availability.slots.length === 0) {
    return (
      <FeedbackBanner
        variant="info"
        title="Sem horários livres"
        message="Todos os horários deste dia estão ocupados. Tente outra data."
      />
    );
  }

  return (
    <div role="radiogroup" aria-label="Horários disponíveis" className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
      {availability.slots.map((slot) => (
        <label
          key={slot.startAt}
          className="cursor-pointer rounded-lg border border-stone-300 py-2.5 text-center text-sm font-semibold text-stone-800 transition-colors hover:border-amber-500 has-checked:border-stone-950 has-checked:bg-stone-950 has-checked:text-amber-300 has-focus-visible:ring-2 has-focus-visible:ring-amber-500"
        >
          <input
            type="radio"
            name="time-slot"
            value={slot.startAt}
            checked={selectedStartAt === slot.startAt}
            onChange={() => onSelect(slot)}
            className="sr-only"
          />
          {slot.time}
        </label>
      ))}
    </div>
  );
}
