import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { AvailabilityController } from './availability.controller.js';
import {
  availabilityResponseSchema,
  getAvailabilityQuerySchema,
} from './availability.schema.js';

export function registerAvailabilityRoutes(
  app: FastifyInstance,
  controller: AvailabilityController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/api/availability',
    {
      schema: {
        tags: ['Availability'],
        summary: 'Consulta horários livres no dia para um serviço específico',
        description:
          'Calcula os horários de início disponíveis em uma data (YYYY-MM-DD) para a duração do serviço informado, respeitando o expediente semanal, fuso horário da barbearia (BARBERSHOP_TIMEZONE), agendamentos ativos (SCHEDULED) e bloqueio de horários já passados.',
        querystring: getAvailabilityQuerySchema,
        response: {
          200: availabilityResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    controller.getAvailability,
  );
}
