import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/infra/http/app.js';
import type { AppointmentResponseDto } from '../../src/modules/appointments/appointments.types.js';
import type { AvailabilityResponseDto } from '../../src/modules/availability/availability.types.js';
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

describe('Rotas HTTP — Módulo de Agendamentos (/api/appointments)', () => {
  let testDb: IsolatedSqliteTestDatabase;
  let app: FastifyInstance;
  let currentNow: Date;
  let service30Id: string;
  let service60Id: string;
  let actors: StandardTestRoleActors;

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

    // Expediente padrão: Dom fechado, Seg..Sáb 09:00–19:00, grade 30 min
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

    const service30 = await testDb.prisma.service.create({
      data: {
        name: 'Corte Tradicional',
        durationMinutes: 30,
        priceInCents: 4500,
        isActive: true,
      },
    });

    const service60 = await testDb.prisma.service.create({
      data: {
        name: 'Combo Corte + Barba',
        durationMinutes: 60,
        priceInCents: 8000,
        isActive: true,
      },
    });

    service30Id = service30.id;
    service60Id = service60.id;
  });

  afterEach(async () => {
    await app.close();
    await testDb.cleanup();
  });

  it('POST /api/appointments deve exigir autenticação, gravar customerId = user.id para CUSTOMER e customerId = null em modo recepção (EMPLOYEE/ADMIN)', async () => {
    const unauthenticatedRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      payload: {
        serviceId: service60Id,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: 'Visitante',
        customerPhone: '(11) 99999-8888',
      },
    });
    expect(unauthenticatedRes.statusCode).toBe(401);

    const customerRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service60Id,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: 'João Silva',
        customerPhone: '(11) 99999-8888',
        customerEmail: 'joao@email.com',
      },
    });

    expect(customerRes.statusCode).toBe(201);
    const body = customerRes.json<AppointmentResponseDto>();

    expect(body).toMatchObject({
      serviceId: service60Id,
      customerId: actors.customer.id,
      customerName: 'João Silva',
      customerPhone: '11999998888',
      customerEmail: 'joao@email.com',
      startAt: '2026-12-21T17:00:00.000Z',
      endAt: '2026-12-21T18:00:00.000Z',
      status: 'SCHEDULED',
      cancelledAt: null,
      service: {
        id: service60Id,
        name: 'Combo Corte + Barba',
        durationMinutes: 60,
        priceInCents: 8000,
      },
    });

    const savedInDb = await testDb.prisma.appointment.findUnique({
      where: { id: body.id },
    });
    expect(savedInDb?.customerPhone).toBe('11999998888');
    expect(savedInDb?.customerId).toBe(actors.customer.id);

    // Agendamento em modo recepção por EMPLOYEE -> customerId = null
    const receptionEmployeeRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T15:00:00-03:00',
        customerName: 'Cliente Balcão',
        customerPhone: '(11) 97777-1111',
      },
    });
    expect(receptionEmployeeRes.statusCode).toBe(201);
    expect(receptionEmployeeRes.json<AppointmentResponseDto>().customerId).toBeNull();
  });

  it('POST /api/appointments deve retornar 409 em sobreposição e permitir agendamentos contíguos', async () => {
    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service60Id,
        startAt: '2026-12-21T10:00:00-03:00', // 10:00 às 11:00
        customerName: 'Cliente 01',
        customerPhone: '(11) 98888-1111',
      },
    });
    expect(firstRes.statusCode).toBe(201);

    // Tentativa sobreposta às 10:30 (10:30 às 11:00) -> 409
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.otherCustomer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T10:30:00-03:00',
        customerName: 'Cliente Conflito',
        customerPhone: '(11) 98888-2222',
      },
    });

    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json()).toEqual({
      error: {
        code: 'APPOINTMENT_CONFLICT',
        message: 'O horário selecionado não está mais disponível.',
      },
    });

    // Agendamento contíguo iniciando exatamente às 11:00 -> 201
    const contiguousRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.otherCustomer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T11:00:00-03:00',
        customerName: 'Cliente Contíguo',
        customerPhone: '(11) 98888-3333',
      },
    });

    expect(contiguousRes.statusCode).toBe(201);
  });

  it('POST /api/appointments deve retornar 422 para horário fora de expediente (dia fechado, antes de abrir e após fechar)', async () => {
    // Domingo (2026-12-20) fechado
    const closedDayRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-20T10:00:00-03:00',
        customerName: 'Cliente Domingo',
        customerPhone: '11988884444',
      },
    });
    expect(closedDayRes.statusCode).toBe(422);
    expect(closedDayRes.json()).toMatchObject({
      error: { code: 'OUTSIDE_BUSINESS_HOURS' },
    });

    // Segunda antes das 09:00
    const beforeOpenRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T08:30:00-03:00',
        customerName: 'Cliente Cedo',
        customerPhone: '11988884444',
      },
    });
    expect(beforeOpenRes.statusCode).toBe(422);
    expect(beforeOpenRes.json()).toMatchObject({
      error: { code: 'OUTSIDE_BUSINESS_HOURS' },
    });

    // Segunda às 18:30 com serviço de 60 min (terminaria 19:30 > 19:00)
    const exceedsCloseRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service60Id,
        startAt: '2026-12-21T18:30:00-03:00',
        customerName: 'Cliente Tarde',
        customerPhone: '11988884444',
      },
    });
    expect(exceedsCloseRes.statusCode).toBe(422);
    expect(exceedsCloseRes.json()).toMatchObject({
      error: { code: 'OUTSIDE_BUSINESS_HOURS' },
    });
  });

  it('POST /api/appointments deve retornar 422 para horário passado, 422 para serviço inativo e 404 para serviço inexistente', async () => {
    const pastRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-18T14:00:00-03:00', // currentNow = 15:00
        customerName: 'Cliente Passado',
        customerPhone: '11977771111',
      },
    });
    expect(pastRes.statusCode).toBe(422);
    expect(pastRes.json()).toMatchObject({
      error: { code: 'APPOINTMENT_IN_PAST' },
    });

    const inactiveService = await testDb.prisma.service.create({
      data: {
        name: 'Serviço Desativado',
        durationMinutes: 30,
        priceInCents: 3000,
        isActive: false,
      },
    });

    const inactiveRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: inactiveService.id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Cliente Serviço Inativo',
        customerPhone: '11977772222',
      },
    });
    expect(inactiveRes.statusCode).toBe(422);
    expect(inactiveRes.json()).toMatchObject({
      error: { code: 'SERVICE_INACTIVE' },
    });

    const notFoundRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: randomUUID(),
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Cliente Serviço Inexistente',
        customerPhone: '11977773333',
      },
    });
    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toMatchObject({
      error: { code: 'SERVICE_NOT_FOUND' },
    });
  });

  it('GET /api/appointments deve exigir EMPLOYEE ou ADMIN (403 para CUSTOMER) e listar futuros SCHEDULED com filtros', async () => {
    const customerForbiddenRes = await app.inject({
      method: 'GET',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
    });
    expect(customerForbiddenRes.statusCode).toBe(403);
    expect(customerForbiddenRes.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    // Agendamento no passado (inserido direto no banco para simular histórico já ocorrido)
    await testDb.prisma.appointment.create({
      data: {
        serviceId: service30Id,
        customerName: 'Histórico Antigo',
        customerPhone: '11911110000',
        startAt: atSaoPaulo('2026-12-18', '10:00'),
        endAt: atSaoPaulo('2026-12-18', '10:30'),
        status: 'SCHEDULED',
      },
    });

    // Agendamento futuro 1 (mais distante: 22/12 às 16:00)
    const createFar = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service60Id,
        startAt: '2026-12-22T16:00:00-03:00',
        customerName: 'Fernanda Lima',
        customerPhone: '(21) 99876-5432',
        customerEmail: 'fernanda.lima@email.com',
      },
    });
    const farAppt = createFar.json<AppointmentResponseDto>();

    // Agendamento futuro 2 (mais próximo: 21/12 às 09:30)
    const createNear = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T09:30:00-03:00',
        customerName: 'Gabriel Almeida',
        customerPhone: '(11) 91234-5678',
        customerEmail: 'gabriel@cliente.com',
      },
    });
    const nearAppt = createNear.json<AppointmentResponseDto>();

    // Agendamento futuro 3 na mesma data 21/12 às 11:00
    const createMid = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T11:00:00-03:00',
        customerName: 'Fernanda Rocha',
        customerPhone: '(11) 93333-4444',
      },
    });
    const midAppt = createMid.json<AppointmentResponseDto>();

    // Agendamento futuro cancelado (não deve aparecer)
    const createCancelled = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T13:00:00-03:00',
        customerName: 'Roberto Cancelado',
        customerPhone: '(11) 96666-7777',
      },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${createCancelled.json<AppointmentResponseDto>().id}/cancel`,
      headers: actors.employee.authHeader,
    });

    // 1. Sem filtros (como EMPLOYEE): apenas futuros SCHEDULED em ordem startAt ASC
    const allRes = await app.inject({
      method: 'GET',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
    });
    expect(allRes.statusCode).toBe(200);
    expect(allRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      nearAppt.id,
      midAppt.id,
      farAppt.id,
    ]);

    // 2. Filtro ?date=2026-12-21 (como ADMIN)
    const byDateRes = await app.inject({
      method: 'GET',
      url: '/api/appointments?date=2026-12-21',
      headers: actors.admin.authHeader,
    });
    expect(byDateRes.statusCode).toBe(200);
    expect(byDateRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      nearAppt.id,
      midAppt.id,
    ]);

    // 3. Filtro ?customer= por nome, e-mail e telefone
    const byNameRes = await app.inject({
      method: 'GET',
      url: '/api/appointments?customer=FERNANDA',
      headers: actors.employee.authHeader,
    });
    expect(byNameRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      midAppt.id,
      farAppt.id,
    ]);

    const byEmailRes = await app.inject({
      method: 'GET',
      url: '/api/appointments?customer=gabriel@cliente',
      headers: actors.employee.authHeader,
    });
    expect(byEmailRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      nearAppt.id,
    ]);

    const byPhoneRes = await app.inject({
      method: 'GET',
      url: `/api/appointments?customer=${encodeURIComponent('(21) 99876')}`,
      headers: actors.employee.authHeader,
    });
    expect(byPhoneRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      farAppt.id,
    ]);

    // 4. Filtro combinado ?date=2026-12-21&customer=fernanda
    const combinedRes = await app.inject({
      method: 'GET',
      url: '/api/appointments?date=2026-12-21&customer=fernanda',
      headers: actors.employee.authHeader,
    });
    expect(combinedRes.statusCode).toBe(200);
    expect(combinedRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      midAppt.id,
    ]);
  });

  it('GET /api/appointments/me deve retornar apenas agendamentos próprios (customerId ou recepção com mesmo telefone) e suportar ?includeHistory=true', async () => {
    const pastOwned = await testDb.prisma.appointment.create({
      data: {
        serviceId: service30Id,
        customerId: actors.customer.id,
        customerName: actors.customer.name,
        customerPhone: actors.customer.phone,
        startAt: atSaoPaulo('2026-12-18', '10:00'),
        endAt: atSaoPaulo('2026-12-18', '10:30'),
        status: 'SCHEDULED',
      },
    });

    const receptionMatchingPhoneRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.employee.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-22T15:00:00-03:00',
        customerName: 'Cliente Agendado na Recepção',
        customerPhone: actors.customer.phone,
      },
    });
    const receptionOwned = receptionMatchingPhoneRes.json<AppointmentResponseDto>();

    const directOwnedRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T09:30:00-03:00',
        customerName: actors.customer.name,
        customerPhone: '(11) 98888-0000',
      },
    });
    const directOwned = directOwnedRes.json<AppointmentResponseDto>();

    const cancelledOwnedRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T11:00:00-03:00',
        customerName: actors.customer.name,
        customerPhone: actors.customer.phone,
      },
    });
    const cancelledOwned = cancelledOwnedRes.json<AppointmentResponseDto>();
    await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${cancelledOwned.id}/cancel`,
      headers: actors.customer.authHeader,
    });

    // Agendamento de outro cliente não deve vazar
    await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.otherCustomer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: actors.otherCustomer.name,
        customerPhone: actors.otherCustomer.phone,
      },
    });

    const activeMineRes = await app.inject({
      method: 'GET',
      url: '/api/appointments/me',
      headers: actors.customer.authHeader,
    });
    expect(activeMineRes.statusCode).toBe(200);
    expect(activeMineRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      directOwned.id,
      receptionOwned.id,
    ]);

    const historyMineRes = await app.inject({
      method: 'GET',
      url: '/api/appointments/me?includeHistory=true',
      headers: actors.customer.authHeader,
    });
    expect(historyMineRes.statusCode).toBe(200);
    expect(historyMineRes.json<AppointmentResponseDto[]>().map((a) => a.id)).toEqual([
      receptionOwned.id,
      cancelledOwned.id,
      directOwned.id,
      pastOwned.id,
    ]);
  });

  it('PATCH /api/appointments/:id/cancel e POST /api/appointments/cancel devem liberar imediatamente o slot, permitir cancelamento próprio/equipe e bloquear IDOR (403)', async () => {
    // Reduz expediente de Segunda (dayOfWeek = 1) para 09:00–11:00 para checagem direta da grade
    await testDb.prisma.businessHours.update({
      where: { dayOfWeek: 1 },
      data: {
        openTime: '09:00',
        closeTime: '11:00',
        slotIntervalMinutes: 30,
      },
    });

    // Disponibilidade inicial para serviço de 30m (pública, sem token): 09:00, 09:30, 10:00, 10:30
    const initialAvail = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${service30Id}`,
    });
    expect(
      initialAvail.json<AvailabilityResponseDto>().slots.map((s) => s.time),
    ).toEqual(['09:00', '09:30', '10:00', '10:30']);

    // Cria 2 agendamentos de actors.customer: 09:30 e 10:00
    const create0930 = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T09:30:00-03:00',
        customerName: 'Marcos Paulo',
        customerPhone: actors.customer.phone,
      },
    });
    const appt0930 = create0930.json<AppointmentResponseDto>();

    await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Marcos Paulo',
        customerPhone: actors.customer.phone,
      },
    });

    // Tentativa de IDOR por outro CUSTOMER -> 403 FORBIDDEN tanto por ID quanto por lookup
    const idorByIdRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${appt0930.id}/cancel`,
      headers: actors.otherCustomer.authHeader,
    });
    expect(idorByIdRes.statusCode).toBe(403);
    expect(idorByIdRes.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    const idorByLookupRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.otherCustomer.authHeader,
      payload: {
        customerPhone: actors.customer.phone,
        date: '2026-12-21',
        time: '10:00',
      },
    });
    expect(idorByLookupRes.statusCode).toBe(403);
    expect(idorByLookupRes.json()).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });

    // Verifica que 09:30 e 10:00 continuam ocupados após tentativas bloqueadas
    const occupiedAvail = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${service30Id}`,
    });
    expect(
      occupiedAvail.json<AvailabilityResponseDto>().slots.map((s) => s.time),
    ).toEqual(['09:00', '10:30']);

    // 1. Próprio cliente cancela 09:30 por ID (PATCH /api/appointments/:id/cancel)
    const cancelByIdRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${appt0930.id}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(cancelByIdRes.statusCode).toBe(200);
    expect(cancelByIdRes.json<AppointmentResponseDto>()).toMatchObject({
      id: appt0930.id,
      status: 'CANCELLED',
      cancelledAt: currentNow.toISOString(),
    });

    // 409 ao tentar cancelar novamente por ID e 404 para ID inexistente
    const duplicateCancelByIdRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${appt0930.id}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(duplicateCancelByIdRes.statusCode).toBe(409);

    const unknownIdCancelRes = await app.inject({
      method: 'PATCH',
      url: `/api/appointments/${randomUUID()}/cancel`,
      headers: actors.customer.authHeader,
    });
    expect(unknownIdCancelRes.statusCode).toBe(404);

    // 2. Próprio cliente cancela 10:00 por telefone + date + time (POST /api/appointments/cancel)
    const cancelByDateTimeRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.customer.authHeader,
      payload: {
        customerPhone: actors.customer.phone,
        date: '2026-12-21',
        time: '10:00',
      },
    });
    expect(cancelByDateTimeRes.statusCode).toBe(200);
    expect(cancelByDateTimeRes.json<AppointmentResponseDto>().status).toBe('CANCELLED');

    // Confirma que ambos os slots (09:30 e 10:00) voltaram a ficar disponíveis em GET /api/availability
    const restoredAvail = await app.inject({
      method: 'GET',
      url: `/api/availability?date=2026-12-21&serviceId=${service30Id}`,
    });
    expect(
      restoredAvail.json<AvailabilityResponseDto>().slots.map((s) => s.time),
    ).toEqual(['09:00', '09:30', '10:00', '10:30']);

    // Reagenda às 10:00 por outro cliente e cancela como EMPLOYEE usando { customerPhone, startAt }
    const rebookRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.otherCustomer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Novo Cliente',
        customerPhone: '(11) 95555-9999',
      },
    });
    expect(rebookRes.statusCode).toBe(201);

    const cancelByStartAtRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.employee.authHeader,
      payload: {
        customerPhone: '(11) 95555-9999',
        startAt: '2026-12-21T10:00:00-03:00',
      },
    });
    expect(cancelByStartAtRes.statusCode).toBe(200);
    expect(cancelByStartAtRes.json<AppointmentResponseDto>().status).toBe('CANCELLED');

    // 404 quando telefone + horário não corresponder a nenhum agendamento
    const notFoundLookupRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.employee.authHeader,
      payload: {
        customerPhone: '11900000000',
        date: '2026-12-21',
        time: '10:00',
      },
    });
    expect(notFoundLookupRes.statusCode).toBe(404);
  });

  it('deve validar entradas inválidas com 400 VALIDATION_ERROR e expor rotas de Appointments com bearerAuth em /docs/json', async () => {
    const invalidPhoneRes = await app.inject({
      method: 'POST',
      url: '/api/appointments',
      headers: actors.customer.authHeader,
      payload: {
        serviceId: service30Id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'João',
        customerPhone: '12345',
      },
    });
    expect(invalidPhoneRes.statusCode).toBe(400);
    expect(invalidPhoneRes.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });

    const invalidCancelPayloadRes = await app.inject({
      method: 'POST',
      url: '/api/appointments/cancel',
      headers: actors.customer.authHeader,
      payload: {
        customerPhone: '11999998888',
        date: '2026-12-21',
      },
    });
    expect(invalidCancelPayloadRes.statusCode).toBe(400);
    expect(invalidCancelPayloadRes.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });

    const openApiRes = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });
    expect(openApiRes.statusCode).toBe(200);

    const spec = openApiRes.json<{
      paths: Record<
        string,
        Record<
          string,
          { tags?: string[]; security?: Array<Record<string, unknown>> }
        >
      >;
    }>();

    expect(spec.paths['/api/appointments']?.['post']?.tags).toContain('Appointments');
    expect(spec.paths['/api/appointments']?.['post']?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/appointments/me']?.['get']?.tags).toContain(
      'Appointments',
    );
    expect(spec.paths['/api/appointments/me']?.['get']?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/appointments']?.['get']?.tags).toContain('Appointments');
    expect(spec.paths['/api/appointments']?.['get']?.security).toEqual([
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/appointments/{id}/cancel']?.['patch']?.tags).toContain(
      'Appointments',
    );
    expect(
      spec.paths['/api/appointments/{id}/cancel']?.['patch']?.security,
    ).toEqual([{ bearerAuth: [] }]);
    expect(spec.paths['/api/appointments/cancel']?.['post']?.tags).toContain(
      'Appointments',
    );
    expect(spec.paths['/api/appointments/cancel']?.['post']?.security).toEqual([
      { bearerAuth: [] },
    ]);
  });
});
