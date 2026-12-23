import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { ServiceResponseDto } from '../../src/modules/services/services.types.js';
import {
  createAuthenticatedTestUser,
  type AuthenticatedTestUser,
} from '../support/auth-test-helper.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

describe('Rotas HTTP — Módulo de Serviços (/api/services)', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;
  let admin: AuthenticatedTestUser;
  let employee: AuthenticatedTestUser;
  let customer: AuthenticatedTestUser;

  beforeEach(async () => {
    testDb = await createIsolatedSqliteTestDatabase();
    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
    });

    admin = await createAuthenticatedTestUser(testDb.prisma, { role: 'ADMIN' });
    employee = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'EMPLOYEE',
    });
    customer = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'CUSTOMER',
    });
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('deve exigir ADMIN nas mutações de serviços e em ?includeInactive=true (401 sem token, 403 para CUSTOMER e EMPLOYEE)', async () => {
    const seededServiceRes = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Corte Base',
        durationMinutes: 30,
        priceInCents: 4500,
      },
    });
    expect(seededServiceRes.statusCode).toBe(201);
    const serviceId = seededServiceRes.json<ServiceResponseDto>().id;

    const adminOnlyEndpoints: Array<{
      method: 'GET' | 'POST' | 'PATCH';
      url: string;
      payload?: Record<string, unknown>;
    }> = [
      { method: 'GET', url: '/api/services?includeInactive=true' },
      {
        method: 'POST',
        url: '/api/services',
        payload: {
          name: 'Tentativa Não Autorizada',
          durationMinutes: 30,
          priceInCents: 3500,
        },
      },
      {
        method: 'PATCH',
        url: `/api/services/${serviceId}`,
        payload: { name: 'Alteração Não Autorizada' },
      },
      { method: 'PATCH', url: `/api/services/${serviceId}/deactivate` },
      { method: 'PATCH', url: `/api/services/${serviceId}/activate` },
    ];

    for (const endpoint of adminOnlyEndpoints) {
      const noTokenRes = await app.inject({
        method: endpoint.method,
        url: endpoint.url,
        payload: endpoint.payload,
      });
      expect(noTokenRes.statusCode).toBe(401);
      expect(noTokenRes.json()).toMatchObject({
        error: { code: 'UNAUTHORIZED' },
      });

      const customerRes = await app.inject({
        method: endpoint.method,
        url: endpoint.url,
        headers: customer.authHeader,
        payload: endpoint.payload,
      });
      expect(customerRes.statusCode).toBe(403);
      expect(customerRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });

      const employeeRes = await app.inject({
        method: endpoint.method,
        url: endpoint.url,
        headers: employee.authHeader,
        payload: endpoint.payload,
      });
      expect(employeeRes.statusCode).toBe(403);
      expect(employeeRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });
    }
  });

  it('POST /api/services deve criar um serviço ativo (201) para ADMIN e validar campos inválidos (400)', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Corte Masculino',
        durationMinutes: 30,
        priceInCents: 4500,
        description: 'Corte com acabamento na navalha.',
      },
    });

    expect(createResponse.statusCode).toBe(201);
    const created = createResponse.json<ServiceResponseDto>();
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(created.name).toBe('Corte Masculino');
    expect(created.durationMinutes).toBe(30);
    expect(created.priceInCents).toBe(4500);
    expect(created.description).toBe('Corte com acabamento na navalha.');
    expect(created.isActive).toBe(true);

    const invalidDurationResponse = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Serviço Inválido',
        durationMinutes: 0,
        priceInCents: 3000,
      },
    });

    expect(invalidDurationResponse.statusCode).toBe(400);
    expect(invalidDurationResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });

    const negativePriceResponse = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Serviço Negativo',
        durationMinutes: 30,
        priceInCents: -500,
      },
    });

    expect(negativePriceResponse.statusCode).toBe(400);
    expect(negativePriceResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('GET /api/services deve permanecer público para ativos e incluir inativos com ?includeInactive=true para ADMIN', async () => {
    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Corte Social',
        durationMinutes: 30,
        priceInCents: 4000,
      },
    });
    const firstService = firstRes.json<ServiceResponseDto>();

    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Barba Tradicional',
        durationMinutes: 30,
        priceInCents: 3500,
      },
    });
    const secondService = secondRes.json<ServiceResponseDto>();

    await app.inject({
      method: 'PATCH',
      url: `/api/services/${secondService.id}/deactivate`,
      headers: admin.authHeader,
    });

    // Público (sem token) quando includeInactive é omitido
    const defaultListResponse = await app.inject({
      method: 'GET',
      url: '/api/services',
    });

    expect(defaultListResponse.statusCode).toBe(200);
    const activeServices = defaultListResponse.json<ServiceResponseDto[]>();
    expect(activeServices).toHaveLength(1);
    expect(activeServices[0]?.id).toBe(firstService.id);

    // Público (sem token) quando includeInactive=false
    const explicitFalseResponse = await app.inject({
      method: 'GET',
      url: '/api/services?includeInactive=false',
    });

    expect(explicitFalseResponse.statusCode).toBe(200);
    expect(explicitFalseResponse.json<ServiceResponseDto[]>()).toHaveLength(1);

    // Acessível também para CUSTOMER e EMPLOYEE quando apenas ativos
    const customerActiveList = await app.inject({
      method: 'GET',
      url: '/api/services',
      headers: customer.authHeader,
    });
    expect(customerActiveList.statusCode).toBe(200);
    expect(customerActiveList.json<ServiceResponseDto[]>()).toHaveLength(1);

    // Restrito a ADMIN quando includeInactive=true
    const includeInactiveResponse = await app.inject({
      method: 'GET',
      url: '/api/services?includeInactive=true',
      headers: admin.authHeader,
    });

    expect(includeInactiveResponse.statusCode).toBe(200);
    const allServices = includeInactiveResponse.json<ServiceResponseDto[]>();
    expect(allServices).toHaveLength(2);
    expect(allServices.map((item) => item.name)).toEqual([
      'Barba Tradicional',
      'Corte Social',
    ]);

    const invalidQueryResponse = await app.inject({
      method: 'GET',
      url: '/api/services?includeInactive=talvez',
    });

    expect(invalidQueryResponse.statusCode).toBe(400);
    expect(invalidQueryResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('PATCH /api/services/:id deve atualizar parcialmente (200), rejeitar payload inválido (400) e retornar 404 se inexistente', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Combo Corte + Barba',
        durationMinutes: 60,
        priceInCents: 7000,
        description: 'Descrição original',
      },
    });
    const service = createRes.json<ServiceResponseDto>();

    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${service.id}`,
      headers: admin.authHeader,
      payload: {
        priceInCents: 7500,
        durationMinutes: 50,
      },
    });

    expect(updateRes.statusCode).toBe(200);
    const updated = updateRes.json<ServiceResponseDto>();
    expect(updated.name).toBe('Combo Corte + Barba');
    expect(updated.priceInCents).toBe(7500);
    expect(updated.durationMinutes).toBe(50);
    expect(updated.description).toBe('Descrição original');

    const emptyUpdateRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${service.id}`,
      headers: admin.authHeader,
      payload: {},
    });

    expect(emptyUpdateRes.statusCode).toBe(400);
    expect(emptyUpdateRes.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });

    const invalidUuidRes = await app.inject({
      method: 'PATCH',
      url: '/api/services/id-invalido',
      headers: admin.authHeader,
      payload: { name: 'Novo Nome' },
    });

    expect(invalidUuidRes.statusCode).toBe(400);

    const notFoundRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${randomUUID()}`,
      headers: admin.authHeader,
      payload: { name: 'Novo Nome' },
    });

    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toEqual({
      error: {
        code: 'SERVICE_NOT_FOUND',
        message: 'Serviço não encontrado.',
      },
    });
  });

  it('PATCH /api/services/:id/deactivate e /activate devem alternar isActive (200) e retornar 404 para ID inexistente', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/services',
      headers: admin.authHeader,
      payload: {
        name: 'Hidratação Capilar',
        durationMinutes: 25,
        priceInCents: 3000,
      },
    });
    const created = createRes.json<ServiceResponseDto>();

    const deactivateRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${created.id}/deactivate`,
      headers: admin.authHeader,
    });

    expect(deactivateRes.statusCode).toBe(200);
    expect(deactivateRes.json<ServiceResponseDto>().isActive).toBe(false);

    const activateRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${created.id}/activate`,
      headers: admin.authHeader,
    });

    expect(activateRes.statusCode).toBe(200);
    expect(activateRes.json<ServiceResponseDto>().isActive).toBe(true);

    const missingId = randomUUID();
    const deactivateNotFound = await app.inject({
      method: 'PATCH',
      url: `/api/services/${missingId}/deactivate`,
      headers: admin.authHeader,
    });
    expect(deactivateNotFound.statusCode).toBe(404);

    const activateNotFound = await app.inject({
      method: 'PATCH',
      url: `/api/services/${missingId}/activate`,
      headers: admin.authHeader,
    });
    expect(activateNotFound.statusCode).toBe(404);
  });

  it('deve documentar todas as rotas de serviços e security bearerAuth nas mutações na especificação OpenAPI (/docs/json)', async () => {
    const openApiRes = await app.inject({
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

    expect(spec.paths['/api/services']?.get).toBeDefined();
    expect(spec.paths['/api/services']?.get?.security).toBeUndefined();
    expect(spec.paths['/api/services']?.post?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/services/{id}']?.patch?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(
      spec.paths['/api/services/{id}/deactivate']?.patch?.security,
    ).toEqual([{ bearerAuth: [] }]);
    expect(spec.paths['/api/services/{id}/activate']?.patch?.security).toEqual([
      { bearerAuth: [] },
    ]);
  });
});
