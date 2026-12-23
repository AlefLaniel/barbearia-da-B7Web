import { z } from 'zod';
import {
  extractPhoneDigits,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/formatters/phone-formatter';

export const MIN_USER_NAME_LENGTH = 2;
export const MAX_USER_NAME_LENGTH = 120;
export const MAX_USER_EMAIL_LENGTH = 160;
export const MAX_USER_PHONE_INPUT_LENGTH = 30;
export const MIN_USER_PASSWORD_LENGTH = 6;
export const MAX_USER_PASSWORD_LENGTH = 128;

const emailFieldSchema = z
  .string()
  .trim()
  .min(1, 'Informe seu e-mail.')
  .max(
    MAX_USER_EMAIL_LENGTH,
    `O e-mail deve ter no máximo ${MAX_USER_EMAIL_LENGTH} caracteres.`,
  )
  .email('Informe um e-mail válido.');

const passwordFieldSchema = z
  .string()
  .min(
    MIN_USER_PASSWORD_LENGTH,
    `A senha deve ter pelo menos ${MIN_USER_PASSWORD_LENGTH} caracteres.`,
  )
  .max(
    MAX_USER_PASSWORD_LENGTH,
    `A senha deve ter no máximo ${MAX_USER_PASSWORD_LENGTH} caracteres.`,
  );

export const loginFormSchema = z.object({
  email: emailFieldSchema,
  password: passwordFieldSchema,
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const EMPTY_LOGIN_FORM_VALUES: LoginFormValues = {
  email: '',
  password: '',
};

export const registerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      MIN_USER_NAME_LENGTH,
      `Informe seu nome (mínimo de ${MIN_USER_NAME_LENGTH} caracteres).`,
    )
    .max(
      MAX_USER_NAME_LENGTH,
      `O nome deve ter no máximo ${MAX_USER_NAME_LENGTH} caracteres.`,
    ),
  email: emailFieldSchema,
  phone: z
    .string()
    .trim()
    .min(1, 'Informe seu telefone com DDD.')
    .max(
      MAX_USER_PHONE_INPUT_LENGTH,
      `O telefone não pode exceder ${MAX_USER_PHONE_INPUT_LENGTH} caracteres.`,
    )
    .refine((value) => {
      const digitsCount = extractPhoneDigits(value).length;
      return digitsCount >= MIN_PHONE_DIGITS && digitsCount <= MAX_PHONE_DIGITS;
    }, 'Informe um telefone válido com DDD (ex.: (11) 99999-8888).'),
  password: passwordFieldSchema,
});

export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export const EMPTY_REGISTER_FORM_VALUES: RegisterFormValues = {
  name: '',
  email: '',
  phone: '',
  password: '',
};
