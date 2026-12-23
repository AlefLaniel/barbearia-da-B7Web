import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { AppointmentResponseDto } from '../../src/modules/appointments/appointments.types.js';
import type { AvailabilityResponseDto } from '../../src/modules/availability/availability.types.js';
import type { ServiceResponseDto } from '../../src/modules/services/services.types.js';
import { zonedDateTimeToUtc } from '../../src/shared/date/time-slot.js';
import {
  createAuthenticatedTestUser,
  type AuthenticatedTestUser,
} from '../support/auth-test-helper.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

function atSaoPaulo(date: string, time: string): Date {
  return zonedDateTimeToUtc(date, time, SAO_PAULO_TZ);
}

interface OpenApiOperationSpec {
  tags?: string[];
  summary?: string;
  description?: string;
  security?: Array<Record<string, unknown>>;
  parameters?: Array<{ name: string; in: string; description?: string }>;
  requestBody?: {
    required?: boolean;
    content?: Record<string, { schema?: Record<string, unknown> }>;
  };
  responses?: Record<
    string,
    {
      description?: string;
      content?: Record<string, { schema?: Record<string, unknown> }>;
    }
  >;
}

interface OpenApiDocumentSpec {
  openapi: string;
  info: {
    title: string;
    description: string;
    version: string;
  };
  tags: Array<{ name: string; description?: string }>;
  paths: Record<string, Record<string, OpenApiOperationSpec>>;
}

describe('Fluxo E2E da API — Jornada Completa de Agendamento Autenticada', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;
  let currentNow: Date;
  let mainCustomer: AuthenticatedTestUser;
  let secondCustomer: AuthenticatedTestUser;
  let competitorCustomer: AuthenticatedTestUser;
  let employee: AuthenticatedTestUser;

  beforeEach(async () => {
    testDb = await createIsolatedSqliteTestDatabase();
    currentNow = atSaoPaulo('2026-12-18', '15:00');

    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
      timeZone: SAO_PAULO_TZ,
      nowProvider: () => currentNow,
    });

    mainCustomer = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'CUSTOMER',
      name: 'João Silva',
      email: 'joao.silva@email.com',
      phone: '(11) 99999-8888',
      now: currentNow,
    });
    secondCustomer = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'CUSTOMER',
      name: 'Mariana Costa',
      email: 'mariana@cliente.com',
      phone: '(21) 98888-7777',
      now: currentNow,
    });
    competitorCustomer = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'CUSTOMER',
      name: 'Pedro Concorrente',
      email: 'pedro@cliente.com',
      phone: '(11) 97777-6666',
      now: currentNow,
    });
    employee = await createAuthenticatedTestUser(testDb.prisma, {
      role: 'EMPLOYEE',
      name: 'Funcionário Agenda',
      email: 'agenda@barbeariab7.local',
      phone: '(11) 99999-0002',
      now: currentNow,
    });

    // Configura expediente semanal realista: Dom fechado, Seg..Sáb 09:00–19:00 (grade de 30 min)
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

    // Popula catálogo de serviços (ativos + 1 inativo para garantir filtragem pública)
    await testDb.prisma.service.createMany({
      data: [
        {
          name: 'Corte Masculino',
          durationMinutes: 30,
          priceInCents: 4500,
          description: 'Corte tradicional ou degradê com acabamento na navalha.',
          isActive: true,
        },
        {
          name: 'Barba Completa',
          durationMinutes: 30,
          priceInCents: 3500,
          description: 'Modelagem com toalha quente e hidratação.',
          isActive: true,
        },
        {
          name: 'Combo Corte + Barba',
          durationMinutes: 60,
          priceInCents: 7000,
          description: 'Corte completo + barba tradicional.',
          isActive: true,
        },
        {
          name: 'Platinado Descontinuado',
          durationMinutes: 90,
          priceInCents: 15000,
          description: 'Serviço temporariamente suspenso.',
          isActive: false,
        },
      ],
    });
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('deve completar o ciclo real: listar serviços públicos -> checar disponibilidade pública -> agendar autenticado -> rejeitar conflito (409) -> listar na agenda (EMPLOYEE) e em /me (CUSTOMER) -> cancelar próprio -> restaurar disponibilidade', async () => {
    const targetDate = '2026-12-21'; // Segunda-feira

    // 1. Listar serviços públicos ativos sem token (GET /api/services)
    const servicesRes = await app.inject({
      method: 'GET',
      url: '/api/services',
    });

    expect(servicesRes.statusCode).toBe(200);
    const publicServices = servicesRes.json<ServiceResponseDto[]>();

    expect(publicServices).toHaveLength(3);
    expect(publicServices.every((service) => service.isActive)).toBe(true);
    expect(publicServices.map((service) => service.name)).toEqual([
      'Barba Completa',
      'Combo Corte + Barba',
      'Corte Masculino',
    ]);

    const comboService = publicServices.find(
      (service) => service.name === 'Combo Corte + Barba',
    );
    const haircutService = publicServices.find(
      (service) => service.name === 'Corte Masculino',
    );

    expect(comboService).toBeDefined();
    expect(haircutService).toBeDefined();

    const comboServiceId = comboService!.id;
    const haircutServiceId = haircutService!.id;

    // 2. Checar disponibilidade inicial sem token na data escolhida (GET /api/availability)
    const initialAvailabilityRes = await app.inject({
      method: 'GET',
      url: `/api/availability?date=${targetDate}&serviceId=${comboServiceId}`,
    });

    expect(initialAvailabilityRes.statusCode).toBe(200);
    const initialAvailability = initialAvailabilityRes.json<AvailabilityResponseDto>();

    expect(initialAvailability.date).toBe(targetDate);
    expect(initialAvailability.serviceId).toBe(comboServiceId);
    expect(initialAvailability.serviceDurationMinutes).toBe(60);
    expect(initialAvailability.isOpen).toBe(true);

    // Expediente 09:00–19:00 com duração de 60 min -> slots de 09:00 até 18:00 (19 slots)
    const initialSlotTimes = initialAvailability.slots.map((slot) => slot.time);
    expect(initialSlotTimes).toHaveLength(19);
    expect(initialSlotTimes).toContain('13:30');
    expect(initialSlotTimes).toContain('14:00');
    expect(initialSlotTimes).toContain('14:30');
    expect(initialSlotTimes).toContain('15:00');

    const slot1400 = initialAvailability.slots.find((slot) => slot.time === '14:00');
    expect(slot1400).toBeDefined();

    // 3. Criar agendamento às 14:00 autenticado como CUSTOMER (POST /api/appointments)
    const createMainBookingRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: mainCustomer.authHeader,
      payload: {
        serviceId: comboServiceId,
        startAt: slot1400!.startAt,
        customerName: 'João Silva',
        customerPhone: '(11) 99999-8888',
        customerEmail: 'Joao.Silva@Email.com',
      },
    });

    expect(createMainBookingRes.statusCode).toBe(201);
    const createdBooking = createMainBookingRes.json<AppointmentResponseDto>();

    expect(createdBooking).toMatchObject({
      serviceId: comboServiceId,
      customerId: mainCustomer.id,
      customerName: 'João Silva',
      customerPhone: '11999998888',
      customerEmail: 'joao.silva@email.com',
      startAt: slot1400!.startAt,
      endAt: slot1400!.endAt,
      status: 'SCHEDULED',
      cancelledAt: null,
      service: {
        id: comboServiceId,
        name: 'Combo Corte + Barba',
        durationMinutes: 60,
        priceInCents: 7000,
      },
    });

    // Cria um segundo agendamento válido por outra cliente
    const createSecondBookingRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: secondCustomer.authHeader,
      payload: {
        serviceId: haircutServiceId,
        startAt: '2026-12-22T10:00:00-03:00',
        customerName: 'Mariana Costa',
        customerPhone: '(21) 98888-7777',
        customerEmail: 'mariana@cliente.com',
      },
    });
    expect(createSecondBookingRes.statusCode).toBe(201);
    const secondBooking = createSecondBookingRes.json<AppointmentResponseDto>();

    // Confirma que GET /api/appointments/me de João retorna apenas o agendamento dele
    const myAppointmentsRes = await app.inject({
      method: 'GET',
      url: '/api/appointments/me',
      headers: mainCustomer.authHeader,
    });
    expect(myAppointmentsRes.statusCode).toBe(200);
    expect(myAppointmentsRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      createdBooking.id,
    ]);

    // Confirma que a grade de disponibilidade do Combo (60 min) removeu 13:30, 14:00 e 14:30, preservando 13:00 e 15:00
    const afterBookingAvailabilityRes = await app.inject({
      method: 'GET',
      url: `/api/availability?date=${targetDate}&serviceId=${comboServiceId}`,
    });
    expect(afterBookingAvailabilityRes.statusCode).toBe(200);
    const afterBookingTimes = afterBookingAvailabilityRes
      .json<AvailabilityResponseDto>()
      .slots.map((slot) => slot.time);

    expect(afterBookingTimes).not.toContain('13:30');
    expect(afterBookingTimes).not.toContain('14:00');
    expect(afterBookingTimes).not.toContain('14:30');
    expect(afterBookingTimes).toContain('13:00');
    expect(afterBookingTimes).toContain('15:00');

    // 4. Tentar agendar em conflito dentro da janela ocupada [14:00, 15:00) -> deve rejeitar com 409 Conflict
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: competitorCustomer.authHeader,
      payload: {
        serviceId: haircutServiceId,
        startAt: '2026-12-21T14:30:00-03:00',
        customerName: 'Pedro Concorrente',
        customerPhone: '(11) 97777-6666',
      },
    });

    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json()).toEqual({
      error: {
        code: 'APPOINTMENT_CONFLICT',
        message: 'O horário selecionado não está mais disponível.',
      },
    });

    // 5. Listar agendamentos futuros e validar filtros por data e cliente como EMPLOYEE (GET /api/appointments)
    const allFutureRes = await app.inject({
      method: 'GET',
      url: '/api/appointments',
      headers: employee.authHeader,
    });
    expect(allFutureRes.statusCode).toBe(200);
    expect(allFutureRes.json<AppointmentResponseDto[]>().map((item) => item.id)).toEqual([
      createdBooking.id,
      secondBooking.id,
    ]);

    const filteredByDateAndNameRes = await app.inject({
      method: 'GET',
      url: `/api/appointments?date=${targetDate}&customer=joão`,
      headers: employee.authHeader,
    });
    expect(filteredByDateAndNameRes.statusCode).toBe(200);
    const filteredByNameList = filteredByDateAndNameRes.json<AppointmentResponseDto[]>();
    expect(filteredByNameList).toHaveLength(1);
    expect(filteredByNameList[0]?.id).toBe(createdBooking.id);

    const filteredByPhoneRes = await app.inject({
      method: 'GET',
      url: `/api/appointments?date=${targetDate}&customer=${encodeURIComponent('(11) 99999')}`,
      headers: employee.authHeader,
    });
    expect(filteredByPhoneRes.statusCode).toBe(200);
    expect(filteredByPhoneRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      createdBooking.id,
    ]);

    // 6. Próprio cliente cancela agendamento por telefone + data/hora local (POST /api/appointments/cancel)
    const cancelByLookupRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: mainCustomer.authHeader,
      payload: {
        customerPhone: '(11) 99999-8888',
        date: targetDate,
        time: '14:00',
      },
    });

    expect(cancelByLookupRes.statusCode).toBe(200);
    const cancelledBooking = cancelByLookupRes.json<AppointmentResponseDto>();
    expect(cancelledBooking.id).toBe(createdBooking.id);
    expect(cancelledBooking.status).toBe('CANCELLED');
    expect(cancelledBooking.cancelledAt).toBe(currentNow.toISOString());

    // Garantir que o agendamento cancelado não aparece mais na listagem de futuros naquela data
    const futureOnTargetDateAfterCancelRes = await app.inject({
      method: 'GET',
      url: `/api/appointments?date=${targetDate}`,
      headers: employee.authHeader,
    });
    expect(futureOnTargetDateAfterCancelRes.statusCode).toBe(200);
    expect(futureOnTargetDateAfterCancelRes.json<AppointmentResponseDto[]>()).toEqual([]);

    // 7. Checar que o horário voltou imediatamente a ficar livre (GET /api/availability)
    const restoredAvailabilityRes = await app.inject({
      method: 'GET',
      url: `/api/availability?date=${targetDate}&serviceId=${comboServiceId}`,
    });

    expect(restoredAvailabilityRes.statusCode).toBe(200);
    const restoredAvailability = restoredAvailabilityRes.json<AvailabilityResponseDto>();
    const restoredTimes = restoredAvailability.slots.map((slot) => slot.time);

    expect(restoredTimes).toHaveLength(19);
    expect(restoredTimes).toContain('13:30');
    expect(restoredTimes).toContain('14:00');
    expect(restoredTimes).toContain('14:30');

    // Confirma que um novo cliente consegue agendar exatamente no slot antes bloqueado (14:30) e cancelar por ID
    const rebookAfterCancelRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: competitorCustomer.authHeader,
      payload: {
        serviceId: haircutServiceId,
        startAt: '2026-12-21T14:30:00-03:00',
        customerName: 'Pedro Concorrente',
        customerPhone: '(11) 97777-6666',
      },
    });
    expect(rebookAfterCancelRes.statusCode).toBe(201);
    const rebookedAppointment = rebookAfterCancelRes.json<AppointmentResponseDto>();

    const cancelByIdRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${rebookedAppointment.id}/cancel`,
      headers: competitorCustomer.authHeader,
    });
    expect(cancelByIdRes.statusCode).toBe(200);
    expect(cancelByIdRes.json<AppointmentResponseDto>().status).toBe('CANCELLED');
  });

  it('deve expor documentação OpenAPI 3 completa e descritiva em /docs/json com bearerAuth nas rotas protegidas', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(response.statusCode).toBe(200);
    const spec = response.json<OpenApiDocumentSpec>();

    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.tags.map((tag) => tag.name)).toEqual(
      expect.arrayContaining([
        'Health',
        'Auth',
        'Users',
        'Services',
        'Business Hours',
        'Availability',
        'Appointments',
      ]),
    );

    const expectedOperations: Array<{
      path: string;
      method: string;
      tag: string;
      requiresAuth: boolean;
      expectedStatusCodes: string[];
    }> = [
      {
        path: '/api/services',
        method: 'get',
        tag: 'Services',
        requiresAuth: false,
        expectedStatusCodes: ['200', '400', '401', '403'],
      },
      {
        path: '/api/availability',
        method: 'get',
        tag: 'Availability',
        requiresAuth: false,
        expectedStatusCodes: ['200', '400', '404', '422'],
      },
      {
        path: '/api/appointments',
        method: 'post',
        tag: 'Appointments',
        requiresAuth: true,
        expectedStatusCodes: ['201', '400', '401', '404', '409', '422'],
      },
      {
        path: '/api/appointments/me',
        method: 'get',
        tag: 'Appointments',
        requiresAuth: true,
        expectedStatusCodes: ['200', '400', '401'],
      },
      {
        path: '/api/appointments',
        method: 'get',
        tag: 'Appointments',
        requiresAuth: true,
        expectedStatusCodes: ['200', '400', '401', '403'],
      },
      {
        path: '/api/appointments/{id}/cancel',
        method: 'patch',
        tag: 'Appointments',
        requiresAuth: true,
        expectedStatusCodes: ['200', '400', '401', '403', '404', '409'],
      },
      {
        path: '/api/appointments/cancel',
        method: 'post',
        tag: 'Appointments',
        requiresAuth: true,
        expectedStatusCodes: ['200', '400', '401', '403', '404', '409'],
      },
    ];

    for (const expectedOp of expectedOperations) {
      const operation = spec.paths[expectedOp.path]?.[expectedOp.method];
      expect(operation, `Operação ${expectedOp.method.toUpperCase()} ${expectedOp.path}`).toBeDefined();
      expect(operation?.tags).toContain(expectedOp.tag);
      expect(operation?.summary?.length).toBeGreaterThan(5);
      expect(operation?.description?.length).toBeGreaterThan(15);

      if (expectedOp.requiresAuth) {
        expect(operation?.security).toEqual([{ bearerAuth: [] }]);
      } else {
        expect(operation?.security).toBeUndefined();
      }

      for (const statusCode of expectedOp.expectedStatusCodes) {
        const responseSpec = operation?.responses?.[statusCode];
        expect(
          responseSpec,
          `Status ${statusCode} em ${expectedOp.method.toUpperCase()} ${expectedOp.path}`,
        ).toBeDefined();
        expect(responseSpec?.description).toBeDefined();
        expect(responseSpec?.description).not.toBe('Default Response');
        expect(
          responseSpec?.content?.['application/json']?.schema,
        ).toBeDefined();
      }
    }
  });
});
