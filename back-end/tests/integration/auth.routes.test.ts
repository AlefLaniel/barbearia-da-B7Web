import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import {
  authenticateJwt,
  optionalAuthenticateJwt,
  requireRoles,
} from '../../src/infra/http/auth-guard.js';
import type {
  AuthSessionResponseDto,
  UserResponseDto,
} from '../../src/modules/auth/auth.types.js';
import { signJwt } from '../../src/shared/security/jwt-token.js';
import { hashPassword } from '../../src/shared/security/password-hasher.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

const TEST_JWT_SECRET = 'integration-test-jwt-secret-key-min-32-chars';

describe('Rotas HTTP — Módulo de Autenticação (/api/auth) e Guards JWT/RBAC', () => {
  let testDb: IsolatedSqliteTestDatabase | undefined;
  let app: FastifyInstance | undefined;
  let currentNow: Date;

  beforeEach(async () => {
    currentNow = new Date('2026-12-23T12:00:00.000Z');
    testDb = await createIsolatedSqliteTestDatabase();
    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
      jwtSecret: TEST_JWT_SECRET,
      jwtExpiresInSeconds: 3600,
      nowProvider: () => currentNow,
    });

    app.get(
      '/api/test-optional-auth',
      { preHandler: [optionalAuthenticateJwt] },
      async (request) => ({
        authenticated: Boolean(request.authUser),
        role: request.authUser?.role ?? null,
      }),
    );

    app.get(
      '/api/test-admin-only',
      { preHandler: [authenticateJwt, requireRoles(['ADMIN'])] },
      async (request) => ({
        ok: true,
        userId: request.authUser?.id,
      }),
    );
  });

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
    if (testDb) {
      await testDb.cleanup();
      testDb = undefined;
    }
  });

  it('POST /api/auth/register deve cadastrar cliente com role CUSTOMER, normalizar e-mail/telefone e ignorar role enviado no payload', async () => {
    const response = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: '  Carlos Pereira  ',
        email: '  CARLOS@Email.com ',
        phone: '(11) 98888-7777',
        password: 'MinhaSenhaSegura123',
        role: 'ADMIN',
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<AuthSessionResponseDto>();
    expect(body.token.split('.')).toHaveLength(3);
    expect(body.user.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(body.user.name).toBe('Carlos Pereira');
    expect(body.user.email).toBe('carlos@email.com');
    expect(body.user.phone).toBe('11988887777');
    expect(body.user.role).toBe('CUSTOMER');
    expect(body.user.isActive).toBe(true);
    expect('passwordHash' in (body.user as unknown as Record<string, unknown>)).toBe(
      false,
    );

    const persisted = await testDb!.prisma.user.findUnique({
      where: { id: body.user.id },
    });
    expect(persisted?.role).toBe('CUSTOMER');
    expect(persisted?.passwordHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  });

  it('POST /api/auth/register deve retornar 409 EMAIL_ALREADY_EXISTS para e-mail duplicado e 400 para payload inválido', async () => {
    const firstRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Maria Souza',
        email: 'maria@email.com',
        phone: '11988881111',
        password: 'SenhaForte123',
      },
    });
    expect(firstRes.statusCode).toBe(201);

    const duplicateRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Maria Duplicada',
        email: 'MARIA@EMAIL.COM',
        phone: '11988882222',
        password: 'OutraSenha123',
      },
    });

    expect(duplicateRes.statusCode).toBe(409);
    expect(duplicateRes.json()).toEqual({
      error: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Já existe uma conta cadastrada com este e-mail.',
      },
    });

    const invalidPasswordRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Pedro',
        email: 'pedro@email.com',
        phone: '11988883333',
        password: '123',
      },
    });

    expect(invalidPasswordRes.statusCode).toBe(400);
    expect(invalidPasswordRes.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('POST /api/auth/login deve retornar 200 com JWT, 401 INVALID_CREDENTIALS e 403 USER_INACTIVE', async () => {
    await testDb!.prisma.user.create({
      data: {
        name: 'Funcionário Ativo',
        email: 'func@barbeariab7.local',
        phone: '11999990002',
        passwordHash: await hashPassword('Func@123'),
        role: 'EMPLOYEE',
        isActive: true,
      },
    });

    await testDb!.prisma.user.create({
      data: {
        name: 'Funcionário Inativo',
        email: 'inativo@barbeariab7.local',
        phone: '11999990099',
        passwordHash: await hashPassword('Inativo@123'),
        role: 'EMPLOYEE',
        isActive: false,
      },
    });

    const successRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'FUNC@barbeariab7.local',
        password: 'Func@123',
      },
    });

    expect(successRes.statusCode).toBe(200);
    const loginBody = successRes.json<AuthSessionResponseDto>();
    expect(loginBody.user.role).toBe('EMPLOYEE');
    expect('passwordHash' in (loginBody.user as unknown as Record<string, unknown>)).toBe(
      false,
    );

    const wrongPasswordRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'func@barbeariab7.local',
        password: 'SenhaIncorreta',
      },
    });
    expect(wrongPasswordRes.statusCode).toBe(401);
    expect(wrongPasswordRes.json()).toMatchObject({
      error: {
        code: 'INVALID_CREDENTIALS',
      },
    });

    const unknownEmailRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'naoexiste@barbeariab7.local',
        password: 'Func@123',
      },
    });
    expect(unknownEmailRes.statusCode).toBe(401);
    expect(unknownEmailRes.json()).toMatchObject({
      error: {
        code: 'INVALID_CREDENTIALS',
      },
    });

    const inactiveUserRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'inativo@barbeariab7.local',
        password: 'Inativo@123',
      },
    });
    expect(inactiveUserRes.statusCode).toBe(403);
    expect(inactiveUserRes.json()).toMatchObject({
      error: {
        code: 'USER_INACTIVE',
      },
    });
  });

  it('GET /api/auth/me deve retornar perfil autenticado e rejeitar sem token, token expirado ou usuário desativado após login (401)', async () => {
    const registerRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Ana Cliente',
        email: 'ana@email.com',
        phone: '(11) 97777-6666',
        password: 'SenhaSegura123',
      },
    });
    const { token, user } = registerRes.json<AuthSessionResponseDto>();

    const meRes = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(meRes.statusCode).toBe(200);
    const meBody = meRes.json<UserResponseDto>();
    expect(meBody.id).toBe(user.id);
    expect(meBody.email).toBe('ana@email.com');
    expect('passwordHash' in (meBody as unknown as Record<string, unknown>)).toBe(
      false,
    );

    const missingHeaderRes = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
    });
    expect(missingHeaderRes.statusCode).toBe(401);
    expect(missingHeaderRes.json()).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });

    const malformedHeaderRes = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: 'Basic dXNlcjpwYXNz',
      },
    });
    expect(malformedHeaderRes.statusCode).toBe(401);

    // Avança o relógio além de 3600s para validar expiração do JWT
    currentNow = new Date('2026-12-23T13:00:01.000Z');
    const expiredRes = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    expect(expiredRes.statusCode).toBe(401);
    expect(expiredRes.json()).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });

    // Restaura o relógio dentro da validade, mas desativa a conta no banco: revogação imediata
    currentNow = new Date('2026-12-23T12:10:00.000Z');
    await testDb!.prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });

    const deactivatedMeRes = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    expect(deactivatedMeRes.statusCode).toBe(401);
    expect(deactivatedMeRes.json()).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('optionalAuthenticateJwt e requireRoles devem permitir visitante opcional e aplicar RBAC 403/200 corretamente', async () => {
    const guestOptionalRes = await app!.inject({
      method: 'GET',
      url: '/api/test-optional-auth',
    });
    expect(guestOptionalRes.statusCode).toBe(200);
    expect(guestOptionalRes.json()).toEqual({
      authenticated: false,
      role: null,
    });

    const invalidOptionalRes = await app!.inject({
      method: 'GET',
      url: '/api/test-optional-auth',
      headers: {
        authorization: 'Bearer token.invalido.aqui',
      },
    });
    expect(invalidOptionalRes.statusCode).toBe(401);

    const customerRegister = await app!.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Cliente RBAC',
        email: 'cliente.rbac@email.com',
        phone: '11966665555',
        password: 'SenhaSegura123',
      },
    });
    const customerToken = customerRegister.json<AuthSessionResponseDto>().token;

    const authedOptionalRes = await app!.inject({
      method: 'GET',
      url: '/api/test-optional-auth',
      headers: {
        authorization: `Bearer ${customerToken}`,
      },
    });
    expect(authedOptionalRes.statusCode).toBe(200);
    expect(authedOptionalRes.json()).toEqual({
      authenticated: true,
      role: 'CUSTOMER',
    });

    const customerForbiddenRes = await app!.inject({
      method: 'GET',
      url: '/api/test-admin-only',
      headers: {
        authorization: `Bearer ${customerToken}`,
      },
    });
    expect(customerForbiddenRes.statusCode).toBe(403);
    expect(customerForbiddenRes.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    const adminUser = await testDb!.prisma.user.create({
      data: {
        name: 'Admin RBAC',
        email: 'admin.rbac@barbeariab7.local',
        phone: '11999990001',
        passwordHash: await hashPassword('Admin@123'),
        role: 'ADMIN',
        isActive: true,
      },
    });
    const adminToken = signJwt(
      {
        sub: adminUser.id,
        role: 'ADMIN',
        email: adminUser.email,
        name: adminUser.name,
      },
      {
        secret: TEST_JWT_SECRET,
        expiresInSeconds: 3600,
        now: currentNow,
      },
    );

    const adminAllowedRes = await app!.inject({
      method: 'GET',
      url: '/api/test-admin-only',
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
    });
    expect(adminAllowedRes.statusCode).toBe(200);
    expect(adminAllowedRes.json()).toEqual({
      ok: true,
      userId: adminUser.id,
    });
  });

  it('deve documentar /api/auth/* e components.securitySchemes.bearerAuth no OpenAPI (/docs/json)', async () => {
    const openApiRes = await app!.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(openApiRes.statusCode).toBe(200);
    const spec = openApiRes.json<{
      paths: Record<string, unknown>;
      components?: {
        securitySchemes?: Record<string, unknown>;
      };
    }>();

    expect(spec.paths['/api/auth/register']).toBeDefined();
    expect(spec.paths['/api/auth/login']).toBeDefined();
    expect(spec.paths['/api/auth/me']).toBeDefined();
    expect(spec.components?.securitySchemes?.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });
});
