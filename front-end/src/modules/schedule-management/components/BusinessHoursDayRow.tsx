import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { FormField } from '../../customer-appointments/components/FormField';
import { WEEKDAY_LABELS, type BusinessHoursFormValues } from '../business-hours.schema';

interface BusinessHoursDayRowProps {
  index: number;
  dayOfWeek: number;
  isOpen: boolean;
  register: UseFormRegister<BusinessHoursFormValues>;
  errors?: FieldErrors<BusinessHoursFormValues['days'][number]>;
}

export function BusinessHoursDayRow({ index, dayOfWeek, isOpen, register, errors }: BusinessHoursDayRowProps) {
  const dayLabel = WEEKDAY_LABELS[dayOfWeek];
  const idPrefix = `business-hours-${dayOfWeek}`;

  return (
    <fieldset
      aria-label={dayLabel}
      className={`space-y-3 rounded-xl border p-4 shadow-xs ${
        isOpen ? 'border-stone-200 bg-white' : 'border-dashed border-stone-300 bg-stone-100'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <legend className="font-semibold text-stone-950">{dayLabel}</legend>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-800">
          <input
            type="checkbox"
            aria-label={`${dayLabel} aberto`}
            className="h-4 w-4 accent-stone-950"
            {...register(`days.${index}.isOpen`)}
          />
          {isOpen ? 'Aberto' : 'Fechado'}
        </label>
      </div>

      {isOpen ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField
            id={`${idPrefix}-open`}
            label={`Abertura (${dayLabel})`}
            type="time"
            error={errors?.openTime}
            {...register(`days.${index}.openTime`)}
          />
          <FormField
            id={`${idPrefix}-close`}
            label={`Fechamento (${dayLabel})`}
            type="time"
            error={errors?.closeTime}
            {...register(`days.${index}.closeTime`)}
          />
          <FormField
            id={`${idPrefix}-interval`}
            label={`Intervalo em minutos (${dayLabel})`}
            type="number"
            inputMode="numeric"
            error={errors?.slotIntervalMinutes}
            {...register(`days.${index}.slotIntervalMinutes`, { valueAsNumber: true })}
          />
        </div>
      ) : null}
    </fieldset>
  );
}
