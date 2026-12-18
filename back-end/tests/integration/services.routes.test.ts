import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { ServiceResponseDto } from '../../src/modules/services/services.types.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

describe('Rotas HTTP — Módulo de Serviços (/api/services)', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    testDb = await createIsolatedSqliteTestDatabase();
    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
    });
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('POST /api/services deve criar um serviço ativo (201) e validar campos inválidos (400)', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/api/services',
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

  it('GET /api/services deve retornar apenas ativos por padrão e incluir inativos com ?includeInactive=true', async () => {
    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/services',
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
    });

    const defaultListResponse = await app.inject({
      method: 'GET',
      url: '/api/services',
    });

    expect(defaultListResponse.statusCode).toBe(200);
    const activeServices = defaultListResponse.json<ServiceResponseDto[]>();
    expect(activeServices).toHaveLength(1);
    expect(activeServices[0]?.id).toBe(firstService.id);

    const explicitFalseResponse = await app.inject({
      method: 'GET',
      url: '/api/services?includeInactive=false',
    });

    expect(explicitFalseResponse.statusCode).toBe(200);
    expect(explicitFalseResponse.json<ServiceResponseDto[]>()).toHaveLength(1);

    const includeInactiveResponse = await app.inject({
      method: 'GET',
      url: '/api/services?includeInactive=true',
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
      payload: { name: 'Novo Nome' },
    });

    expect(invalidUuidRes.statusCode).toBe(400);

    const notFoundRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${randomUUID()}`,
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
    });

    expect(deactivateRes.statusCode).toBe(200);
    expect(deactivateRes.json<ServiceResponseDto>().isActive).toBe(false);

    const activateRes = await app.inject({
      method: 'PATCH',
      url: `/api/services/${created.id}/activate`,
    });

    expect(activateRes.statusCode).toBe(200);
    expect(activateRes.json<ServiceResponseDto>().isActive).toBe(true);

    const missingId = randomUUID();
    const deactivateNotFound = await app.inject({
      method: 'PATCH',
      url: `/api/services/${missingId}/deactivate`,
    });
    expect(deactivateNotFound.statusCode).toBe(404);

    const activateNotFound = await app.inject({
      method: 'PATCH',
      url: `/api/services/${missingId}/activate`,
    });
    expect(activateNotFound.statusCode).toBe(404);
  });

  it('deve documentar todas as rotas de serviços na especificação OpenAPI (/docs/json)', async () => {
    const openApiRes = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(openApiRes.statusCode).toBe(200);
    const spec = openApiRes.json<{ paths: Record<string, unknown> }>();

    expect(spec.paths['/api/services']).toBeDefined();
    expect(spec.paths['/api/services/{id}']).toBeDefined();
    expect(spec.paths['/api/services/{id}/deactivate']).toBeDefined();
    expect(spec.paths['/api/services/{id}/activate']).toBeDefined();
  });
});
