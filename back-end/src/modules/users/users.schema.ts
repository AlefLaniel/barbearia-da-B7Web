import { z } from 'zod';
import {
  isValidPhoneInput,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/contact/phone-normalizer.js';
import { USER_ROLES } from '../../shared/security/jwt-token.js';
import {
  MAX_USER_EMAIL_LENGTH,
  MAX_USER_NAME_LENGTH,
  MAX_USER_PASSWORD_LENGTH,
  MAX_USER_PHONE_INPUT_LENGTH,
  MIN_USER_NAME_LENGTH,
  MIN_USER_PASSWORD_LENGTH,
  userResponseSchema,
} from '../auth/auth.schema.js';
import { MANAGEABLE_TEAM_ROLES } from './users.types.js';

export { userResponseSchema };

export const MAX_USER_SEARCH_LENGTH = 120;

const userNameFieldSchema = z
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

const userEmailFieldSchema = z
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

const userPhoneFieldSchema = z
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

const userPasswordFieldSchema = z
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

const searchTermSchema = z
  .string({
    invalid_type_error: 'O termo de busca (search) deve ser um texto.',
  })
  .trim()
  .max(
    MAX_USER_SEARCH_LENGTH,
    `O termo de busca deve ter no máximo ${MAX_USER_SEARCH_LENGTH} caracteres.`,
  )
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const listUsersQuerySchema = z.object({
  role: z
    .enum(USER_ROLES, {
      invalid_type_error:
        'O filtro de perfil (role) deve ser CUSTOMER, EMPLOYEE ou ADMIN.',
    })
    .optional()
    .describe('Filtro opcional por perfil de acesso (CUSTOMER, EMPLOYEE ou ADMIN)'),
  includeInactive: z
    .enum(['true', 'false'], {
      invalid_type_error: 'O parâmetro includeInactive deve ser "true" ou "false".',
    })
    .optional()
    .default('false')
    .transform((value) => value === 'true')
    .describe(
      'Quando "true", inclui também os usuários desativados na listagem (padrão: "false")',
    ),
  search: searchTermSchema.describe(
    'Busca parcial case-insensitive em nome ou e-mail, ou por dígitos do telefone',
  ),
});

export const listUsersFilterSchema = z.object({
  role: z
    .enum(USER_ROLES, {
      invalid_type_error:
        'O filtro de perfil (role) deve ser CUSTOMER, EMPLOYEE ou ADMIN.',
    })
    .optional(),
  includeInactive: z
    .boolean({
      invalid_type_error: 'O parâmetro includeInactive deve ser booleano.',
    })
    .optional()
    .default(false),
  search: searchTermSchema,
});

export const userIdParamsSchema = z.object({
  id: z
    .string({
      required_error: 'O ID do usuário é obrigatório.',
      invalid_type_error: 'O ID do usuário deve ser um UUID.',
    })
    .trim()
    .uuid('O ID do usuário deve ser um UUID válido.')
    .describe('UUID identificador do usuário'),
});

export const createUserBodySchema = z.object(
  {
    name: userNameFieldSchema.describe('Nome completo do membro da equipe (2 a 120 caracteres)'),
    email: userEmailFieldSchema.describe(
      'E-mail do usuário (normalizado para minúsculas)',
    ),
    phone: userPhoneFieldSchema.describe(
      'Telefone do usuário com DDD (aceita máscara; persistido apenas com dígitos)',
    ),
    password: userPasswordFieldSchema.describe(
      'Senha inicial de acesso com no mínimo 6 caracteres',
    ),
    role: z
      .enum(MANAGEABLE_TEAM_ROLES, {
        invalid_type_error: 'O perfil (role) deve ser EMPLOYEE ou ADMIN.',
      })
      .optional()
      .default('EMPLOYEE')
      .describe('Perfil do usuário criado pelo administrador (EMPLOYEE ou ADMIN; padrão: EMPLOYEE)'),
  },
  {
    required_error: 'O corpo da requisição (body) é obrigatório.',
    invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
  },
);

export const updateUserBodySchema = z
  .object(
    {
      name: userNameFieldSchema
        .optional()
        .describe('Novo nome completo do usuário (2 a 120 caracteres)'),
      email: userEmailFieldSchema
        .optional()
        .describe('Novo e-mail do usuário (normalizado para minúsculas)'),
      phone: userPhoneFieldSchema
        .optional()
        .describe('Novo telefone do usuário com DDD'),
      role: z
        .enum(USER_ROLES, {
          invalid_type_error:
            'O perfil (role) deve ser CUSTOMER, EMPLOYEE ou ADMIN.',
        })
        .optional()
        .describe('Novo perfil de acesso do usuário (CUSTOMER, EMPLOYEE ou ADMIN)'),
      password: userPasswordFieldSchema
        .optional()
        .describe('Nova senha opcional para redefinição (mínimo de 6 caracteres)'),
    },
    {
      required_error: 'O corpo da requisição (body) é obrigatório.',
      invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
    },
  )
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    {
      message: 'Informe ao menos um campo para atualização do usuário.',
    },
  );

export const userListResponseSchema = z
  .array(userResponseSchema)
  .describe('Lista de usuários ordenada alfabeticamente pelo nome (sem passwordHash)');
