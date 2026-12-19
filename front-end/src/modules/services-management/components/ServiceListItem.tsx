import { formatCurrencyFromCents } from '../../../shared/formatters/currency-formatter';
import type { ManagedService } from '../services-management.api';

interface ServiceListItemProps {
  service: ManagedService;
  isTogglingStatus: boolean;
  onEdit: (service: ManagedService) => void;
  onToggleStatus: (service: ManagedService) => void;
}

export function ServiceListItem({
  service,
  isTogglingStatus,
  onEdit,
  onToggleStatus,
}: ServiceListItemProps) {
  const containerClass = service.isActive
    ? 'border-stone-200 bg-white'
    : 'border-dashed border-stone-300 bg-stone-100 opacity-80';

  return (
    <li
      aria-label={service.name}
      className={`flex flex-col gap-3 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${containerClass}`}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-stone-950">{service.name}</h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              service.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-300 text-stone-800'
            }`}
          >
            {service.isActive ? 'Ativo' : 'Desativado'}
          </span>
        </div>
        <p className="text-sm text-stone-700">
          {service.durationMinutes} min · {formatCurrencyFromCents(service.priceInCents)}
        </p>
        {service.description ? (
          <p className="text-sm text-stone-600">{service.description}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => onEdit(service)}
          aria-label={`Editar ${service.name}`}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          Editar
        </button>
        <button
          type="button"
          disabled={isTogglingStatus}
          onClick={() => onToggleStatus(service)}
          aria-label={`${service.isActive ? 'Desativar' : 'Reativar'} ${service.name}`}
          className="rounded-lg bg-stone-950 px-3 py-2 text-sm font-semibold text-stone-50 hover:bg-stone-800 disabled:opacity-60"
        >
          {service.isActive ? 'Desativar' : 'Reativar'}
        </button>
      </div>
    </li>
  );
}
