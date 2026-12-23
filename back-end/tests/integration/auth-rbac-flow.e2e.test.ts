import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { AppointmentResponseDto } from '../../src/modules/appointments/appointments.types.js';
import type {
  AuthSessionResponseDto,
  UserResponseDto,
} from '../../src/modules/auth/auth.types.js';
import type { BusinessHoursDayInput } from '../../src/modules/business-hours/business-hours.types.js';
import type { ServiceResponseDto } from '../../src/modules/services/services.types.js';
import { zonedDateTimeToUtc } from '../../src/shared/date/time-slot.js';
import {
  createStandardTestRoleActors,
  type StandardTestRoleActors,
} from '../support/auth-test-helper.js';
import {
  createIsolatedSqliteTestDatabase,
  type IsolatedSqliteTestDatabase,
} from '../support/sqlite-test-db.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

function atSaoPaulo(date: string, time: string): Date {
  return zonedDateTimeToUtc(date, time, SAO_PAULO_TZ);
}

interface SeedBusinessHoursDay extends BusinessHoursDayInput {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
}

function createStandardWeekSchedule(): SeedBusinessHoursDay[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: dayOfWeek !== 0,
    openTime: '09:00',
    closeTime: '19:00',
    slotIntervalMinutes: 30,
  }));
}

describe('Fluxo E2E — Matriz RBAC Completa, Ownership, Modo Recepção e Prevenção de IDOR', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;
  let currentNow: Date;
  let actors: StandardTestRoleActors;
  let activeServiceId: string;

  beforeEach(async () => {
    testDb = await createIsolatedSqliteTestDatabase();
    currentNow = atSaoPaulo('2026-12-18', '15:00');

    app = await buildApp({
      logger: false,
      prismaClient: testDb.prisma,
      timeZone: SAO_PAULO_TZ,
      nowProvider: () => currentNow,
    });

    actors = await createStandardTestRoleActors(testDb.prisma, {
      now: currentNow,
    });

    for (const day of createStandardWeekSchedule()) {
      await testDb.prisma.businessHours.create({
        data: day,
      });
    }

    const activeService = await testDb.prisma.service.create({
      data: {
        name: 'Corte Assinatura',
        durationMinutes: 30,
        priceInCents: 5000,
        isActive: true,
      },
    });
    await testDb.prisma.service.create({
      data: {
        name: 'Serviço Arquivado',
        durationMinutes: 45,
        priceInCents: 6000,
        isActive: false,
      },
    });

    activeServiceId = activeService.id;
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('deve manter públicos (sem token) GET /api/health, GET /docs, GET /api/services (ativos), GET /api/availability, POST /api/auth/register e POST /api/auth/login', async () => {
    const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
    expect(healthRes.statusCode).toBe(200);

    const docsUiRes = await app.inject({ method: 'GET', url: '/docs' });
    expect([200, 302]).toContain(docsUiRes.statusCode);

    const docsJsonRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(docsJsonRes.statusCode).toBe(200);

    const publicServicesRes = await app.inject({
      method: 'GET',
      url: '/api/services',
    });
    expect(publicServicesRes.statusCode).toBe(200);
    expect(publicServicesRes.json<ServiceResponseDto[]>()).toHaveLength(1);

    const availabilityRes = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${activeServiceId}`,
    });
    expect(availabilityRes.statusCode).toBe(200);

    const registerRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Visitante Novo',
        email: 'visitante.novo@cliente.com',
        phone: '(11) 98888-1234',
        password: 'SenhaSegura123',
      },
    });
    expect(registerRes.statusCode).toBe(201);
    expect(registerRes.json<AuthSessionResponseDto>().user.role).toBe(
      'CUSTOMER',
    );

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'visitante.novo@cliente.com',
        password: 'SenhaSegura123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
  });

  it('deve validar integralmente a Matriz RBAC (Seção 8.4) para Visitante (401), CUSTOMER (403 em rotas restritas), EMPLOYEE e ADMIN', async () => {
    // 1. GET /api/auth/me -> 401 visitante; 200 CUSTOMER, EMPLOYEE, ADMIN
    expect(
      (await app.inject({ method: 'GET', url: '/api/auth/me' })).statusCode,
    ).toBe(401);

    for (const actor of [actors.customer, actors.employee, actors.admin]) {
      const meRes = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: actor.authHeader,
      });
      expect(meRes.statusCode).toBe(200);
      expect(meRes.json<UserResponseDto>().role).toBe(actor.role);
    }

    // 2. Rotas exclusivas de ADMIN: services (includeInactive + mutações), business-hours e users
    const adminExclusiveChecks: Array<{
      label: string;
      method: 'GET' | 'POST' | 'PUT' | 'PATCH';
      url: string;
      payload?: Record<string, unknown>;
      expectedAdminStatus: number;
    }> = [
      {
        label: 'GET /api/services?includeInactive=true',
        method: 'GET',
        url: '/api/services?includeInactive=true',
        expectedAdminStatus: 200,
      },
      {
        label: 'POST /api/services',
        method: 'POST',
        url: '/api/services',
        payload: {
          name: 'Barba Real',
          durationMinutes: 30,
          priceInCents: 4000,
        },
        expectedAdminStatus: 201,
      },
      {
        label: 'PATCH /api/services/:id',
        method: 'PATCH',
        url: `/api/services/${activeServiceId}`,
        payload: { priceInCents: 5500 },
        expectedAdminStatus: 200,
      },
      {
        label: 'PATCH /api/services/:id/deactivate',
        method: 'PATCH',
        url: `/api/services/${activeServiceId}/deactivate`,
        expectedAdminStatus: 200,
      },
      {
        label: 'PATCH /api/services/:id/activate',
        method: 'PATCH',
        url: `/api/services/${activeServiceId}/activate`,
        expectedAdminStatus: 200,
      },
      {
        label: 'GET /api/business-hours',
        method: 'GET',
        url: '/api/business-hours',
        expectedAdminStatus: 200,
      },
      {
        label: 'PUT /api/business-hours',
        method: 'PUT',
        url: '/api/business-hours',
        payload: { days: createStandardWeekSchedule() },
        expectedAdminStatus: 200,
      },
      {
        label: 'GET /api/users',
        method: 'GET',
        url: '/api/users',
        expectedAdminStatus: 200,
      },
      {
        label: 'POST /api/users',
        method: 'POST',
        url: '/api/users',
        payload: {
          name: 'Novo Barbeiro',
          email: 'novo.barbeiro@barbeariab7.local',
          phone: '(11) 97777-8888',
          password: 'SenhaInicial123',
          role: 'EMPLOYEE',
        },
        expectedAdminStatus: 201,
      },
      {
        label: 'PATCH /api/users/:id',
        method: 'PATCH',
        url: `/api/users/${actors.employee.id}`,
        payload: { name: 'Funcionário Atualizado' },
        expectedAdminStatus: 200,
      },
      {
        label: 'PATCH /api/users/:id/deactivate',
        method: 'PATCH',
        url: `/api/users/${actors.otherCustomer.id}/deactivate`,
        expectedAdminStatus: 200,
      },
      {
        label: 'PATCH /api/users/:id/activate',
        method: 'PATCH',
        url: `/api/users/${actors.otherCustomer.id}/activate`,
        expectedAdminStatus: 200,
      },
    ];

    for (const check of adminExclusiveChecks) {
      const visitorRes = await app.inject({
        method: check.method,
        url: check.url,
        payload: check.payload,
      });
      expect(visitorRes.statusCode, `Visitante em ${check.label}`).toBe(401);

      const customerRes = await app.inject({
        method: check.method,
        url: check.url,
        headers: actors.customer.authHeader,
        payload: check.payload,
      });
      expect(customerRes.statusCode, `CUSTOMER em ${check.label}`).toBe(403);

      const employeeRes = await app.inject({
        method: check.method,
        url: check.url,
        headers: actors.employee.authHeader,
        payload: check.payload,
      });
      expect(employeeRes.statusCode, `EMPLOYEE em ${check.label}`).toBe(403);

      const adminRes = await app.inject({
        method: check.method,
        url: check.url,
        headers: actors.admin.authHeader,
        payload: check.payload,
      });
      expect(adminRes.statusCode, `ADMIN em ${check.label}`).toBe(
        check.expectedAdminStatus,
      );
    }

    // 3. GET /api/appointments (geral) -> 401 visitante, 403 CUSTOMER, 200 EMPLOYEE, 200 ADMIN
    expect(
      (await app.inject({ method: 'GET', url: '/api/appointments' }))
        .statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/appointments',
          headers: actors.customer.authHeader,
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/appointments',
          headers: actors.employee.authHeader,
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/appointments',
          headers: actors.admin.authHeader,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('deve vincular customerId para CUSTOMER, gravar customerId = null em modo recepção (EMPLOYEE/ADMIN), conciliar GET /api/appointments/me e bloquear IDOR (403)', async () => {
    // 1. CUSTOMER agenda tentando injetar outro customerId no body -> back-end ignora e fixa customerId = actors.customer.id
    const customerBookingRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: activeServiceId,
        startAt: '2026-12-21T09:00:00-03:00',
        customerId: actors.otherCustomer.id,
        customerName: actors.customer.name,
        customerPhone: actors.customer.phone,
        customerEmail: actors.customer.email,
      },
    });
    expect(customerBookingRes.statusCode).toBe(201);
    const customerBooking = customerBookingRes.json<AppointmentResponseDto>();
    expect(customerBooking.customerId).toBe(actors.customer.id);

    // 2. EMPLOYEE agenda em modo recepção informando o telefone de actors.customer -> customerId = null, mas pertence a actors.customer via telefone!
    const receptionForCustomerRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: activeServiceId,
        startAt: '2026-12-22T11:00:00-03:00',
        customerName: 'Cliente Principal (Balcão)',
        customerPhone: '(11) 99999-0003',
      },
    });
    expect(receptionForCustomerRes.statusCode).toBe(201);
    const receptionForCustomer =
      receptionForCustomerRes.json<AppointmentResponseDto>();
    expect(receptionForCustomer.customerId).toBeNull();

    // 3. ADMIN agenda em modo recepção para terceiro sem conta (telefone distinto) -> customerId = null
    const receptionWalkInRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.admin.authHeader,
      payload: {
        serviceId: activeServiceId,
        startAt: '2026-12-21T10:30:00-03:00',
        customerName: 'Visitante Avulso',
        customerPhone: '(11) 95555-1212',
      },
    });
    expect(receptionWalkInRes.statusCode).toBe(201);
    const receptionWalkIn = receptionWalkInRes.json<AppointmentResponseDto>();
    expect(receptionWalkIn.customerId).toBeNull();

    // 4. Outro CUSTOMER agenda horário próprio -> customerId = actors.otherCustomer.id
    const otherCustomerBookingRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.otherCustomer.authHeader,
      payload: {
        serviceId: activeServiceId,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: actors.otherCustomer.name,
        customerPhone: actors.otherCustomer.phone,
      },
    });
    expect(otherCustomerBookingRes.statusCode).toBe(201);
    const otherCustomerBooking =
      otherCustomerBookingRes.json<AppointmentResponseDto>();
    expect(otherCustomerBooking.customerId).toBe(actors.otherCustomer.id);

    // 5. GET /api/appointments/me para actors.customer retorna customerBooking e receptionForCustomer em startAt ASC
    const meActiveRes = await app.inject({
      method: 'GET',
      url: '/api/appointments/me',
      headers: actors.customer.authHeader,
    });
    expect(meActiveRes.statusCode).toBe(200);
    expect(meActiveRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      customerBooking.id,
      receptionForCustomer.id,
    ]);

    // 6. Bloqueio Anti-IDOR: actors.customer NÃO pode cancelar agendamento de actors.otherCustomer nem do walk-in de terceiro
    const idorCancelOtherById = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${otherCustomerBooking.id}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(idorCancelOtherById.statusCode).toBe(403);
    expect(idorCancelOtherById.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    const idorCancelOtherByLookup = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.customer.authHeader,
      payload: {
        customerPhone: actors.otherCustomer.phone,
        date: '2026-12-21',
        time: '14:00',
      },
    });
    expect(idorCancelOtherByLookup.statusCode).toBe(403);
    expect(idorCancelOtherByLookup.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    const idorCancelWalkInById = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${receptionWalkIn.id}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(idorCancelWalkInById.statusCode).toBe(403);

    const idorCancelWalkInByLookup = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.customer.authHeader,
      payload: {
        customerPhone: '(11) 95555-1212',
        date: '2026-12-21',
        time: '10:30',
      },
    });
    expect(idorCancelWalkInByLookup.statusCode).toBe(403);

    // Confirma no banco que os agendamentos alheios permanecem SCHEDULED
    const untouchedOther = await testDb.prisma.appointment.findUnique({
      where: { id: otherCustomerBooking.id },
    });
    expect(untouchedOther?.status).toBe('SCHEDULED');

    // 7. actors.customer consegue cancelar o agendamento feito na recepção com seu telefone (via ownership customerId === null && phone === user.phone)
    const cancelOwnReceptionRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${receptionForCustomer.id}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(cancelOwnReceptionRes.statusCode).toBe(200);
    expect(cancelOwnReceptionRes.json<AppointmentResponseDto>().status).toBe(
      'CANCELLED',
    );

    // 8. EMPLOYEE e ADMIN conseguem cancelar agendamentos de terceiros normalmente
    const employeeCancelsOtherRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${otherCustomerBooking.id}/cancel`,
      headers: actors.employee.authHeader,
    });
    expect(employeeCancelsOtherRes.statusCode).toBe(200);

    const adminCancelsWalkInRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.admin.authHeader,
      payload: {
        customerPhone: '(11) 95555-1212',
        date: '2026-12-21',
        time: '10:30',
      },
    });
    expect(adminCancelsWalkInRes.statusCode).toBe(200);

    // 9. Avança o relógio para depois de 21/12 09:00 e verifica ?includeHistory=true em startAt DESC
    currentNow = atSaoPaulo('2026-12-21', '12:00');

    const meDefaultAfterTimeAdvance = await app.inject({
      method: 'GET',
      url: '/api/appointments/me',
      headers: actors.customer.authHeader,
    });
    expect(meDefaultAfterTimeAdvance.statusCode).toBe(200);
    expect(meDefaultAfterTimeAdvance.json<AppointmentResponseDto[]>()).toEqual(
      [],
    );

    const meWithHistory = await app.inject({
      method: 'GET',
      url: '/api/appointments/me?includeHistory=true',
      headers: actors.customer.authHeader,
    });
    expect(meWithHistory.statusCode).toBe(200);
    expect(
      meWithHistory.json<AppointmentResponseDto[]>().map((a) => a.id),
    ).toEqual([receptionForCustomer.id, customerBooking.id]);
  });
});
