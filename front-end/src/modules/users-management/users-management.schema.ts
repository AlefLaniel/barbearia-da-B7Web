import { z } from 'zod';
import {
  extractPhoneDigits,
  formatPhoneInput,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/formatters/phone-formatter';
import {
  MAX_USER_EMAIL_LENGTH,
  MAX_USER_NAME_LENGTH,
  MAX_USER_PASSWORD_LENGTH,
  MAX_USER_PHONE_INPUT_LENGTH,
  MIN_USER_NAME_LENGTH,
  MIN_USER_PASSWORD_LENGTH,
} from '../auth/auth.schema';
import { USER_ROLES } from '../auth/auth.types';
import {
  MANAGEABLE_TEAM_ROLES,
  type CreateUserInput,
  type ManagedUser,
  type UpdateUserInput,
} from './users-management.api';

const nameFieldSchema = z
  .string()
  .trim()
  .min(
    MIN_USER_NAME_LENGTH,
    `Informe o nome (mínimo de ${MIN_USER_NAME_LENGTH} caracteres).`,
  )
  .max(
    MAX_USER_NAME_LENGTH,
    `O nome deve ter no máximo ${MAX_USER_NAME_LENGTH} caracteres.`,
  );

const emailFieldSchema = z
  .string()
  .trim()
  .min(1, 'Informe o e-mail.')
  .max(
    MAX_USER_EMAIL_LENGTH,
    `O e-mail deve ter no máximo ${MAX_USER_EMAIL_LENGTH} caracteres.`,
  )
  .email('Informe um e-mail válido.');

const phoneFieldSchema = z
  .string()
  .trim()
  .min(1, 'Informe o telefone com DDD.')
  .max(
    MAX_USER_PHONE_INPUT_LENGTH,
    `O telefone não pode exceder ${MAX_USER_PHONE_INPUT_LENGTH} caracteres.`,
  )
  .refine((value) => {
    const digitsCount = extractPhoneDigits(value).length;
    return digitsCount >= MIN_PHONE_DIGITS && digitsCount <= MAX_PHONE_DIGITS;
  }, 'Informe um telefone válido com DDD (ex.: (11) 99999-8888).');

export const createUserFormSchema = z.object({
  name: nameFieldSchema,
  email: emailFieldSchema,
  phone: phoneFieldSchema,
  role: z.enum(MANAGEABLE_TEAM_ROLES, {
    errorMap: () => ({
      message: 'Selecione um perfil válido (Funcionário ou Administrador).',
    }),
  }),
  password: z
    .string()
    .min(
      MIN_USER_PASSWORD_LENGTH,
      `A senha deve ter pelo menos ${MIN_USER_PASSWORD_LENGTH} caracteres.`,
    )
    .max(
      MAX_USER_PASSWORD_LENGTH,
      `A senha deve ter no máximo ${MAX_USER_PASSWORD_LENGTH} caracteres.`,
    ),
});

export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;

export const EMPTY_CREATE_USER_FORM: CreateUserFormValues = {
  name: '',
  email: '',
  phone: '',
  role: 'EMPLOYEE',
  password: '',
};

export const editUserFormSchema = z.object({
  name: nameFieldSchema,
  email: emailFieldSchema,
  phone: phoneFieldSchema,
  role: z.enum(USER_ROLES, {
    errorMap: () => ({
      message: 'Selecione um perfil de acesso válido.',
    }),
  }),
  password: z
    .string()
    .max(
      MAX_USER_PASSWORD_LENGTH,
      `A senha deve ter no máximo ${MAX_USER_PASSWORD_LENGTH} caracteres.`,
    )
    .refine(
      (value) => value.length === 0 || value.length >= MIN_USER_PASSWORD_LENGTH,
      `A nova senha deve ter pelo menos ${MIN_USER_PASSWORD_LENGTH} caracteres.`,
    ),
});

export type EditUserFormValues = z.infer<typeof editUserFormSchema>;

export function toEditUserFormValues(user: ManagedUser): EditUserFormValues {
  return {
    name: user.name,
    email: user.email,
    phone: formatPhoneInput(user.phone) || user.phone,
    role: user.role,
    password: '',
  };
}

export function toCreateUserInput(
  values: CreateUserFormValues,
): CreateUserInput {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone.trim(),
    role: values.role,
    password: values.password,
  };
}

/**
 * Converte os valores validados de edição no payload de `PATCH /api/users/:id`.
 * Quando `password` está vazio, omite a propriedade do payload.
 * Quando `isSelf` é verdadeiro, omite `role` para evitar alteração do próprio perfil.
 */
export function toUpdateUserInput(
  values: EditUserFormValues,
  options: { isSelf?: boolean } = {},
): UpdateUserInput {
  const payload: UpdateUserInput = {
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone.trim(),
    ...(options.isSelf ? {} : { role: values.role }),
  };

  if (values.password.length > 0) {
    payload.password = values.password;
  }

  return payload;
}
