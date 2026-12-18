import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { AvailabilityResponseDto } from '../../src/modules/availability/availability.types.js';
import { zonedDateTimeToUtc } from '../../src/shared/date/time-slot.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

function atSaoPaulo(date: string, time: string): Date {
  return zonedDateTimeToUtc(date, time, SAO_PAULO_TZ);
}

describe('Rotas HTTP — Módulo de Disponibilidade (/api/availability)', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;
  let currentNow: Date;

  beforeEach(async () => {
    testDb = await createIsolatedSqliteTestDatabase();
    currentNow = atSaoPaulo('2026-12-18', '15:10');

    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
      timeZone: SAO_PAULO_TZ,
      nowProvider: () => currentNow,
    });

    // Configura expediente semanal padrão: Dom fechado, Seg..Sáb 09:00–19:00 (grade 30 min)
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
      await testDb.prisma.businessHours.create({
        data: {
          dayOfWeek,
          isOpen: dayOfWeek !== 0,
          openTime: '09:00',
          closeTime: '19:00',
          slotIntervalMinutes: 30,
        },
      });
    }
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('GET /api/availability deve retornar 404 quando o serviço não existir', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${randomUUID()}`,
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: {
        code: 'SERVICE_NOT_FOUND',
        message: 'Serviço não encontrado.',
      },
    });
  });

  it('GET /api/availability deve retornar 422 quando o serviço estiver inativo', async () => {
    const inactiveService = await testDb.prisma.service.create({
      data: {
        name: 'Química Descontinuada',
        durationMinutes: 60,
        priceInCents: 12000,
        isActive: false,
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${inactiveService.id}`,
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({
      error: {
        code: 'SERVICE_INACTIVE',
      },
    });
  });

  it('GET /api/availability deve retornar isOpen: false e slots vazios em dia fechado (Domingo)', async () => {
    const service = await testDb.prisma.service.create({
      data: {
        name: 'Corte Tradicional',
        durationMinutes: 30,
        priceInCents: 4500,
        isActive: true,
      },
    });

    // 2026-12-20 é Domingo
    const response = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-20&serviceId=${service.id}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AvailabilityResponseDto>()).toEqual({
      date: '2026-12-20',
      serviceId: service.id,
      serviceDurationMinutes: 30,
      isOpen: false,
      slots: [],
    });
  });

  it('GET /api/availability deve respeitar agendamentos SCHEDULED, ignorar CANCELLED, permitir intervalos contíguos e bloquear excesso no closeTime', async () => {
    const service60 = await testDb.prisma.service.create({
      data: {
        name: 'Corte + Barba Completa',
        durationMinutes: 60,
        priceInCents: 8000,
        isActive: true,
      },
    });

    // Reduz expediente de Segunda (dayOfWeek = 1) para 09:00–13:00 para asserção exata de todos os slots
    await testDb.prisma.businessHours.update({
      where: { dayOfWeek: 1 },
      data: {
        openTime: '09:00',
        closeTime: '13:00',
        slotIntervalMinutes: 30,
      },
    });

    // Agendamento SCHEDULED das 10:00 às 10:45 -> bloqueia inícios 09:30, 10:00 e 10:30 para serviço de 60m,
    // mas mantém 09:00 ([09:00, 10:00) contíguo!) e 11:00 ([11:00, 12:00)) livres
    await testDb.prisma.appointment.create({
      data: {
        serviceId: service60.id,
        customerName: 'Carlos Mendes',
        customerPhone: '11999991111',
        startAt: atSaoPaulo('2026-12-21', '10:00'),
        endAt: atSaoPaulo('2026-12-21', '10:45'),
        status: 'SCHEDULED',
      },
    });

    // Agendamento CANCELLED das 11:00 às 12:00 -> NÃO deve bloquear 11:00 nem 11:30
    await testDb.prisma.appointment.create({
      data: {
        serviceId: service60.id,
        customerName: 'Rafael Souza',
        customerPhone: '11999992222',
        startAt: atSaoPaulo('2026-12-21', '11:00'),
        endAt: atSaoPaulo('2026-12-21', '12:00'),
        status: 'CANCELLED',
        cancelledAt: new Date('2026-12-18T12:00:00.000Z'),
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${service60.id}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<AvailabilityResponseDto>();

    expect(body.isOpen).toBe(true);
    expect(body.serviceDurationMinutes).toBe(60);
    // Candidatos 09:00..12:00 (12:30 ultrapassaria 13:00):
    // 09:00 -> livre (contíguo a 10:00)
    // 09:30, 10:00, 10:30 -> bloqueados por [10:00, 10:45)
    // 11:00, 11:30, 12:00 -> livres (agendamento 11:00-12:00 está CANCELLED)
    expect(body.slots.map((slot) => slot.time)).toEqual([
      '09:00',
      '11:00',
      '11:30',
      '12:00',
    ]);
    expect(body.slots[0]).toEqual({
      time: '09:00',
      startAt: '2026-12-21T12:00:00.000Z',
      endAt: '2026-12-21T13:00:00.000Z',
    });
  });

  it('GET /api/availability deve filtrar horários passados (startAt <= now) quando consultado para o dia de hoje', async () => {
    const service45 = await testDb.prisma.service.create({
      data: {
        name: 'Barba + Pigmentação',
        durationMinutes: 45,
        priceInCents: 5500,
        isActive: true,
      },
    });

    // Hoje no teste é Sexta-feira 2026-12-18 às 17:30 em America/Sao_Paulo
    currentNow = atSaoPaulo('2026-12-18', '17:30');

    const response = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-18&serviceId=${service45.id}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<AvailabilityResponseDto>();

    // Até 17:30 -> excluídos (startAt <= now)
    // 18:00 -> [18:00, 18:45) <= 19:00 -> LIVRE
    // 18:30 -> [18:30, 19:15) > 19:00 -> excluído por closeTime
    expect(body.slots.map((slot) => slot.time)).toEqual(['18:00']);
  });

  it('GET /api/availability deve retornar 400 VALIDATION_ERROR para parâmetros ausentes ou inválidos', async () => {
    const invalidDateResponse = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-02-29&serviceId=${randomUUID()}`,
    });

    expect(invalidDateResponse.statusCode).toBe(400);
    expect(invalidDateResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });

    const invalidUuidResponse = await app.inject({
      method: 'GET',
      url: '/api/availability?date=2026-12-21&serviceId=nao-e-uuid',
    });

    expect(invalidUuidResponse.statusCode).toBe(400);
    expect(invalidUuidResponse.json()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
      },
    });
  });

  it('deve expor o contrato OpenAPI completo de GET /api/availability em /docs/json', async () => {
    const openApiRes = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(openApiRes.statusCode).toBe(200);
    const spec = openApiRes.json<{
      paths: Record<
        string,
        {
          get?: {
            tags?: string[];
            responses?: Record<string, unknown>;
          };
        }
      >;
    }>();

    const availabilityGet = spec.paths['/api/availability']?.get;
    expect(availabilityGet).toBeDefined();
    expect(availabilityGet?.tags).toContain('Availability');
    expect(availabilityGet?.responses?.['200']).toBeDefined();
    expect(availabilityGet?.responses?.['400']).toBeDefined();
    expect(availabilityGet?.responses?.['404']).toBeDefined();
    expect(availabilityGet?.responses?.['422']).toBeDefined();
  });
});
