import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { BusinessHoursController } from './business-hours.controller.js';
import {
  businessHoursListResponseSchema,
  updateBusinessHoursBodySchema,
} from './business-hours.schema.js';

export function registerBusinessHoursRoutes(
  app: FastifyInstance,
  controller: BusinessHoursController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/api/business-hours',
    {
      schema: {
        tags: ['Business Hours'],
        summary: 'Consulta o horário de funcionamento semanal da barbearia',
        description:
          'Retorna a configuração dos 7 dias da semana ordenados de 0 (Domingo) a 6 (Sábado).',
        response: {
          200: businessHoursListResponseSchema,
        },
      },
    },
    controller.list,
  );

  typedApp.put(
    '/api/business-hours',
    {
      schema: {
        tags: ['Business Hours'],
        summary: 'Atualiza o horário de funcionamento dos 7 dias da semana',
        description:
          'Substitui a configuração semanal completa garantindo formato HH:mm, openTime < closeTime nos dias abertos e slotIntervalMinutes positivo.',
        body: updateBusinessHoursBodySchema,
        response: {
          200: businessHoursListResponseSchema,
          400: errorResponseSchema,
        },
      },
    },
    controller.update,
  );
}
