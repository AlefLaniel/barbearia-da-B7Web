import { z } from 'zod';
import {
  DATE_YYYY_MM_DD_REGEX,
  isValidDateString,
  TIME_HH_MM_REGEX,
} from '../../shared/date/time-slot.js';

export const getAvailabilityQuerySchema = z.object({
  date: z
    .string({
      required_error: 'A data (date) é obrigatória.',
      invalid_type_error: 'A data (date) deve ser um texto no formato YYYY-MM-DD.',
    })
    .trim()
    .regex(DATE_YYYY_MM_DD_REGEX, 'A data (date) deve estar no formato YYYY-MM-DD.')
    .refine(isValidDateString, 'A data (date) informada não é uma data válida do calendário.')
    .describe('Data civil de consulta no fuso da barbearia (YYYY-MM-DD)'),
  serviceId: z
    .string({
      required_error: 'O identificador do serviço (serviceId) é obrigatório.',
      invalid_type_error: 'O identificador do serviço (serviceId) deve ser um UUID.',
    })
    .trim()
    .uuid('O identificador do serviço (serviceId) deve ser um UUID válido.')
    .describe('UUID do serviço ativo para cálculo de duração e horários livres'),
});

export const availabilitySlotResponseSchema = z.object({
  time: z
    .string()
    .regex(TIME_HH_MM_REGEX)
    .describe('Horário local de início do slot no fuso da barbearia (HH:mm)'),
  startAt: z
    .string()
    .datetime()
    .describe('Instante ISO-8601 UTC correspondente ao início do slot'),
  endAt: z
    .string()
    .datetime()
    .describe('Instante ISO-8601 UTC correspondente ao término calculado para o serviço'),
});

export const availabilityResponseSchema = z.object({
  date: z
    .string()
    .regex(DATE_YYYY_MM_DD_REGEX)
    .describe('Data civil consultada (YYYY-MM-DD)'),
  serviceId: z.string().uuid().describe('UUID do serviço consultado'),
  serviceDurationMinutes: z
    .number()
    .int()
    .positive()
    .describe('Duração em minutos do serviço utilizada para calcular os slots'),
  isOpen: z
    .boolean()
    .describe('Indica se a barbearia funciona no dia da semana correspondente'),
  slots: z
    .array(availabilitySlotResponseSchema)
    .describe('Lista ordenada de horários livres que comportam integralmente o serviço'),
});
