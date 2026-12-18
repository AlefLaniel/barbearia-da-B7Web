import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { ServicesController } from './services.controller.js';
import {
  createServiceBodySchema,
  listServicesQuerySchema,
  serviceIdParamsSchema,
  serviceListResponseSchema,
  serviceResponseSchema,
  updateServiceBodySchema,
} from './services.schema.js';

export function registerServicesRoutes(
  app: FastifyInstance,
  controller: ServicesController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/api/services',
    {
      schema: {
        tags: ['Services'],
        summary: 'Lista serviços cadastrados da barbearia',
        description:
          'Retorna por padrão apenas serviços ativos ordenados alfabeticamente. Informe ?includeInactive=true para incluir serviços desativados.',
        querystring: listServicesQuerySchema,
        response: {
          200: serviceListResponseSchema,
          400: errorResponseSchema,
        },
      },
    },
    controller.list,
  );

  typedApp.post(
    '/api/services',
    {
      schema: {
        tags: ['Services'],
        summary: 'Cadastra um novo serviço',
        body: createServiceBodySchema,
        response: {
          201: serviceResponseSchema,
          400: errorResponseSchema,
        },
      },
    },
    controller.create,
  );

  typedApp.patch(
    '/api/services/:id',
    {
      schema: {
        tags: ['Services'],
        summary: 'Atualiza parcialmente os dados de um serviço',
        params: serviceIdParamsSchema,
        body: updateServiceBodySchema,
        response: {
          200: serviceResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    controller.update,
  );

  typedApp.patch(
    '/api/services/:id/deactivate',
    {
      schema: {
        tags: ['Services'],
        summary: 'Desativa logicamente um serviço preservando seu histórico',
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    controller.deactivate,
  );

  typedApp.patch(
    '/api/services/:id/activate',
    {
      schema: {
        tags: ['Services'],
        summary: 'Reativa um serviço previamente desativado',
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    controller.activate,
  );
}
