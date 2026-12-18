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
          200: availabilityResponseSchema.describe(
            'Grade de horários disponíveis para a data e serviço informados',
          ),
          400: errorResponseSchema.describe(
            'Parâmetros date ou serviceId ausentes ou em formato inválido',
          ),
          404: errorResponseSchema.describe('Serviço não encontrado'),
          422: errorResponseSchema.describe(
            'Serviço inativo e indisponível para novos agendamentos',
          ),
        },
      },
    },
    controller.getAvailability,
  );
}
