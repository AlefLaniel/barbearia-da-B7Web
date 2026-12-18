import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { zonedDateTimeToUtc } from '../../shared/date/time-slot.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { BusinessHoursRecord } from '../business-hours/business-hours.types.js';
import type { ServiceRecord } from '../services/services.types.js';
import { AppointmentsService } from './appointments.service.js';
import {
  APPOINTMENT_STATUS,
  type AppointmentRecord,
  type AppointmentsRepository,
  type AppointmentTransactionContext,
  type CreateAppointmentData,
  type FindFutureScheduledAppointmentsParams,
} from './appointments.types.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

function atSaoPaulo(date: string, time: string): Date {
  return zonedDateTimeToUtc(date, time, SAO_PAULO_TZ);
}

class InMemoryAppointmentsRepository implements AppointmentsRepository {
  public services = new Map<string, ServiceRecord>();
  public businessHours = new Map<number, BusinessHoursRecord>();
  public appointments: AppointmentRecord[] = [];
  public transactionCount = 0;

  public async executeInTransaction<T>(
    work: (context: AppointmentTransactionContext) => Promise<T>,
  ): Promise<T> {
    this.transactionCount += 1;

    const context: AppointmentTransactionContext = {
      findServiceById: async (id) => this.services.get(id) ?? null,
      findBusinessHoursByDayOfWeek: async (dayOfWeek) =>
        this.businessHours.get(dayOfWeek) ?? null,
      findScheduledIntervalsInRange: async (range) =>
        this.appointments
          .filter(
            (item) =>
              item.status === APPOINTMENT_STATUS.SCHEDULED &&
              item.startAt.getTime() < range.endAt.getTime() &&
              item.endAt.getTime() > range.startAt.getTime(),
          )
          .map((item) => ({ startAt: item.startAt, endAt: item.endAt })),
      createAppointment: async (data: CreateAppointmentData) => {
        const service = this.services.get(data.serviceId);
        if (!service) {
          throw new Error('Serviço ausente no fake repository.');
        }

        const record: AppointmentRecord = {
          id: randomUUID(),
          serviceId: data.serviceId,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerEmail: data.customerEmail,
          startAt: data.startAt,
          endAt: data.endAt,
          status: APPOINTMENT_STATUS.SCHEDULED,
          createdAt: new Date('2026-12-18T18:00:00.000Z'),
          cancelledAt: null,
          service: {
            id: service.id,
            name: service.name,
            durationMinutes: service.durationMinutes,
            priceInCents: service.priceInCents,
          },
        };

        this.appointments.push(record);
        return record;
      },
    };

    return work(context);
  }

  public async findFutureScheduled(
    params: FindFutureScheduledAppointmentsParams,
  ): Promise<AppointmentRecord[]> {
    return this.appointments
      .filter((item) => {
        if (item.status !== APPOINTMENT_STATUS.SCHEDULED) {
          return false;
        }
        if (item.startAt.getTime() < params.startFrom.getTime()) {
          return false;
        }
        if (
          params.startBefore !== undefined &&
          item.startAt.getTime() >= params.startBefore.getTime()
        ) {
          return false;
        }
        return true;
      })
      .sort((first, second) => first.startAt.getTime() - second.startAt.getTime());
  }

  public async findById(id: string): Promise<AppointmentRecord | null> {
    return this.appointments.find((item) => item.id === id) ?? null;
  }

  public async findByPhoneAndStartAt(
    customerPhone: string,
    startAt: Date,
  ): Promise<AppointmentRecord[]> {
    return this.appointments.filter(
      (item) =>
        item.customerPhone === customerPhone &&
        item.startAt.getTime() === startAt.getTime(),
    );
  }

  public async markAsCancelled(
    id: string,
    cancelledAt: Date,
  ): Promise<AppointmentRecord> {
    const index = this.appointments.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new Error('Agendamento ausente no fake repository.');
    }

    const updated: AppointmentRecord = {
      ...this.appointments[index]!,
      status: APPOINTMENT_STATUS.CANCELLED,
      cancelledAt,
    };

    this.appointments[index] = updated;
    return updated;
  }
}

describe('AppointmentsService (Unit)', () => {
  let repository: InMemoryAppointmentsRepository;
  let service: AppointmentsService;
  let currentNow: Date;
  let haircutService: ServiceRecord;

  beforeEach(() => {
    repository = new InMemoryAppointmentsRepository();
    currentNow = atSaoPaulo('2026-12-18', '15:00');

    service = new AppointmentsService(repository, {
      timeZone: SAO_PAULO_TZ,
      nowProvider: () => currentNow,
    });

    haircutService = {
      id: randomUUID(),
      name: 'Corte Clássico',
      durationMinutes: 45,
      priceInCents: 5000,
      description: 'Corte social ou degradê',
      isActive: true,
      createdAt: new Date('2026-12-01T12:00:00.000Z'),
      updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    };
    repository.services.set(haircutService.id, haircutService);

    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
      repository.businessHours.set(dayOfWeek, {
        id: randomUUID(),
        dayOfWeek,
        isOpen: dayOfWeek !== 0,
        openTime: '09:00',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
        updatedAt: new Date('2026-12-01T12:00:00.000Z'),
      });
    }
  });

  it('deve criar agendamento em transação calculando endAt e normalizando telefone e e-mail', async () => {
    const created = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T14:00:00-03:00',
      customerName: '  João da Silva  ',
      customerPhone: '(11) 99888-7766',
      customerEmail: '  JOAO@Email.com ',
    });

    expect(repository.transactionCount).toBe(1);
    expect(created.status).toBe('SCHEDULED');
    expect(created.customerName).toBe('João da Silva');
    expect(created.customerPhone).toBe('11998887766');
    expect(created.customerEmail).toBe('joao@email.com');
    expect(created.startAt.toISOString()).toBe('2026-12-21T17:00:00.000Z');
    expect(created.endAt.toISOString()).toBe('2026-12-21T17:45:00.000Z');
    expect(created.service.durationMinutes).toBe(45);
  });

  it('deve permitir agendamentos contíguos sem conflito ([14:00, 14:45) e [14:45, 15:30))', async () => {
    await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T14:00:00-03:00',
      customerName: 'Cliente 1',
      customerPhone: '11999990001',
    });

    const second = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T14:45:00-03:00',
      customerName: 'Cliente 2',
      customerPhone: '11999990002',
    });

    expect(second.startAt).toEqual(atSaoPaulo('2026-12-21', '14:45'));
    expect(second.endAt).toEqual(atSaoPaulo('2026-12-21', '15:30'));
  });

  it('deve rejeitar com 404 SERVICE_NOT_FOUND e 422 SERVICE_INACTIVE quando aplicável', async () => {
    await expect(
      service.createAppointment({
        serviceId: randomUUID(),
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Carlos',
        customerPhone: '11999991111',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'SERVICE_NOT_FOUND',
    });

    const inactiveService: ServiceRecord = {
      ...haircutService,
      id: randomUUID(),
      isActive: false,
    };
    repository.services.set(inactiveService.id, inactiveService);

    await expect(
      service.createAppointment({
        serviceId: inactiveService.id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Carlos',
        customerPhone: '11999991111',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'SERVICE_INACTIVE',
    });
  });

  it('deve rejeitar agendamento no passado ou no instante exato de agora com 422 APPOINTMENT_IN_PAST', async () => {
    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-18T14:30:00-03:00',
        customerName: 'Pedro',
        customerPhone: '11999992222',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'APPOINTMENT_IN_PAST',
    });

    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-18T15:00:00-03:00',
        customerName: 'Pedro',
        customerPhone: '11999992222',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'APPOINTMENT_IN_PAST',
    });
  });

  it('deve rejeitar agendamento fora do expediente (dia fechado, antes de abrir ou ultrapassando fechamento) com 422', async () => {
    // Domingo (2026-12-20) é fechado
    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-20T10:00:00-03:00',
        customerName: 'Lucas',
        customerPhone: '11999993333',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });

    // Segunda antes de abrir (08:30 < 09:00)
    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-21T08:30:00-03:00',
        customerName: 'Lucas',
        customerPhone: '11999993333',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });

    // Segunda 18:30 + 45 min = 19:15 > 19:00
    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-21T18:30:00-03:00',
        customerName: 'Lucas',
        customerPhone: '11999993333',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });
  });

  it('deve rejeitar sobreposição de horário com 409 APPOINTMENT_CONFLICT', async () => {
    await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T14:00:00-03:00', // 14:00 - 14:45
      customerName: 'Cliente Inicial',
      customerPhone: '11999994444',
    });

    await expect(
      service.createAppointment({
        serviceId: haircutService.id,
        startAt: '2026-12-21T14:30:00-03:00', // 14:30 - 15:15 conflita
        customerName: 'Cliente Conflitante',
        customerPhone: '11999995555',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_CONFLICT',
    });
  });

  it('deve listar apenas agendamentos futuros SCHEDULED ordenados por startAt ASC e filtrar por date e customer', async () => {
    const first = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-22T11:00:00-03:00',
      customerName: 'Álef Santos',
      customerPhone: '(21) 98765-4321',
      customerEmail: 'alef@barbearia.com',
    });

    const second = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T09:30:00-03:00',
      customerName: 'Bruno Oliveira',
      customerPhone: '(11) 91234-5678',
      customerEmail: 'bruno99@email.com',
    });

    const toCancel = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T15:00:00-03:00',
      customerName: 'Cancelado Silva',
      customerPhone: '(11) 97777-6666',
    });
    await service.cancelAppointmentById(toCancel.id);

    // Avança o relógio para depois de nada, mantém ambos futuros
    const allFuture = await service.listFutureAppointments();
    expect(allFuture.map((item) => item.id)).toEqual([second.id, first.id]);

    // Filtro por data
    const onlyDec21 = await service.listFutureAppointments({ date: '2026-12-21' });
    expect(onlyDec21.map((item) => item.id)).toEqual([second.id]);

    // Filtro por nome case-insensitive com acento
    const byName = await service.listFutureAppointments({ customer: 'álef' });
    expect(byName.map((item) => item.id)).toEqual([first.id]);

    // Filtro por telefone com máscara
    const byMaskedPhone = await service.listFutureAppointments({
      customer: '(21) 98765',
    });
    expect(byMaskedPhone.map((item) => item.id)).toEqual([first.id]);

    // Filtro por e-mail contendo dígitos não deve causar falso positivo em telefone de outro cliente
    const byEmailWithDigits = await service.listFutureAppointments({
      customer: 'bruno99@email.com',
    });
    expect(byEmailWithDigits.map((item) => item.id)).toEqual([second.id]);

    // Filtro combinado date + customer
    const combined = await service.listFutureAppointments({
      date: '2026-12-22',
      customer: '4321',
    });
    expect(combined.map((item) => item.id)).toEqual([first.id]);
  });

  it('deve cancelar por ID e por lookup (telefone + startAt ou date/time), retornando 404 ou 409 apropriadamente', async () => {
    const appt1 = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T10:00:00-03:00',
      customerName: 'Mariana Costa',
      customerPhone: '(11) 95555-4444',
    });

    currentNow = atSaoPaulo('2026-12-18', '16:00');
    const cancelledById = await service.cancelAppointmentById(appt1.id);
    expect(cancelledById.status).toBe('CANCELLED');
    expect(cancelledById.cancelledAt).toEqual(currentNow);

    // Repetir cancelamento por ID -> 409
    await expect(service.cancelAppointmentById(appt1.id)).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_ALREADY_CANCELLED',
    });

    // ID inexistente -> 404
    await expect(service.cancelAppointmentById(randomUUID())).rejects.toMatchObject({
      statusCode: 404,
      code: 'APPOINTMENT_NOT_FOUND',
    });

    // Reagendar no mesmo horário que foi cancelado pelo mesmo cliente e cancelar via date + time
    const apptRebooked = await service.createAppointment({
      serviceId: haircutService.id,
      startAt: '2026-12-21T10:00:00-03:00',
      customerName: 'Mariana Costa',
      customerPhone: '11955554444',
    });

    const cancelledByDateTime = await service.cancelAppointmentByLookup({
      customerPhone: '(11) 95555-4444',
      date: '2026-12-21',
      time: '10:00',
    });
    expect(cancelledByDateTime.id).toBe(apptRebooked.id);
    expect(cancelledByDateTime.status).toBe('CANCELLED');

    // Tentar cancelar novamente por lookup quando só restam cancelados -> 409
    await expect(
      service.cancelAppointmentByLookup({
        customerPhone: '11955554444',
        startAt: '2026-12-21T10:00:00-03:00',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_ALREADY_CANCELLED',
    });

    // Lookup inexistente -> 404
    await expect(
      service.cancelAppointmentByLookup({
        customerPhone: '11955554444',
        date: '2026-12-21',
        time: '16:00',
      }),
    ).rejects.toThrowError(AppError);
  });
});
