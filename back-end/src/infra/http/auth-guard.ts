import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import {
  USER_ROLES,
  verifyJwt,
  type UserRole,
} from '../../shared/security/jwt-token.js';
import { prisma as defaultPrismaClient } from '../database/prisma-client.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthGuardContext {
  prismaClient: PrismaClient;
  jwtSecret: string;
  nowProvider: () => Date;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthenticatedUser;
  }

  interface FastifyInstance {
    authGuardContext?: AuthGuardContext;
  }
}

const BEARER_TOKEN_REGEX = /^Bearer\s+(\S+)$/i;

function isKnownUserRole(role: string): role is UserRole {
  return (USER_ROLES as readonly string[]).includes(role);
}

function resolveAuthGuardContext(server: FastifyInstance): AuthGuardContext {
  if (server.authGuardContext) {
    return server.authGuardContext;
  }

  return {
    prismaClient: defaultPrismaClient,
    jwtSecret: env.JWT_SECRET,
    nowProvider: () => new Date(),
  };
}

export function configureAuthGuard(
  app: FastifyInstance,
  options: Partial<AuthGuardContext> = {},
): void {
  const context: AuthGuardContext = {
    prismaClient: options.prismaClient ?? defaultPrismaClient,
    jwtSecret: options.jwtSecret ?? env.JWT_SECRET,
    nowProvider: options.nowProvider ?? (() => new Date()),
  };

  app.decorate('authGuardContext', context);
}

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader || authorizationHeader.trim().length === 0) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Token de autenticação ausente.',
    );
  }

  const match = BEARER_TOKEN_REGEX.exec(authorizationHeader.trim());
  const rawToken = match?.[1];

  if (!rawToken) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Cabeçalho Authorization deve seguir o formato Bearer <token>.',
    );
  }

  return rawToken;
}

async function resolveAuthenticatedUserFromHeader(
  request: FastifyRequest,
  authorizationHeader: string | undefined,
): Promise<AuthenticatedUser> {
  const token = extractBearerToken(authorizationHeader);
  const context = resolveAuthGuardContext(request.server);

  const claims = verifyJwt(token, {
    secret: context.jwtSecret,
    now: context.nowProvider(),
  });

  const userRecord = await context.prismaClient.user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!userRecord || !userRecord.isActive || !isKnownUserRole(userRecord.role)) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Sessão inválida ou usuário inativo.',
    );
  }

  return {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    phone: userRecord.phone,
    role: userRecord.role,
    isActive: userRecord.isActive,
    createdAt: userRecord.createdAt,
    updatedAt: userRecord.updatedAt,
  };
}

/**
 * Hook `preHandler` obrigatório: exige `Authorization: Bearer <token>` válido,
 * confirma a existência do usuário e `isActive === true` no banco de dados.
 */
export async function authenticateJwt(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  request.authUser = await resolveAuthenticatedUserFromHeader(
    request,
    request.headers.authorization,
  );
}

/**
 * Hook `preHandler` opcional: permite requisições sem cabeçalho `Authorization`
 * (`request.authUser = undefined`), mas valida integralmente o token caso informado.
 */
export async function optionalAuthenticateJwt(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  const authorizationHeader = request.headers.authorization;

  if (!authorizationHeader || authorizationHeader.trim().length === 0) {
    request.authUser = undefined;
    return;
  }

  request.authUser = await resolveAuthenticatedUserFromHeader(
    request,
    authorizationHeader,
  );
}

/**
 * Fábrica de hook `preHandler` para controle de acesso baseado em perfil (RBAC).
 * Deve ser utilizado após `authenticateJwt` (ou após confirmar `request.authUser`).
 */
export function requireRoles(allowedRoles: readonly UserRole[]) {
  return async function authorizeUserRole(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    if (!request.authUser) {
      throw AppError.unauthorized(
        'UNAUTHORIZED',
        'Autenticação obrigatória para acessar este recurso.',
      );
    }

    if (!allowedRoles.includes(request.authUser.role)) {
      throw AppError.forbidden(
        'FORBIDDEN',
        'Você não possui permissão para executar esta operação.',
      );
    }
  };
}
