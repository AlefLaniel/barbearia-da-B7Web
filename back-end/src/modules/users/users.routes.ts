import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  authenticateJwt,
  requireRoles,
} from '../../infra/http/auth-guard.js';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { UsersController } from './users.controller.js';
import {
  createUserBodySchema,
  listUsersQuerySchema,
  updateUserBodySchema,
  userIdParamsSchema,
  userListResponseSchema,
  userResponseSchema,
} from './users.schema.js';

export function registerUsersRoutes(
  app: FastifyInstance,
  controller: UsersController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const adminGuards = [authenticateJwt, requireRoles(['ADMIN'])];

  typedApp.get(
    '/api/users',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Users'],
        summary: 'Lista usuários do sistema com filtros combináveis (exclusivo ADMIN)',
        description:
          'Retorna os usuários ordenados alfabeticamente por nome sem expor passwordHash. Suporta filtros opcionais por perfil (role), inclusão de inativos (includeInactive) e busca textual/numérica (search).',
        security: [{ bearerAuth: [] }],
        querystring: listUsersQuerySchema,
        response: {
          200: userListResponseSchema,
          400: errorResponseSchema.describe('Parâmetros de consulta inválidos'),
          401: errorResponseSchema.describe(
            'Token ausente, inválido, expirado ou pertencente a usuário inativo',
          ),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
        },
      },
    },
    controller.list,
  );

  typedApp.post(
    '/api/users',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Users'],
        summary: 'Cadastra um novo membro da equipe ou administrador (exclusivo ADMIN)',
        description:
          'Cria um usuário ativo com perfil EMPLOYEE (padrão) ou ADMIN, normalizando e-mail e telefone e armazenando hash seguro da senha.',
        security: [{ bearerAuth: [] }],
        body: createUserBodySchema,
        response: {
          201: userResponseSchema.describe('Usuário criado com sucesso'),
          400: errorResponseSchema.describe('Dados de cadastro inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          409: errorResponseSchema.describe(
            'Já existe uma conta cadastrada com este e-mail (EMAIL_ALREADY_EXISTS)',
          ),
        },
      },
    },
    controller.create,
  );

  typedApp.patch(
    '/api/users/:id',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Users'],
        summary: 'Atualiza parcialmente um usuário e/ou redefine sua senha (exclusivo ADMIN)',
        description:
          'Atualiza nome, e-mail, telefone, perfil (role) e opcionalmente redefine a senha. Impede que o administrador autenticado rebaixe o próprio perfil (422 SELF_ACTION_FORBIDDEN).',
        security: [{ bearerAuth: [] }],
        params: userIdParamsSchema,
        body: updateUserBodySchema,
        response: {
          200: userResponseSchema.describe('Usuário atualizado com sucesso'),
          400: errorResponseSchema.describe('Parâmetros ou dados de atualização inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Usuário não encontrado (USER_NOT_FOUND)'),
          409: errorResponseSchema.describe(
            'Conflito de e-mail com outro usuário (EMAIL_ALREADY_EXISTS)',
          ),
          422: errorResponseSchema.describe(
            'Tentativa proibida de auto-rebaixamento de perfil (SELF_ACTION_FORBIDDEN)',
          ),
        },
      },
    },
    controller.update,
  );

  typedApp.patch(
    '/api/users/:id/deactivate',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Users'],
        summary: 'Desativa logicamente uma conta de usuário (exclusivo ADMIN)',
        description:
          'Marca o usuário como inativo (isActive = false), revogando imediatamente seu acesso autenticado. Impede que o administrador desative a própria conta (422 SELF_ACTION_FORBIDDEN).',
        security: [{ bearerAuth: [] }],
        params: userIdParamsSchema,
        response: {
          200: userResponseSchema.describe('Usuário desativado com sucesso'),
          400: errorResponseSchema.describe('UUID do usuário inválido'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Usuário não encontrado (USER_NOT_FOUND)'),
          422: errorResponseSchema.describe(
            'Tentativa proibida de auto-desativação (SELF_ACTION_FORBIDDEN)',
          ),
        },
      },
    },
    controller.deactivate,
  );

  typedApp.patch(
    '/api/users/:id/activate',
    {
      preHandler: adminGuards,
      schema: {
        tags: ['Users'],
        summary: 'Reativa uma conta de usuário previamente desativada (exclusivo ADMIN)',
        description:
          'Marca o usuário como ativo (isActive = true), restabelecendo a permissão de login e uso do sistema.',
        security: [{ bearerAuth: [] }],
        params: userIdParamsSchema,
        response: {
          200: userResponseSchema.describe('Usuário reativado com sucesso'),
          400: errorResponseSchema.describe('UUID do usuário inválido'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito a administradores (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Usuário não encontrado (USER_NOT_FOUND)'),
        },
      },
    },
    controller.activate,
  );
}
