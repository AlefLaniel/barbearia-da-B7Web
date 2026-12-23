import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  authenticateJwt,
  optionalAuthenticateJwt,
  requireRoles,
} from '../../infra/http/auth-guard.js';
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

const requireAdminRole = requireRoles(['ADMIN']);

async function authorizeInactiveServicesListing(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const query = request.query as { includeInactive?: boolean } | undefined;

  if (!query?.includeInactive) {
    return;
  }

  await requireAdminRole(request, reply);
}

export function registerServicesRoutes(
  app: FastifyInstance,
  controller: ServicesController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const adminGuards = [authenticateJwt, requireAdminRole];

  typedApp.get(
    '/api/services',
    {
      preHandler: [optionalAuthenticateJwt, authorizeInactiveServicesListing],
      schema: {
        tags: ['Services'],
        summary: 'Lista serviços cadastrados da barbearia',
        description:
          'Retorna publicamente apenas os serviços ativos ordenados alfabeticamente. Para incluir serviços desativados (?includeInactive=true), exige token Bearer JWT válido de perfil ADMIN.',
        querystring: listServicesQuerySchema,
        response: {
          200: serviceListResponseSchema.describe(
            'Lista de serviços ordenada alfabeticamente',
          ),
          400: errorResponseSchema.describe('Parâmetros de consulta inválidos'),
          401: errorResponseSchema.describe(
            'Token ausente, inválido, expirado ou inativo ao solicitar includeInactive=true',
          ),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores ao solicitar includeInactive=true (FORBIDDEN)',
          ),
        },
      },
    },
    controller.list,
  );

  typedApp.post(
    '/api/services',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Services'],
        summary: 'Cadastra um novo serviço (exclusivo ADMIN)',
        description:
          'Cria um novo serviço ativo no catálogo da barbearia com nome, duração em minutos, preço em centavos e descrição opcional.',
        security: [{ bearerAuth: [] }],
        body: createServiceBodySchema,
        response: {
          201: serviceResponseSchema.describe('Serviço cadastrado com sucesso'),
          400: errorResponseSchema.describe('Dados de cadastro inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
        },
      },
    },
    controller.create,
  );

  typedApp.patch(
    '/api/services/:id',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Services'],
        summary: 'Atualiza parcialmente os dados de um serviço (exclusivo ADMIN)',
        description:
          'Atualiza um ou mais campos cadastrais (nome, duração, preço em centavos ou descrição) de um serviço existente.',
        security: [{ bearerAuth: [] }],
        params: serviceIdParamsSchema,
        body: updateServiceBodySchema,
        response: {
          200: serviceResponseSchema.describe('Serviço atualizado com sucesso'),
          400: errorResponseSchema.describe('Parâmetros ou payload de atualização inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Serviço não encontrado'),
        },
      },
    },
    controller.update,
  );

  typedApp.patch(
    '/api/services/:id/deactivate',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Services'],
        summary: 'Desativa logicamente um serviço preservando seu histórico (exclusivo ADMIN)',
        description:
          'Marca o serviço como inativo (isActive = false), ocultando-o da listagem pública padrão e bloqueando novos agendamentos sem remover o histórico.',
        security: [{ bearerAuth: [] }],
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema.describe('Serviço desativado com sucesso'),
          400: errorResponseSchema.describe('UUID do serviço inválido'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Serviço não encontrado'),
        },
      },
    },
    controller.deactivate,
  );

  typedApp.patch(
    '/api/services/:id/activate',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Services'],
        summary: 'Reativa um serviço previamente desativado (exclusivo ADMIN)',
        description:
          'Marca o serviço como ativo (isActive = true), tornando-o novamente disponível na listagem pública e para novos agendamentos.',
        security: [{ bearerAuth: [] }],
        params: serviceIdParamsSchema,
        response: {
          200: serviceResponseSchema.describe('Serviço reativado com sucesso'),
          400: errorResponseSchema.describe('UUID do serviço inválido'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Serviço não encontrado'),
        },
      },
    },
    controller.activate,
  );
}
