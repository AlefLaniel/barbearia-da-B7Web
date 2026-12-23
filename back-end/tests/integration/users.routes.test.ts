import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type {
  AuthSessionResponseDto,
  UserResponseDto,
} from '../../src/modules/auth/auth.types.js';
import {
   signJwt,
  type UserRole,
} from '../../src/shared/security/jwt-token.js';
import { hashPassword } from '../../src/shared/security/password-hasher.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

const TEST_JWT_SECRET = 'users-integration-test-jwt-secret-min-32-chars';

describe('Rotas HTTP — Módulo de Gestão de Equipe e Usuários (/api/users)', () => {
  let testDb: IsolatedSqliteTestDatabase | undefined;
  let app: FastifyInstance | undefined;
  let currentNow: Date;

  async function seedUserWithToken(params: {
    name: string;
    email: string;
    phone: string;
    plainPassword: string;
    role: UserRole;
    isActive?: boolean;
  }): Promise<{ id: string; token: string }> {
    const user = await testDb!.prisma.user.create({
      data: {
        name: params.name,
        email: params.email.toLowerCase(),
        phone: params.phone,
        passwordHash: await hashPassword(params.plainPassword),
        role: params.role,
        isActive: params.isActive ?? true,
      },
    });

    const token = signJwt(
      {
        sub: user.id,
        role: params.role,
        email: user.email,
        name: user.name,
      },
      {
        secret: TEST_JWT_SECRET,
        expiresInSeconds: 3600,
        now: currentNow,
      },
    );

    return { id: user.id, token };
  }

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

  it('deve retornar 401 sem token e 403 FORBIDDEN para CUSTOMER e EMPLOYEE em todas as rotas /api/users*', async () => {
    const customer = await seedUserWithToken({
      name: 'Cliente Comum',
      email: 'cliente@barbeariab7.local',
      phone: '11999990003',
      plainPassword: 'Cliente@123',
      role: 'CUSTOMER',
    });
    const employee = await seedUserWithToken({
      name: 'Funcionário Comum',
      email: 'funcionario@barbeariab7.local',
      phone: '11999990002',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
    });

    const targetId = employee.id;
    const protectedEndpoints: Array<{
      method: 'GET' | 'POST' | 'PATCH';
      url: string;
      payload?: Record<string, unknown>;
    }> = [
      { method: 'GET', url: '/api/users' },
      {
        method: 'POST',
        url: '/api/users',
        payload: {
          name: 'Tentativa',
          email: 'tentativa@barbeariab7.local',
          phone: '11988887777',
          password: 'SenhaForte123',
        },
      },
      {
        method: 'PATCH',
        url: `/api/users/${targetId}`,
        payload: { name: 'Alterado' },
      },
      { method: 'PATCH', url: `/api/users/${targetId}/deactivate` },
      { method: 'PATCH', url: `/api/users/${targetId}/activate` },
    ];

    for (const endpoint of protectedEndpoints) {
      const unauthenticatedRes = await app!.inject({
        method: endpoint.method,
        url: endpoint.url,
        payload: endpoint.payload,
      });
      expect(unauthenticatedRes.statusCode).toBe(401);
      expect(unauthenticatedRes.json()).toMatchObject({
        error: { code: 'UNAUTHORIZED' },
      });

      const customerRes = await app!.inject({
        method: endpoint.method,
        url: endpoint.url,
        payload: endpoint.payload,
        headers: { authorization: `Bearer ${customer.token}` },
      });
      expect(customerRes.statusCode).toBe(403);
      expect(customerRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });

      const employeeRes = await app!.inject({
        method: endpoint.method,
        url: endpoint.url,
        payload: endpoint.payload,
        headers: { authorization: `Bearer ${employee.token}` },
      });
      expect(employeeRes.statusCode).toBe(403);
      expect(employeeRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });
    }
  });

  it('GET /api/users deve aplicar filtros combináveis (role, includeInactive, search) em ordem alfabética sem expor passwordHash', async () => {
    const admin = await seedUserWithToken({
      name: 'Daniel Admin',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
    });
    await seedUserWithToken({
      name: 'Beatriz Barbeira',
      email: 'beatriz@barbeariab7.local',
      phone: '11988882222',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: true,
    });
    await seedUserWithToken({
      name: 'Caio Ex-Funcionário',
      email: 'caio.inativo@barbeariab7.local',
      phone: '11977773333',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: false,
    });
    await seedUserWithToken({
      name: 'André Cliente',
      email: 'andre@cliente.com',
      phone: '21966664444',
      plainPassword: 'Cliente@123',
      role: 'CUSTOMER',
      isActive: true,
    });

    const authHeaders = { authorization: `Bearer ${admin.token}` };

    const defaultRes = await app!.inject({
      method: 'GET',
      url: '/api/users',
      headers: authHeaders,
    });
    expect(defaultRes.statusCode).toBe(200);
    const activeUsers = defaultRes.json<UserResponseDto[]>();
    expect(activeUsers.map((u) => u.name)).toEqual([
      'André Cliente',
      'Beatriz Barbeira',
      'Daniel Admin',
    ]);
    for (const item of activeUsers) {
      expect(
        'passwordHash' in (item as unknown as Record<string, unknown>),
      ).toBe(false);
    }

    const employeesWithInactiveRes = await app!.inject({
      method: 'GET',
      url: '/api/users?role=EMPLOYEE&includeInactive=true',
      headers: authHeaders,
    });
    expect(employeesWithInactiveRes.statusCode).toBe(200);
    expect(
      employeesWithInactiveRes.json<UserResponseDto[]>().map((u) => u.name),
    ).toEqual(['Beatriz Barbeira', 'Caio Ex-Funcionário']);

    const searchNameRes = await app!.inject({
      method: 'GET',
      url: `/api/users?search=${encodeURIComponent('BEATRIZ')}`,
      headers: authHeaders,
    });
    expect(searchNameRes.statusCode).toBe(200);
    expect(searchNameRes.json<UserResponseDto[]>()).toHaveLength(1);
    expect(searchNameRes.json<UserResponseDto[]>()[0]?.email).toBe(
      'beatriz@barbeariab7.local',
    );

    const searchPhoneRes = await app!.inject({
      method: 'GET',
      url: `/api/users?role=CUSTOMER&search=${encodeURIComponent('(21) 96666')}`,
      headers: authHeaders,
    });
    expect(searchPhoneRes.statusCode).toBe(200);
    expect(searchPhoneRes.json<UserResponseDto[]>()).toHaveLength(1);
    expect(searchPhoneRes.json<UserResponseDto[]>()[0]?.name).toBe(
      'André Cliente',
    );

    const combinedInactiveEmailRes = await app!.inject({
      method: 'GET',
      url: '/api/users?role=EMPLOYEE&includeInactive=true&search=CAIO.INATIVO',
      headers: authHeaders,
    });
    expect(combinedInactiveEmailRes.statusCode).toBe(200);
    expect(combinedInactiveEmailRes.json<UserResponseDto[]>()).toHaveLength(1);
    expect(combinedInactiveEmailRes.json<UserResponseDto[]>()[0]?.isActive).toBe(
      false,
    );
  });

  it('POST /api/users deve criar EMPLOYEE (padrão) e ADMIN normalizando dados, permitir login imediato e retornar 409 em e-mail duplicado', async () => {
    const admin = await seedUserWithToken({
      name: 'Admin Criador',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
    });
    const authHeaders = { authorization: `Bearer ${admin.token}` };

    const createEmployeeRes = await app!.inject({
      method: 'POST',
      url: '/api/users',
      headers: authHeaders,
      payload: {
        name: '  Marcos Barbeiro  ',
        email: '  MARCOS@BarbeariaB7.local ',
        phone: '(11) 97777-6666',
        password: 'SenhaInicial123',
      },
    });

    expect(createEmployeeRes.statusCode).toBe(201);
    const createdEmployee = createEmployeeRes.json<UserResponseDto>();
    expect(createdEmployee.name).toBe('Marcos Barbeiro');
    expect(createdEmployee.email).toBe('marcos@barbeariab7.local');
    expect(createdEmployee.phone).toBe('11977776666');
    expect(createdEmployee.role).toBe('EMPLOYEE');
    expect(createdEmployee.isActive).toBe(true);
    expect(
      'passwordHash' in (createdEmployee as unknown as Record<string, unknown>),
    ).toBe(false);

    const loginNewEmployeeRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'marcos@barbeariab7.local',
        password: 'SenhaInicial123',
      },
    });
    expect(loginNewEmployeeRes.statusCode).toBe(200);
    expect(loginNewEmployeeRes.json<AuthSessionResponseDto>().user.role).toBe(
      'EMPLOYEE',
    );

    const createAdminRes = await app!.inject({
      method: 'POST',
      url: '/api/users',
      headers: authHeaders,
      payload: {
        name: 'Segurança Admin',
        email: 'admin2@barbeariab7.local',
        phone: '11955551111',
        password: 'AdminForte123',
        role: 'ADMIN',
      },
    });
    expect(createAdminRes.statusCode).toBe(201);
    expect(createAdminRes.json<UserResponseDto>().role).toBe('ADMIN');

    const duplicateEmailRes = await app!.inject({
      method: 'POST',
      url: '/api/users',
      headers: authHeaders,
      payload: {
        name: 'Marcos Duplicado',
        email: 'MARCOS@barbeariab7.local',
        phone: '11944443333',
        password: 'OutraSenha123',
      },
    });
    expect(duplicateEmailRes.statusCode).toBe(409);
    expect(duplicateEmailRes.json()).toEqual({
      error: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Já existe uma conta cadastrada com este e-mail.',
      },
    });

    const invalidCustomerRoleRes = await app!.inject({
      method: 'POST',
      url: '/api/users',
      headers: authHeaders,
      payload: {
        name: 'Cliente Inválido',
        email: 'novo.cliente@barbeariab7.local',
        phone: '11944443333',
        password: 'OutraSenha123',
        role: 'CUSTOMER',
      },
    });
    expect(invalidCustomerRoleRes.statusCode).toBe(400);
    expect(invalidCustomerRoleRes.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('PATCH /api/users/:id deve editar parcialmente, redefinir senha opcionalmente e tratar 404 e 409', async () => {
    const admin = await seedUserWithToken({
      name: 'Admin Editor',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
    });
    const employee = await seedUserWithToken({
      name: 'Pedro Barbeiro',
      email: 'pedro@barbeariab7.local',
      phone: '11988887777',
      plainPassword: 'SenhaAntiga123',
      role: 'EMPLOYEE',
    });
    const authHeaders = { authorization: `Bearer ${admin.token}` };

    const updateRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${employee.id}`,
      headers: authHeaders,
      payload: {
        name: 'Pedro Henrique',
        email: 'pedro@barbeariab7.local',
        phone: '(11) 98888-0000',
        role: 'ADMIN',
        password: 'SenhaNovaRedefinida456',
      },
    });

    expect(updateRes.statusCode).toBe(200);
    const updatedUser = updateRes.json<UserResponseDto>();
    expect(updatedUser.name).toBe('Pedro Henrique');
    expect(updatedUser.phone).toBe('11988880000');
    expect(updatedUser.role).toBe('ADMIN');
    expect(
      'passwordHash' in (updatedUser as unknown as Record<string, unknown>),
    ).toBe(false);

    const oldPasswordLogin = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'pedro@barbeariab7.local',
        password: 'SenhaAntiga123',
      },
    });
    expect(oldPasswordLogin.statusCode).toBe(401);

    const newPasswordLogin = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'pedro@barbeariab7.local',
        password: 'SenhaNovaRedefinida456',
      },
    });
    expect(newPasswordLogin.statusCode).toBe(200);

    const emailConflictRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${employee.id}`,
      headers: authHeaders,
      payload: {
        email: 'ADMIN@barbeariab7.local',
      },
    });
    expect(emailConflictRes.statusCode).toBe(409);
    expect(emailConflictRes.json()).toMatchObject({
      error: { code: 'EMAIL_ALREADY_EXISTS' },
    });

    const notFoundRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${randomUUID()}`,
      headers: authHeaders,
      payload: { name: 'Não Existe' },
    });
    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toEqual({
      error: {
        code: 'USER_NOT_FOUND',
        message: 'Usuário não encontrado.',
      },
    });
  });

  it('deve retornar 422 SELF_ACTION_FORBIDDEN ao tentar desativar a própria conta ou alterar o próprio role para valor diferente de ADMIN', async () => {
    const admin = await seedUserWithToken({
      name: 'Admin Logado',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
    });
    const authHeaders = { authorization: `Bearer ${admin.token}` };

    const selfDeactivateRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${admin.id}/deactivate`,
      headers: authHeaders,
    });
    expect(selfDeactivateRes.statusCode).toBe(422);
    expect(selfDeactivateRes.json()).toMatchObject({
      error: { code: 'SELF_ACTION_FORBIDDEN' },
    });

    const selfDemoteRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${admin.id}`,
      headers: authHeaders,
      payload: { role: 'EMPLOYEE' },
    });
    expect(selfDemoteRes.statusCode).toBe(422);
    expect(selfDemoteRes.json()).toMatchObject({
      error: { code: 'SELF_ACTION_FORBIDDEN' },
    });

    const selfAllowedEditRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${admin.id}`,
      headers: authHeaders,
      payload: { name: 'Admin Logado Editado', role: 'ADMIN' },
    });
    expect(selfAllowedEditRes.statusCode).toBe(200);
    expect(selfAllowedEditRes.json<UserResponseDto>().name).toBe(
      'Admin Logado Editado',
    );
  });

  it('PATCH /api/users/:id/deactivate deve revogar imediatamente o token ativo do usuário em GET /api/auth/me e /activate deve restaurar o acesso', async () => {
    const admin = await seedUserWithToken({
      name: 'Admin Segurança',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
    });
    const employee = await seedUserWithToken({
      name: 'Funcionário Sessão Ativa',
      email: 'sessao@barbeariab7.local',
      phone: '11999990002',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
    });

    const loginRes = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'sessao@barbeariab7.local',
        password: 'Func@123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const employeeJwt = loginRes.json<AuthSessionResponseDto>().token;

    const meBeforeDeactivate = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${employeeJwt}` },
    });
    expect(meBeforeDeactivate.statusCode).toBe(200);

    const deactivateRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${employee.id}/deactivate`,
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(deactivateRes.statusCode).toBe(200);
    expect(deactivateRes.json<UserResponseDto>().isActive).toBe(false);

    // Mesmo com JWT ainda válido no tempo, GET /api/auth/me deve falhar imediatamente com 401
    const meAfterDeactivate = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${employeeJwt}` },
    });
    expect(meAfterDeactivate.statusCode).toBe(401);
    expect(meAfterDeactivate.json()).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });

    const loginWhileInactive = await app!.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'sessao@barbeariab7.local',
        password: 'Func@123',
      },
    });
    expect(loginWhileInactive.statusCode).toBe(403);
    expect(loginWhileInactive.json()).toMatchObject({
      error: { code: 'USER_INACTIVE' },
    });

    const activateRes = await app!.inject({
      method: 'PATCH',
      url: `/api/users/${employee.id}/activate`,
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(activateRes.statusCode).toBe(200);
    expect(activateRes.json<UserResponseDto>().isActive).toBe(true);

    const meAfterReactivate = await app!.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${employeeJwt}` },
    });
    expect(meAfterReactivate.statusCode).toBe(200);
  });

  it('deve documentar todas as rotas /api/users* com security bearerAuth no OpenAPI (/docs/json)', async () => {
    const openApiRes = await app!.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(openApiRes.statusCode).toBe(200);
    const spec = openApiRes.json<{
      paths: Record<
        string,
        Record<string, { security?: Array<Record<string, unknown>> }>
      >;
    }>();

    expect(spec.paths['/api/users']?.get?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/users']?.post?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/users/{id}']?.patch?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/users/{id}/deactivate']?.patch?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/users/{id}/activate']?.patch?.security).toEqual([
      { bearerAuth: [] },
    ]);
  });
});
