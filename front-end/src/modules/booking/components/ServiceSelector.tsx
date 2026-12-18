import { Clock } from 'lucide-react';
import { formatCurrencyFromCents } from '../../../shared/formatters/currency-formatter';
import type { BookableService } from '../booking.types';

interface ServiceSelectorProps {
  services: BookableService[];
  selectedServiceId: string | null;
  onSelect: (serviceId: string) => void;
}

export function ServiceSelector({ services, selectedServiceId, onSelect }: ServiceSelectorProps) {
  return (
    <div role="radiogroup" aria-label="Serviços disponíveis" className="grid gap-3 sm:grid-cols-2">
      {services.map((service) => (
        <label
          key={service.id}
          className="flex cursor-pointer flex-col gap-2 rounded-xl border border-stone-200 p-4 transition-colors hover:border-amber-400 has-checked:border-amber-500 has-checked:bg-amber-50 has-checked:ring-2 has-checked:ring-amber-500/40 has-focus-visible:ring-2 has-focus-visible:ring-amber-500"
        >
          <input
            type="radio"
            name="service"
            value={service.id}
            checked={selectedServiceId === service.id}
            onChange={() => onSelect(service.id)}
            className="sr-only"
          />
          <span className="flex items-start justify-between gap-3">
            <span className="font-semibold text-stone-950">{service.name}</span>
            <span className="shrink-0 font-bold text-amber-800">
              {formatCurrencyFromCents(service.priceInCents)}
            </span>
          </span>
          {service.description ? (
            <span className="text-sm text-stone-600">{service.description}</span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700">
            <Clock aria-hidden="true" className="h-3.5 w-3.5" />
            {`${service.durationMinutes} minutos`}
          </span>
        </label>
      ))}
    </div>
  );
}
