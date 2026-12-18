import { z } from 'zod';

export const MIN_DAY_OF_WEEK = 0;
export const MAX_DAY_OF_WEEK = 6;
export const DAYS_IN_WEEK = 7;
export const DEFAULT_CLOSED_OPEN_TIME = '09:00';
export const DEFAULT_CLOSED_CLOSE_TIME = '19:00';
export const DEFAULT_SLOT_INTERVAL_MINUTES = 30;
export const MAX_SLOT_INTERVAL_MINUTES = 1440;
export const HH_MM_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTimeToMinutes(time: string): number {
  const [hoursText, minutesText] = time.split(':');
  const hours = Number(hoursText);
  const minutes = Number(minutesText);

  return hours * 60 + minutes;
}

export function isValidHhMmTime(value: string): boolean {
  return HH_MM_TIME_REGEX.test(value);
}

export const businessHoursDayInputSchema = z
  .object({
    dayOfWeek: z
      .number({
        required_error: 'O dia da semana (dayOfWeek) é obrigatório.',
        invalid_type_error: 'O dia da semana deve ser um número inteiro de 0 a 6.',
      })
      .int('O dia da semana deve ser um número inteiro.')
      .min(MIN_DAY_OF_WEEK, 'O dia da semana deve estar entre 0 (Domingo) e 6 (Sábado).')
      .max(MAX_DAY_OF_WEEK, 'O dia da semana deve estar entre 0 (Domingo) e 6 (Sábado).'),
    isOpen: z.boolean({
      required_error: 'O indicador de expediente aberto (isOpen) é obrigatório.',
      invalid_type_error: 'O campo isOpen deve ser booleano.',
    }),
    openTime: z
      .string({ invalid_type_error: 'O horário de abertura deve ser um texto HH:mm.' })
      .trim()
      .optional(),
    closeTime: z
      .string({ invalid_type_error: 'O horário de fechamento deve ser um texto HH:mm.' })
      .trim()
      .optional(),
    slotIntervalMinutes: z
      .number({
        invalid_type_error: 'O intervalo de grade (slotIntervalMinutes) deve ser um número.',
      })
      .int('O intervalo de grade deve ser um número inteiro em minutos.')
      .positive('O intervalo de grade (slotIntervalMinutes) deve ser positivo.')
      .max(
        MAX_SLOT_INTERVAL_MINUTES,
        `O intervalo de grade não pode exceder ${MAX_SLOT_INTERVAL_MINUTES} minutos.`,
      )
      .optional()
      .default(DEFAULT_SLOT_INTERVAL_MINUTES),
  })
  .superRefine((day, ctx) => {
    if (day.isOpen) {
      const hasValidOpenTime =
        typeof day.openTime === 'string' && isValidHhMmTime(day.openTime);
      const hasValidCloseTime =
        typeof day.closeTime === 'string' && isValidHhMmTime(day.closeTime);

      if (!hasValidOpenTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['openTime'],
          message:
            'Quando o dia está aberto, openTime é obrigatório e deve estar no formato HH:mm.',
        });
      }

      if (!hasValidCloseTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['closeTime'],
          message:
            'Quando o dia está aberto, closeTime é obrigatório e deve estar no formato HH:mm.',
        });
      }

      if (hasValidOpenTime && hasValidCloseTime) {
        const openMinutes = parseTimeToMinutes(day.openTime as string);
        const closeMinutes = parseTimeToMinutes(day.closeTime as string);

        if (openMinutes >= closeMinutes) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['closeTime'],
            message:
              'O horário de abertura (openTime) deve ser anterior ao horário de fechamento (closeTime).',
          });
        }
      }

      return;
    }

    if (day.openTime !== undefined && !isValidHhMmTime(day.openTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['openTime'],
        message: 'O horário de abertura deve estar no formato HH:mm.',
      });
    }

    if (day.closeTime !== undefined && !isValidHhMmTime(day.closeTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closeTime'],
        message: 'O horário de fechamento deve estar no formato HH:mm.',
      });
    }
  });

export const updateBusinessHoursBodySchema = z
  .object(
    {
      days: z
        .array(businessHoursDayInputSchema, {
          required_error: 'A lista de horários da semana (days) é obrigatória.',
        })
        .length(
          DAYS_IN_WEEK,
          `É obrigatório informar a configuração completa dos ${DAYS_IN_WEEK} dias da semana (0 a 6).`,
        )
        .describe('Configuração dos 7 dias da semana (0 = Domingo a 6 = Sábado)'),
    },
    {
      required_error: 'O corpo da requisição (body) é obrigatório.',
      invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
    },
  )
  .superRefine((payload, ctx) => {
    const seenDays = new Set<number>();

    for (const day of payload.days) {
      if (seenDays.has(day.dayOfWeek)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['days'],
          message: `O dia da semana ${day.dayOfWeek} foi informado em duplicidade.`,
        });
        return;
      }
      seenDays.add(day.dayOfWeek);
    }
  });

export const businessHoursResponseSchema = z.object({
  id: z.string().uuid().describe('UUID do registro de expediente diário'),
  dayOfWeek: z
    .number()
    .int()
    .min(MIN_DAY_OF_WEEK)
    .max(MAX_DAY_OF_WEEK)
    .describe('Dia da semana (0 = Domingo a 6 = Sábado)'),
  isOpen: z.boolean().describe('Indica se a barbearia abre neste dia da semana'),
  openTime: z.string().describe('Horário local de abertura (HH:mm)'),
  closeTime: z.string().describe('Horário local de fechamento (HH:mm)'),
  slotIntervalMinutes: z
    .number()
    .int()
    .positive()
    .describe('Intervalo em minutos da grade de horários candidatos'),
  updatedAt: z
    .string()
    .datetime()
    .describe('Data/hora da última atualização em ISO-8601 UTC'),
});

export const businessHoursListResponseSchema = z.array(businessHoursResponseSchema);
