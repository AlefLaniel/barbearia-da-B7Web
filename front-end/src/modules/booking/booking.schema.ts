import { z } from 'zod';
import {
  extractPhoneDigits,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/formatters/phone-formatter';

/** Limites alinhados a `back-end/src/modules/appointments/appointments.schema.ts`. */
export const MIN_CUSTOMER_NAME_LENGTH = 2;
export const MAX_CUSTOMER_NAME_LENGTH = 120;
export const MAX_CUSTOMER_EMAIL_LENGTH = 160;

const emailSchema = z.string().email();

export const customerDetailsSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(MIN_CUSTOMER_NAME_LENGTH, 'Informe seu nome (mínimo de 2 caracteres).')
    .max(MAX_CUSTOMER_NAME_LENGTH, `O nome deve ter no máximo ${MAX_CUSTOMER_NAME_LENGTH} caracteres.`),
  customerPhone: z
    .string()
    .trim()
    .min(1, 'Informe seu telefone com DDD.')
    .refine((value) => {
      const digitsCount = extractPhoneDigits(value).length;
      return digitsCount >= MIN_PHONE_DIGITS && digitsCount <= MAX_PHONE_DIGITS;
    }, 'Informe um telefone válido com DDD (ex.: (11) 99999-8888).'),
  customerEmail: z
    .string()
    .trim()
    .max(MAX_CUSTOMER_EMAIL_LENGTH, `O e-mail deve ter no máximo ${MAX_CUSTOMER_EMAIL_LENGTH} caracteres.`)
    .refine(
      (value) => value.length === 0 || emailSchema.safeParse(value).success,
      'Informe um e-mail válido ou deixe o campo em branco.',
    ),
});

export type CustomerDetailsFormValues = z.infer<typeof customerDetailsSchema>;

export const EMPTY_CUSTOMER_DETAILS: CustomerDetailsFormValues = {
  customerName: '',
  customerPhone: '',
  customerEmail: '',
};
