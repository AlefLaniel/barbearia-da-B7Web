import { z } from 'zod';
import {
  formatCentsForInput,
  parseBrlInputToCents,
} from '../../shared/formatters/currency-formatter';
import type { ManagedService, ServiceInput } from './services-management.api';

/** Limites alinhados a `back-end/src/modules/services/services.schema.ts`. */
export const MIN_SERVICE_NAME_LENGTH = 2;
export const MAX_SERVICE_NAME_LENGTH = 100;
export const MIN_SERVICE_DURATION_MINUTES = 5;
export const MAX_SERVICE_DURATION_MINUTES = 480;
export const MAX_SERVICE_DESCRIPTION_LENGTH = 500;

export const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(MIN_SERVICE_NAME_LENGTH, `Informe o nome (mínimo de ${MIN_SERVICE_NAME_LENGTH} caracteres).`)
    .max(MAX_SERVICE_NAME_LENGTH, `O nome deve ter no máximo ${MAX_SERVICE_NAME_LENGTH} caracteres.`),
  durationMinutes: z
    .number({ invalid_type_error: 'Informe a duração em minutos.' })
    .int('A duração deve ser um número inteiro de minutos.')
    .min(MIN_SERVICE_DURATION_MINUTES, `A duração mínima é de ${MIN_SERVICE_DURATION_MINUTES} minutos.`)
    .max(MAX_SERVICE_DURATION_MINUTES, `A duração máxima é de ${MAX_SERVICE_DURATION_MINUTES} minutos.`),
  price: z
    .string()
    .trim()
    .refine((value) => parseBrlInputToCents(value) !== null, 'Informe um preço válido (ex.: 45,00).'),
  description: z
    .string()
    .trim()
    .max(MAX_SERVICE_DESCRIPTION_LENGTH, `A descrição deve ter no máximo ${MAX_SERVICE_DESCRIPTION_LENGTH} caracteres.`),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

export const EMPTY_SERVICE_FORM: ServiceFormValues = {
  name: '',
  durationMinutes: 30,
  price: '',
  description: '',
};

export function toServiceFormValues(service: ManagedService): ServiceFormValues {
  return {
    name: service.name,
    durationMinutes: service.durationMinutes,
    price: formatCentsForInput(service.priceInCents),
    description: service.description ?? '',
  };
}

/** Converte os valores validados do formulário no payload esperado pela API. */
export function toServiceInput(values: ServiceFormValues): ServiceInput {
  const priceInCents = parseBrlInputToCents(values.price);
  if (priceInCents === null) {
    throw new RangeError('Preço inválido: o formulário deve ser validado antes da conversão.');
  }

  return {
    name: values.name.trim(),
    durationMinutes: values.durationMinutes,
    priceInCents,
    description: values.description.trim() || null,
  };
}
