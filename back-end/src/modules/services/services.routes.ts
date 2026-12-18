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
          200: serviceListResponseSchema.describe(
            'Lista de serviços ordenada alfabeticamente',
          ),
          400: errorResponseSchema.describe('Parâmetros de consulta inválidos'),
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
        description:
          'Cria um novo serviço ativo no catálogo da barbearia com nome, duração em minutos, preço em centavos e descrição opcional.',
        body: createServiceBodySchema,
        response: {
          201: serviceResponseSchema.describe('Serviço cadastrado com sucesso'),
          400: errorResponseSchema.describe('Dados de cadastro inválidos'),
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
        description:
          'Atualiza um ou mais campos cadastrais (nome, duração, preço em centavos ou descrição) de um serviço existente.',
        params: serviceIdParamsSchema,
        body: updateServiceBodySchema,
        response: {
          200: serviceResponseSchema.describe('Serviço atualizado com sucesso'),
          400: errorResponseSchema.describe('Parâmetros ou payload de atualização inválidos'),
          404: errorResponseSchema.describe('Serviço não encontrado'),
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
        description:
          'Marca o serviço como inativo (isActive = false), ocultando-o da listagem pública padrão e bloqueando novos agendamentos sem remover o histórico.',
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema.describe('Serviço desativado com sucesso'),
          400: errorResponseSchema.describe('UUID do serviço inválido'),
          404: errorResponseSchema.describe('Serviço não encontrado'),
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
        description:
          'Marca o serviço como ativo (isActive = true), tornando-o novamente disponível na listagem pública e para novos agendamentos.',
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema.describe('Serviço reativado com sucesso'),
          400: errorResponseSchema.describe('UUID do serviço inválido'),
          404: errorResponseSchema.describe('Serviço não encontrado'),
        },
      },
    },
    controller.activate,
  );
}
