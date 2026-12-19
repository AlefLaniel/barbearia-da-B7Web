import { z } from 'zod';
import {
  extractPhoneDigits,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/formatters/phone-formatter';

/** Formatos alinhados a `back-end/src/modules/appointments/appointments.schema.ts`. */
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const cancelByLookupSchema = z.object({
  customerPhone: z
    .string()
    .trim()
    .min(1, 'Informe o telefone usado no agendamento.')
    .refine((value) => {
      const digitsCount = extractPhoneDigits(value).length;
      return digitsCount >= MIN_PHONE_DIGITS && digitsCount <= MAX_PHONE_DIGITS;
    }, 'Informe um telefone válido com DDD (ex.: (11) 99999-8888).'),
  date: z
    .string()
    .trim()
    .min(1, 'Informe a data do agendamento.')
    .regex(DATE_YYYY_MM_DD_REGEX, 'Informe uma data válida.'),
  time: z
    .string()
    .trim()
    .min(1, 'Informe o horário do agendamento.')
    .regex(TIME_HH_MM_REGEX, 'Informe um horário válido (HH:mm).'),
});

export type CancelByLookupFormValues = z.infer<typeof cancelByLookupSchema>;

export const EMPTY_CANCEL_BY_LOOKUP: CancelByLookupFormValues = {
  customerPhone: '',
  date: '',
  time: '',
};

export const cancelByIdSchema = z.object({
  appointmentId: z
    .string()
    .trim()
    .min(1, 'Informe o ID do agendamento.')
    .uuid('Informe um ID válido (formato UUID, ex.: 9b2f...-...).'),
});

export type CancelByIdFormValues = z.infer<typeof cancelByIdSchema>;

export const EMPTY_CANCEL_BY_ID: CancelByIdFormValues = { appointmentId: '' };
