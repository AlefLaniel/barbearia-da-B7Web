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
    .transform((value) => value === 'true'),
});

export const serviceIdParamsSchema = z.object({
  id: z
    .string({ required_error: 'O ID do serviço é obrigatório.' })
    .uuid('O ID do serviço deve ser um UUID válido.'),
});

export const createServiceBodySchema = z.object({
  name: serviceNameSchema,
  durationMinutes: serviceDurationMinutesSchema,
  priceInCents: servicePriceInCentsSchema,
  description: serviceDescriptionTextSchema
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined || value === null || value.length === 0) {
        return null;
      }
      return value;
    }),
});

export const updateServiceBodySchema = z
  .object({
    name: serviceNameSchema.optional(),
    durationMinutes: serviceDurationMinutesSchema.optional(),
    priceInCents: servicePriceInCentsSchema.optional(),
    description: serviceDescriptionTextSchema
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined) {
          return undefined;
        }
        return value === null || value.length === 0 ? null : value;
      }),
  })
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    {
      message: 'Informe ao menos um campo para atualização do serviço.',
    },
  );

export const serviceResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  durationMinutes: z.number().int(),
  priceInCents: z.number().int(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const serviceListResponseSchema = z.array(serviceResponseSchema);
