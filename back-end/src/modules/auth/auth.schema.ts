import { z } from 'zod';
import {
  isValidPhoneInput,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/contact/phone-normalizer.js';
import { USER_ROLES } from '../../shared/security/jwt-token.js';

export const MIN_USER_NAME_LENGTH = 2;
export const MAX_USER_NAME_LENGTH = 120;
export const MAX_USER_EMAIL_LENGTH = 160;
export const MAX_USER_PHONE_INPUT_LENGTH = 30;
export const MIN_USER_PASSWORD_LENGTH = 6;
export const MAX_USER_PASSWORD_LENGTH = 128;

const userNameSchema = z
  .string({
    required_error: 'O nome (name) é obrigatório.',
    invalid_type_error: 'O nome (name) deve ser um texto.',
  })
  .trim()
  .min(
    MIN_USER_NAME_LENGTH,
    `O nome deve ter pelo menos ${MIN_USER_NAME_LENGTH} caracteres.`,
  )
  .max(
    MAX_USER_NAME_LENGTH,
    `O nome deve ter no máximo ${MAX_USER_NAME_LENGTH} caracteres.`,
  );

const userEmailSchema = z
  .string({
    required_error: 'O e-mail (email) é obrigatório.',
    invalid_type_error: 'O e-mail (email) deve ser um texto.',
  })
  .trim()
  .toLowerCase()
  .min(1, 'O e-mail (email) é obrigatório.')
  .max(
    MAX_USER_EMAIL_LENGTH,
    `O e-mail deve ter no máximo ${MAX_USER_EMAIL_LENGTH} caracteres.`,
  )
  .email('O e-mail informado é inválido.');

const userPhoneInputSchema = z
  .string({
    required_error: 'O telefone (phone) é obrigatório.',
    invalid_type_error: 'O telefone (phone) deve ser um texto.',
  })
  .trim()
  .min(1, 'O telefone (phone) é obrigatório.')
  .max(
    MAX_USER_PHONE_INPUT_LENGTH,
    `O telefone não pode exceder ${MAX_USER_PHONE_INPUT_LENGTH} caracteres.`,
  )
  .refine(
    isValidPhoneInput,
    `O telefone deve conter entre ${MIN_PHONE_DIGITS} e ${MAX_PHONE_DIGITS} dígitos numéricos.`,
  );

const registerPasswordSchema = z
  .string({
    required_error: 'A senha (password) é obrigatória.',
    invalid_type_error: 'A senha (password) deve ser um texto.',
  })
  .min(
    MIN_USER_PASSWORD_LENGTH,
    `A senha deve ter pelo menos ${MIN_USER_PASSWORD_LENGTH} caracteres.`,
  )
  .max(
    MAX_USER_PASSWORD_LENGTH,
    `A senha deve ter no máximo ${MAX_USER_PASSWORD_LENGTH} caracteres.`,
  );

const loginPasswordSchema = z
  .string({
    required_error: 'A senha (password) é obrigatória.',
    invalid_type_error: 'A senha (password) deve ser um texto.',
  })
  .min(1, 'A senha (password) é obrigatória.')
  .max(
    MAX_USER_PASSWORD_LENGTH,
    `A senha deve ter no máximo ${MAX_USER_PASSWORD_LENGTH} caracteres.`,
  );

export const registerBodySchema = z.object(
  {
    name: userNameSchema.describe('Nome completo do cliente (2 a 120 caracteres)'),
    email: userEmailSchema.describe(
      'E-mail do cliente (normalizado para minúsculas)',
    ),
    phone: userPhoneInputSchema.describe(
      'Telefone do cliente com DDD (aceita máscara; persistido apenas com dígitos)',
    ),
    password: registerPasswordSchema.describe(
      'Senha de acesso com no mínimo 6 caracteres',
    ),
  },
  {
    required_error: 'O corpo da requisição (body) é obrigatório.',
    invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
  },
);

export const loginBodySchema = z.object(
  {
    email: userEmailSchema.describe('E-mail cadastrado do usuário'),
    password: loginPasswordSchema.describe('Senha da conta'),
  },
  {
    required_error: 'O corpo da requisição (body) é obrigatório.',
    invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
  },
);

export const userResponseSchema = z
  .object({
    id: z.string().uuid().describe('UUID identificador do usuário'),
    name: z.string().describe('Nome completo do usuário'),
    email: z.string().email().describe('E-mail normalizado em minúsculas'),
    phone: z
      .string()
      .describe('Telefone normalizado contendo apenas dígitos numéricos'),
    role: z
      .enum(USER_ROLES)
      .describe('Perfil de acesso do usuário (CUSTOMER, EMPLOYEE ou ADMIN)'),
    isActive: z.boolean().describe('Indica se a conta do usuário está ativa'),
    createdAt: z
      .string()
      .datetime()
      .describe('Data/hora de criação em ISO-8601 UTC'),
    updatedAt: z
      .string()
      .datetime()
      .describe('Data/hora da última atualização em ISO-8601 UTC'),
  })
  .describe('Dados públicos do usuário (sem exposição de hash de senha)');

export const authSessionResponseSchema = z
  .object({
    token: z.string().min(1).describe('Token JWT HS256 assinado para autenticação Bearer'),
    user: userResponseSchema,
  })
  .describe('Sessão autenticada contendo token JWT e dados públicos do usuário');
