import { z } from 'zod';
import {
  isValidPhoneInput,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from '../../shared/contact/phone-normalizer.js';
import {
  DATE_YYYY_MM_DD_REGEX,
  isValidDateString,
  isValidTimeString,
  TIME_HH_MM_REGEX,
} from '../../shared/date/time-slot.js';
import { APPOINTMENT_STATUS } from './appointments.types.js';

export const MIN_CUSTOMER_NAME_LENGTH = 2;
export const MAX_CUSTOMER_NAME_LENGTH = 120;
export const MAX_CUSTOMER_EMAIL_LENGTH = 160;
export const MAX_CUSTOMER_PHONE_INPUT_LENGTH = 30;
export const MAX_CUSTOMER_FILTER_LENGTH = 120;

const emailCheckSchema = z.string().email();

const isoDateTimeWithOffsetSchema = z
  .string({
    required_error: 'A data/hora de início (startAt) é obrigatória.',
    invalid_type_error: 'A data/hora de início (startAt) deve ser um texto ISO-8601.',
  })
  .trim()
  .datetime({
    offset: true,
    message:
      'A data/hora de início (startAt) deve estar no formato ISO-8601 válido com fuso/offset (ex.: 2026-12-21T14:00:00-03:00).',
  })
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    'A data/hora de início (startAt) informada é inválida.',
  );

const customerPhoneInputSchema = z
  .string({
    required_error: 'O telefone do cliente (customerPhone) é obrigatório.',
    invalid_type_error: 'O telefone do cliente (customerPhone) deve ser um texto.',
  })
  .trim()
  .min(1, 'O telefone do cliente (customerPhone) é obrigatório.')
  .max(
    MAX_CUSTOMER_PHONE_INPUT_LENGTH,
    `O telefone do cliente não pode exceder ${MAX_CUSTOMER_PHONE_INPUT_LENGTH} caracteres.`,
  )
  .refine(
    isValidPhoneInput,
    `O telefone do cliente deve conter entre ${MIN_PHONE_DIGITS} e ${MAX_PHONE_DIGITS} dígitos numéricos.`,
  );

const civilDateSchema = z
  .string({
    invalid_type_error: 'A data (date) deve ser um texto no formato YYYY-MM-DD.',
  })
  .trim()
  .regex(DATE_YYYY_MM_DD_REGEX, 'A data (date) deve estar no formato YYYY-MM-DD.')
  .refine(
    isValidDateString,
    'A data (date) informada não é uma data válida do calendário.',
  );

const localTimeSchema = z
  .string({
    invalid_type_error: 'O horário (time) deve ser um texto no formato HH:mm.',
  })
  .trim()
  .regex(TIME_HH_MM_REGEX, 'O horário (time) deve estar no formato HH:mm.')
  .refine(isValidTimeString, 'O horário (time) deve estar no formato HH:mm.');

export const createAppointmentBodySchema = z.object(
  {
    serviceId: z
      .string({
        required_error: 'O identificador do serviço (serviceId) é obrigatório.',
        invalid_type_error: 'O identificador do serviço (serviceId) deve ser um UUID.',
      })
      .trim()
      .uuid('O identificador do serviço (serviceId) deve ser um UUID válido.')
      .describe('UUID do serviço ativo a ser agendado'),
    startAt: isoDateTimeWithOffsetSchema.describe(
      'Data e hora de início do agendamento em ISO-8601 (UTC ou com offset, ex.: 2026-12-21T14:00:00-03:00)',
    ),
    customerName: z
      .string({
        required_error: 'O nome do cliente (customerName) é obrigatório.',
        invalid_type_error: 'O nome do cliente (customerName) deve ser um texto.',
      })
      .trim()
      .min(
        MIN_CUSTOMER_NAME_LENGTH,
        `O nome do cliente deve ter pelo menos ${MIN_CUSTOMER_NAME_LENGTH} caracteres.`,
      )
      .max(
        MAX_CUSTOMER_NAME_LENGTH,
        `O nome do cliente deve ter no máximo ${MAX_CUSTOMER_NAME_LENGTH} caracteres.`,
      )
      .describe('Nome completo do cliente'),
    customerPhone: customerPhoneInputSchema.describe(
      'Telefone do cliente com DDD (aceita máscara; será normalizado apenas para dígitos)',
    ),
    customerEmail: z
      .string({
        invalid_type_error: 'O e-mail do cliente (customerEmail) deve ser um texto.',
      })
      .trim()
      .max(
        MAX_CUSTOMER_EMAIL_LENGTH,
        `O e-mail do cliente deve ter no máximo ${MAX_CUSTOMER_EMAIL_LENGTH} caracteres.`,
      )
      .refine(
        (value) => value.length === 0 || emailCheckSchema.safeParse(value).success,
        'O e-mail do cliente informado é inválido.',
      )
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined || value === null || value.length === 0) {
          return null;
        }
        return value.toLowerCase();
      })
      .describe('E-mail opcional do cliente'),
  },
  {
    required_error: 'O corpo da requisição (body) é obrigatório.',
    invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
  },
);

export const listAppointmentsQuerySchema = z.object({
  date: civilDateSchema
    .optional()
    .describe('Filtro opcional por data civil no fuso da barbearia (YYYY-MM-DD)'),
  customer: z
    .string({
      invalid_type_error: 'O filtro de cliente (customer) deve ser um texto.',
    })
    .trim()
    .max(
      MAX_CUSTOMER_FILTER_LENGTH,
      `O filtro de cliente deve ter no máximo ${MAX_CUSTOMER_FILTER_LENGTH} caracteres.`,
    )
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .describe('Filtro opcional por nome, e-mail ou dígitos do telefone do cliente'),
});

export const listMyAppointmentsQuerySchema = z.object({
  includeHistory: z
    .enum(['true', 'false'], {
      invalid_type_error: 'O parâmetro includeHistory deve ser "true" ou "false".',
    })
    .optional()
    .default('false')
    .transform((value) => value === 'true')
    .describe(
      'Quando "true", inclui também agendamentos passados e cancelados ordenados por startAt DESC (padrão: "false")',
    ),
});

export const listMyAppointmentsFilterSchema = z.object({
  includeHistory: z
    .boolean({
      invalid_type_error: 'O parâmetro includeHistory deve ser booleano.',
    })
    .optional()
    .default(false),
});

export const appointmentIdParamsSchema = z.object({
  id: z
    .string({
      required_error: 'O ID do agendamento é obrigatório.',
      invalid_type_error: 'O ID do agendamento deve ser um UUID.',
    })
    .trim()
    .uuid('O ID do agendamento deve ser um UUID válido.')
    .describe('UUID do agendamento'),
});

export const cancelAppointmentByLookupBodySchema = z
  .object(
    {
      customerPhone: customerPhoneInputSchema.describe(
        'Telefone do cliente utilizado no agendamento (com ou sem máscara)',
      ),
      startAt: isoDateTimeWithOffsetSchema
        .optional()
        .describe(
          'Instante ISO-8601 do início do agendamento (alternativa ao par date + time)',
        ),
      date: civilDateSchema
        .optional()
        .describe(
          'Data civil do agendamento no fuso da barbearia (YYYY-MM-DD), usada em conjunto com time',
        ),
      time: localTimeSchema
        .optional()
        .describe(
          'Horário local do agendamento no fuso da barbearia (HH:mm), usado em conjunto com date',
        ),
    },
    {
      required_error: 'O corpo da requisição (body) é obrigatório.',
      invalid_type_error: 'O corpo da requisição deve ser um objeto JSON válido.',
    },
  )
  .superRefine((payload, ctx) => {
    const hasStartAt = payload.startAt !== undefined;
    const hasDate = payload.date !== undefined;
    const hasTime = payload.time !== undefined;

    if (hasStartAt && (hasDate || hasTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startAt'],
        message:
          'Informe apenas startAt ou o par date e time para localizar o agendamento, nunca ambos simultaneamente.',
      });
      return;
    }

    if (!hasStartAt && !hasDate && !hasTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startAt'],
        message:
          'É obrigatório informar startAt (ISO-8601) ou o par date (YYYY-MM-DD) e time (HH:mm).',
      });
      return;
    }

    if (!hasStartAt && hasDate !== hasTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: hasDate ? ['time'] : ['date'],
        message:
          'Para cancelar por data e horário locais, os campos date (YYYY-MM-DD) e time (HH:mm) devem ser informados juntos.',
      });
    }
  });

export const appointmentServiceSummarySchema = z
  .object({
    id: z.string().uuid().describe('UUID do serviço agendado'),
    name: z.string().describe('Nome do serviço agendado'),
    durationMinutes: z
      .number()
      .int()
      .positive()
      .describe('Duração do serviço em minutos'),
    priceInCents: z
      .number()
      .int()
      .nonnegative()
      .describe('Preço do serviço em centavos'),
  })
  .describe('Resumo do serviço vinculado ao agendamento');

export const appointmentResponseSchema = z.object({
  id: z
    .string()
    .uuid()
    .describe('UUID identificador do agendamento (utilizável para cancelamento por ID)'),
  serviceId: z.string().uuid().describe('UUID do serviço vinculado'),
  customerId: z
    .string()
    .uuid()
    .nullable()
    .describe(
      'UUID da conta do cliente vinculada ao agendamento, ou null quando criado em modo recepção/legado',
    ),
  customerName: z.string().describe('Nome do cliente'),
  customerPhone: z
    .string()
    .describe('Telefone do cliente normalizado apenas com dígitos numéricos'),
  customerEmail: z
    .string()
    .email()
    .nullable()
    .describe('E-mail do cliente em minúsculas, ou null quando não informado'),
  startAt: z
    .string()
    .datetime()
    .describe('Instante de início do agendamento em ISO-8601 UTC'),
  endAt: z
    .string()
    .datetime()
    .describe('Instante de término calculado automaticamente (startAt + durationMinutes)'),
  status: z
    .enum([APPOINTMENT_STATUS.SCHEDULED, APPOINTMENT_STATUS.CANCELLED])
    .describe('Status atual do agendamento (SCHEDULED ou CANCELLED)'),
  createdAt: z
    .string()
    .datetime()
    .describe('Data/hora de criação do registro em ISO-8601 UTC'),
  cancelledAt: z
    .string()
    .datetime()
    .nullable()
    .describe('Data/hora do cancelamento em ISO-8601 UTC, ou null enquanto ativo'),
  service: appointmentServiceSummarySchema,
});

export const appointmentListResponseSchema = z.array(appointmentResponseSchema);
