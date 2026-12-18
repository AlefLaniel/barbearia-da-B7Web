import { z } from 'zod';

export const MIN_SERVICE_NAME_LENGTH = 2;
export const MAX_SERVICE_NAME_LENGTH = 100;
export const MIN_SERVICE_DURATION_MINUTES = 5;
export const MAX_SERVICE_DURATION_MINUTES = 480;
export const MIN_SERVICE_PRICE_IN_CENTS = 0;
export const MAX_SERVICE_DESCRIPTION_LENGTH = 500;

const serviceNameSchema = z
  .string({
    required_error: 'O nome do serviço é obrigatório.',
    invalid_type_error: 'O nome do serviço deve ser um texto.',
  })
  .trim()
  .min(
    MIN_SERVICE_NAME_LENGTH,
    `O nome do serviço deve ter pelo menos ${MIN_SERVICE_NAME_LENGTH} caracteres.`,
  )
  .max(
    MAX_SERVICE_NAME_LENGTH,
    `O nome do serviço deve ter no máximo ${MAX_SERVICE_NAME_LENGTH} caracteres.`,
  );

const serviceDurationMinutesSchema = z
  .number({
    required_error: 'A duração em minutos é obrigatória.',
    invalid_type_error: 'A duração em minutos deve ser um número.',
  })
  .int('A duração do serviço deve ser um número inteiro em minutos.')
  .min(
    MIN_SERVICE_DURATION_MINUTES,
    `A duração do serviço deve ser de pelo menos ${MIN_SERVICE_DURATION_MINUTES} minutos.`,
  )
  .max(
    MAX_SERVICE_DURATION_MINUTES,
    `A duração do serviço deve ser de no máximo ${MAX_SERVICE_DURATION_MINUTES} minutos.`,
  );

const servicePriceInCentsSchema = z
  .number({
    required_error: 'O preço em centavos é obrigatório.',
    invalid_type_error: 'O preço em centavos deve ser um número.',
  })
  .int('O preço em centavos deve ser um número inteiro.')
  .min(MIN_SERVICE_PRICE_IN_CENTS, 'O preço do serviço não pode ser negativo.');

const serviceDescriptionTextSchema = z
  .string({
    invalid_type_error: 'A descrição do serviço deve ser um texto.',
  })
  .trim()
  .max(
    MAX_SERVICE_DESCRIPTION_LENGTH,
    `A descrição do serviço deve ter no máximo ${MAX_SERVICE_DESCRIPTION_LENGTH} caracteres.`,
  );

export const listServicesQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'], {
      invalid_type_error: 'O parâmetro includeInactive deve ser "true" ou "false".',
    })
    .optional()
    .default('false')
    .transform((value) => value === 'true')
    .describe(
      'Quando "true", inclui também os serviços desativados na listagem (padrão: "false")',
    ),
});

export const serviceIdParamsSchema = z.object({
  id: z
    .string({ required_error: 'O ID do serviço é obrigatório.' })
    .uuid('O ID do serviço deve ser um UUID válido.')
    .describe('UUID identificador do serviço'),
});

export const createServiceBodySchema = z.object(
  {
    name: serviceNameSchema.describe('Nome comercial do serviço (2 a 100 caracteres)'),
    durationMinutes: serviceDurationMinutesSchema.describe(
      'Duração estimada do serviço em minutos (5 a 480)',
    ),
    priceInCents: servicePriceInCentsSchema.describe(
      'Preço do serviço em centavos (ex.: 4500 para R$ 45,00)',
    ),
    description: serviceDescriptionTextSchema
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined || value === null || value.length === 0) {
          return null;
        }
        return value;
      })
      .describe('Descrição opcional do serviço (até 500 caracteres)'),
  },
  {
    required_error: 'O corpo da requisição (body) é obrigatório.',
    invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
  },
);

export const updateServiceBodySchema = z
  .object(
    {
      name: serviceNameSchema
        .optional()
        .describe('Novo nome comercial do serviço (2 a 100 caracteres)'),
      durationMinutes: serviceDurationMinutesSchema
        .optional()
        .describe('Nova duração estimada do serviço em minutos (5 a 480)'),
      priceInCents: servicePriceInCentsSchema
        .optional()
        .describe('Novo preço do serviço em centavos'),
      description: serviceDescriptionTextSchema
        .nullable()
        .optional()
        .transform((value) => {
          if (value === undefined) {
            return undefined;
          }
          return value === null || value.length === 0 ? null : value;
        })
        .describe('Nova descrição do serviço (ou null/vazio para remover)'),
    },
    {
      required_error: 'O corpo da requisição (body) é obrigatório.',
      invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
    },
  )
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    {
      message: 'Informe ao menos um campo para atualização do serviço.',
    },
  );

export const serviceResponseSchema = z.object({
  id: z.string().uuid().describe('UUID identificador do serviço'),
  name: z.string().describe('Nome comercial do serviço'),
  durationMinutes: z.number().int().describe('Duração do serviço em minutos'),
  priceInCents: z
    .number()
    .int()
    .describe('Preço do serviço em centavos (ex.: 4500 = R$ 45,00)'),
  description: z.string().nullable().describe('Descrição opcional do serviço'),
  isActive: z
    .boolean()
    .describe('Indica se o serviço está ativo para novos agendamentos'),
  createdAt: z.string().datetime().describe('Data/hora de criação em ISO-8601 UTC'),
  updatedAt: z
    .string()
    .datetime()
    .describe('Data/hora da última atualização em ISO-8601 UTC'),
});

export const serviceListResponseSchema = z.array(serviceResponseSchema);
