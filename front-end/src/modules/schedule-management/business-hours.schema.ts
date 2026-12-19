import { z } from 'zod';
import type { BusinessHoursDay, UpdateBusinessHoursInput } from './business-hours.api';

/** Regras alinhadas a `back-end/src/modules/business-hours/business-hours.schema.ts`. */
export const MAX_SLOT_INTERVAL_MINUTES = 1440;
const HH_MM_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTES_PER_HOUR = 60;

export const WEEKDAY_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

function parseTimeToMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

const businessHoursDayFormSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(WEEKDAY_LABELS.length - 1),
    isOpen: z.boolean(),
    openTime: z.string(),
    closeTime: z.string(),
    slotIntervalMinutes: z
      .number({ invalid_type_error: 'Informe o intervalo em minutos.' })
      .int('O intervalo deve ser um número inteiro.')
      .positive('O intervalo deve ser positivo.')
      .max(MAX_SLOT_INTERVAL_MINUTES, `O intervalo não pode exceder ${MAX_SLOT_INTERVAL_MINUTES} minutos.`),
  })
  .superRefine((day, ctx) => {
    if (!day.isOpen) {
      return;
    }

    const isOpenTimeValid = HH_MM_TIME_REGEX.test(day.openTime);
    const isCloseTimeValid = HH_MM_TIME_REGEX.test(day.closeTime);

    if (!isOpenTimeValid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['openTime'], message: 'Informe a abertura (HH:mm).' });
    }
    if (!isCloseTimeValid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['closeTime'], message: 'Informe o fechamento (HH:mm).' });
    }
    if (isOpenTimeValid && isCloseTimeValid && parseTimeToMinutes(day.openTime) >= parseTimeToMinutes(day.closeTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closeTime'],
        message: 'O fechamento deve ser posterior à abertura.',
      });
    }
  });

export const businessHoursFormSchema = z.object({
  days: z.array(businessHoursDayFormSchema).length(WEEKDAY_LABELS.length),
});

export type BusinessHoursFormValues = z.infer<typeof businessHoursFormSchema>;

/** Ordena por dia da semana (0..6) garantindo a correspondência com `WEEKDAY_LABELS`. */
export function toBusinessHoursFormValues(days: BusinessHoursDay[]): BusinessHoursFormValues {
  return {
    days: [...days]
      .sort((first, second) => first.dayOfWeek - second.dayOfWeek)
      .map(({ dayOfWeek, isOpen, openTime, closeTime, slotIntervalMinutes }) => ({
        dayOfWeek,
        isOpen,
        openTime,
        closeTime,
        slotIntervalMinutes,
      })),
  };
}

export function toUpdateBusinessHoursInput(values: BusinessHoursFormValues): UpdateBusinessHoursInput {
  return { days: values.days.map((day) => ({ ...day })) };
}
