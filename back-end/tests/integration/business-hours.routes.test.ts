import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type {
  BusinessHoursDayInput,
  BusinessHoursResponseDto,
} from '../../src/modules/business-hours/business-hours.types.js';
import {
  createAuthenticatedTestUser,
  type AuthenticatedTestUser,
} from '../support/auth-test-helper.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

function createStandardWeekSchedule(): BusinessHoursDayInput[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: dayOfWeek !== 0,
    openTime: '09:00',
    closeTime: '19:00',
    slotIntervalMinutes: 30,
  }));
}

describe('Rotas HTTP — Módulo de Horário de Funcionamento (/api/business-hours)', () => {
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

  it('deve restringir GET e PUT /api/business-hours a ADMIN (401 sem token, 403 para CUSTOMER e EMPLOYEE)', async () => {
    const validPayload = { days: createStandardWeekSchedule() };

    for (const method of ['GET', 'PUT'] as const) {
      const noTokenRes = await app.inject({
        method,
        url: '/api/business-hours',
        payload: method === 'PUT' ? validPayload : undefined,
      });
      expect(noTokenRes.statusCode).toBe(401);
      expect(noTokenRes.json()).toMatchObject({
        error: { code: 'UNAUTHORIZED' },
      });

      const customerRes = await app.inject({
        method,
        url: '/api/business-hours',
        headers: customer.authHeader,
        payload: method === 'PUT' ? validPayload : undefined,
      });
      expect(customerRes.statusCode).toBe(403);
      expect(customerRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });

      const employeeRes = await app.inject({
        method,
        url: '/api/business-hours',
        headers: employee.authHeader,
        payload: method === 'PUT' ? validPayload : undefined,
      });
      expect(employeeRes.statusCode).toBe(403);
      expect(employeeRes.json()).toMatchObject({
        error: { code: 'FORBIDDEN' },
      });
    }
  });

  it('PUT e GET /api/business-hours devem persistir e retornar os 7 dias ordenados de 0 a 6 para ADMIN', async () => {
    const unorderedSchedule = createStandardWeekSchedule().reverse();
    unorderedSchedule[0] = {
      dayOfWeek: 6,
      isOpen: true,
      openTime: '08:00',
      closeTime: '17:00',
      slotIntervalMinutes: 20,
    };

    const putResponse = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: unorderedSchedule },
    });

    expect(putResponse.statusCode).toBe(200);
    const updatedDays = putResponse.json<BusinessHoursResponseDto[]>();
    expect(updatedDays).toHaveLength(7);
    expect(updatedDays.map((day) => day.dayOfWeek)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(updatedDays[0]?.isOpen).toBe(false);
    expect(updatedDays[6]?.openTime).toBe('08:00');
    expect(updatedDays[6]?.closeTime).toBe('17:00');
    expect(updatedDays[6]?.slotIntervalMinutes).toBe(20);

    const getResponse = await app.inject({
      method: 'GET',
      url: '/api/business-hours',
      headers: admin.authHeader,
    });

    expect(getResponse.statusCode).toBe(200);
    const fetchedDays = getResponse.json<BusinessHoursResponseDto[]>();
    expect(fetchedDays).toHaveLength(7);
    expect(fetchedDays.map((day) => day.dayOfWeek)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(fetchedDays[6]?.openTime).toBe('08:00');
    expect(fetchedDays[6]?.slotIntervalMinutes).toBe(20);
  });

  it('PUT /api/business-hours deve retornar 400 quando openTime >= closeTime em dia aberto', async () => {
    const invalidSchedule = createStandardWeekSchedule();
    invalidSchedule[1] = {
      dayOfWeek: 1,
      isOpen: true,
      openTime: '19:00',
      closeTime: '09:00',
      slotIntervalMinutes: 30,
    };

    const response = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: invalidSchedule },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('PUT /api/business-hours deve retornar 400 para horário fora do formato HH:mm ou slotIntervalMinutes não positivo', async () => {
    const badTimeFormat = createStandardWeekSchedule();
    badTimeFormat[2] = {
      dayOfWeek: 2,
      isOpen: true,
      openTime: '9:00',
      closeTime: '19:00',
      slotIntervalMinutes: 30,
    };

    const badTimeResponse = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: badTimeFormat },
    });

    expect(badTimeResponse.statusCode).toBe(400);
    expect(badTimeResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });

    const badInterval = createStandardWeekSchedule();
    badInterval[3] = {
      dayOfWeek: 3,
      isOpen: true,
      openTime: '09:00',
      closeTime: '19:00',
      slotIntervalMinutes: -15,
    };

    const badIntervalResponse = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: badInterval },
    });

    expect(badIntervalResponse.statusCode).toBe(400);
    expect(badIntervalResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('PUT /api/business-hours deve retornar 400 quando faltarem dias da semana ou houver dia duplicado', async () => {
    const missingDay = createStandardWeekSchedule().slice(0, 5);

    const missingResponse = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: missingDay },
    });

    expect(missingResponse.statusCode).toBe(400);

    const duplicatedDays = createStandardWeekSchedule();
    duplicatedDays[6] = {
      dayOfWeek: 1,
      isOpen: true,
      openTime: '09:00',
      closeTime: '19:00',
      slotIntervalMinutes: 30,
    };

    const duplicateResponse = await app.inject({
      method: 'PUT',
      url: '/api/business-hours',
      headers: admin.authHeader,
      payload: { days: duplicatedDays },
    });

    expect(duplicateResponse.statusCode).toBe(400);
  });

  it('deve documentar as rotas GET e PUT /api/business-hours com security bearerAuth na especificação OpenAPI (/docs/json)', async () => {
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

    expect(spec.paths['/api/business-hours']?.get?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/business-hours']?.put?.security).toEqual([
      { bearerAuth: [] },
    ]);
  });
});
