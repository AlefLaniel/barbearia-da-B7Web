import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { authenticateJwt } from '../../infra/http/auth-guard.js';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { AuthController } from './auth.controller.js';
import {
  authSessionResponseSchema,
  loginBodySchema,
  registerBodySchema,
  userResponseSchema,
} from './auth.schema.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  controller: AuthController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    '/api/auth/register',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Auto-cadastro público de conta de cliente (CUSTOMER)',
        description:
          'Cria uma nova conta ativa com perfil fixo CUSTOMER, normalizando e-mail (minúsculas) e telefone (apenas dígitos), e retorna o token JWT da sessão.',
        body: registerBodySchema,
        response: {
          201: authSessionResponseSchema.describe(
            'Cliente cadastrado e autenticado com sucesso',
          ),
          400: errorResponseSchema.describe('Dados de cadastro inválidos'),
          409: errorResponseSchema.describe(
            'Já existe uma conta cadastrada com este e-mail (EMAIL_ALREADY_EXISTS)',
          ),
        },
      },
    },
    controller.register,
  );

  typedApp.post(
    '/api/auth/login',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Autentica um usuário com e-mail e senha',
        description:
          'Valida as credenciais com scrypt em tempo constante e retorna um token JWT HS256 junto aos dados públicos do perfil autenticado.',
        body: loginBodySchema,
        response: {
          200: authSessionResponseSchema.describe('Login realizado com sucesso'),
          400: errorResponseSchema.describe('Formato de credenciais inválido'),
          401: errorResponseSchema.describe(
            'Credenciais inválidas (INVALID_CREDENTIALS)',
          ),
          403: errorResponseSchema.describe(
            'Conta de usuário desativada (USER_INACTIVE)',
          ),
        },
      },
    },
    controller.login,
  );

  typedApp.get(
    '/api/auth/me',
    {
      preHandler: [authenticateJwt],
      schema: {
        tags: ['Auth'],
        summary: 'Retorna os dados públicos do usuário autenticado',
        description:
          'Valida o token Bearer JWT e confirma que a conta permanece ativa no banco de dados antes de retornar o perfil atual.',
        security: [{ bearerAuth: [] }],
        response: {
          200: userResponseSchema.describe('Perfil do usuário autenticado'),
          401: errorResponseSchema.describe(
            'Token ausente, inválido, expirado ou pertencente a usuário inativo',
          ),
        },
      },
    },
    controller.me,
  );
}
