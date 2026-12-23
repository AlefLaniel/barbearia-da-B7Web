import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { zonedDateTimeToUtc } from '../../shared/date/time-slot.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { BusinessHoursRecord } from '../business-hours/business-hours.types.js';
import type { ServiceRecord } from '../services/services.types.js';
import { AppointmentsService, isAppointmentOwnedByUser } from './appointments.service.js';
import {
  APPOINTMENT_STATUS,
  type AppointmentActor,
  type AppointmentRecord,
  type AppointmentsRepository,
  type AppointmentTransactionContext,
  type CreateAppointmentData,
  type FindFutureScheduledAppointmentsParams,
  type FindOwnedAppointmentsParams,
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
          customerId: data.customerId,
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

  public async findOwnedByUser(
    params: FindOwnedAppointmentsParams,
  ): Promise<AppointmentRecord[]> {
    return this.appointments
      .filter((item) => {
        const matchesOwnership =
          item.customerId === params.userId ||
          (item.customerId === null &&
            params.userPhone.length > 0 &&
            item.customerPhone === params.userPhone);

        if (!matchesOwnership) {
          return false;
        }

        if (params.includeHistory) {
          return true;
        }

        return (
          item.status === APPOINTMENT_STATUS.SCHEDULED &&
          item.startAt.getTime() >= params.now.getTime()
        );
      })
      .sort((first, second) =>
        params.includeHistory
          ? second.startAt.getTime() - first.startAt.getTime()
          : first.startAt.getTime() - second.startAt.getTime(),
      );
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
  let customerActor: AppointmentActor;
  let otherCustomerActor: AppointmentActor;
  let employeeActor: AppointmentActor;
  let adminActor: AppointmentActor;

  beforeEach(() => {
    repository = new InMemoryAppointmentsRepository();
    currentNow = atSaoPaulo('2026-12-18', '15:00');

    service = new AppointmentsService(repository, {
      timeZone: SAO_PAULO_TZ,
      nowProvider: () => currentNow,
    });

    customerActor = {
      id: randomUUID(),
      role: 'CUSTOMER',
      phone: '11998887766',
    };
    otherCustomerActor = {
      id: randomUUID(),
      role: 'CUSTOMER',
      phone: '11911112222',
    };
    employeeActor = {
      id: randomUUID(),
      role: 'EMPLOYEE',
      phone: '11999990002',
    };
    adminActor = {
      id: randomUUID(),
      role: 'ADMIN',
      phone: '11999990001',
    };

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

  it('deve criar agendamento vinculando customerId = actor.id para CUSTOMER e customerId = null para EMPLOYEE/ADMIN', async () => {
    const createdByCustomer = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: '  João da Silva  ',
        customerPhone: '(11) 99888-7766',
        customerEmail: '  JOAO@Email.com ',
      },
      customerActor,
    );

    expect(repository.transactionCount).toBe(1);
    expect(createdByCustomer.customerId).toBe(customerActor.id);
    expect(createdByCustomer.status).toBe('SCHEDULED');
    expect(createdByCustomer.customerName).toBe('João da Silva');
    expect(createdByCustomer.customerPhone).toBe('11998887766');
    expect(createdByCustomer.customerEmail).toBe('joao@email.com');
    expect(createdByCustomer.startAt.toISOString()).toBe('2026-12-21T17:00:00.000Z');
    expect(createdByCustomer.endAt.toISOString()).toBe('2026-12-21T17:45:00.000Z');
    expect(createdByCustomer.service.durationMinutes).toBe(45);

    const createdByEmployee = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T15:00:00-03:00',
        customerName: 'Cliente Balcão',
        customerPhone: '(11) 97777-1111',
      },
      employeeActor,
    );
    expect(createdByEmployee.customerId).toBeNull();

    const createdByAdmin = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T16:00:00-03:00',
        customerName: 'Cliente Admin Recepção',
        customerPhone: '(11) 97777-2222',
      },
      adminActor,
    );
    expect(createdByAdmin.customerId).toBeNull();
  });

  it('deve permitir agendamentos contíguos sem conflito ([14:00, 14:45) e [14:45, 15:30))', async () => {
    await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T14:00:00-03:00',
        customerName: 'Cliente 1',
        customerPhone: '11999990001',
      },
      employeeActor,
    );

    const second = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T14:45:00-03:00',
        customerName: 'Cliente 2',
        customerPhone: '11999990002',
      },
      employeeActor,
    );

    expect(second.startAt).toEqual(atSaoPaulo('2026-12-21', '14:45'));
    expect(second.endAt).toEqual(atSaoPaulo('2026-12-21', '15:30'));
  });

  it('deve rejeitar com 404 SERVICE_NOT_FOUND e 422 SERVICE_INACTIVE quando aplicável', async () => {
    await expect(
      service.createAppointment(
        {
          serviceId: randomUUID(),
          startAt: '2026-12-21T10:00:00-03:00',
          customerName: 'Carlos',
          customerPhone: '11999991111',
        },
        customerActor,
      ),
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
      service.createAppointment(
        {
          serviceId: inactiveService.id,
          startAt: '2026-12-21T10:00:00-03:00',
          customerName: 'Carlos',
          customerPhone: '11999991111',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'SERVICE_INACTIVE',
    });
  });

  it('deve rejeitar agendamento no passado ou no instante exato de agora com 422 APPOINTMENT_IN_PAST', async () => {
    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-18T14:30:00-03:00',
          customerName: 'Pedro',
          customerPhone: '11999992222',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'APPOINTMENT_IN_PAST',
    });

    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-18T15:00:00-03:00',
          customerName: 'Pedro',
          customerPhone: '11999992222',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'APPOINTMENT_IN_PAST',
    });
  });

  it('deve rejeitar agendamento fora do expediente (dia fechado, antes de abrir ou ultrapassando fechamento) com 422', async () => {
    // Domingo (2026-12-20) é fechado
    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-20T10:00:00-03:00',
          customerName: 'Lucas',
          customerPhone: '11999993333',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });

    // Segunda antes de abrir (08:30 < 09:00)
    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-21T08:30:00-03:00',
          customerName: 'Lucas',
          customerPhone: '11999993333',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });

    // Segunda 18:30 + 45 min = 19:15 > 19:00
    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-21T18:30:00-03:00',
          customerName: 'Lucas',
          customerPhone: '11999993333',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'OUTSIDE_BUSINESS_HOURS',
    });
  });

  it('deve rejeitar sobreposição de horário com 409 APPOINTMENT_CONFLICT', async () => {
    await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T14:00:00-03:00', // 14:00 - 14:45
        customerName: 'Cliente Inicial',
        customerPhone: '11999994444',
      },
      employeeActor,
    );

    await expect(
      service.createAppointment(
        {
          serviceId: haircutService.id,
          startAt: '2026-12-21T14:30:00-03:00', // 14:30 - 15:15 conflita
          customerName: 'Cliente Conflitante',
          customerPhone: '11999995555',
        },
        employeeActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_CONFLICT',
    });
  });

  it('deve listar apenas agendamentos futuros SCHEDULED ordenados por startAt ASC e filtrar por date e customer', async () => {
    const first = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-22T11:00:00-03:00',
        customerName: 'Álef Santos',
        customerPhone: '(21) 98765-4321',
        customerEmail: 'alef@barbearia.com',
      },
      employeeActor,
    );

    const second = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T09:30:00-03:00',
        customerName: 'Bruno Oliveira',
        customerPhone: '(11) 91234-5678',
        customerEmail: 'bruno99@email.com',
      },
      employeeActor,
    );

    const toCancel = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T15:00:00-03:00',
        customerName: 'Cancelado Silva',
        customerPhone: '(11) 97777-6666',
      },
      employeeActor,
    );
    await service.cancelAppointmentById(toCancel.id, employeeActor);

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

  it('deve aplicar a regra formal de ownership em listMyAppointments (futuros ASC por padrão e histórico DESC com includeHistory=true)', async () => {
    // 1. Passado vinculado ao cliente (inserido diretamente no repositório)
    const pastAppointment: AppointmentRecord = {
      id: randomUUID(),
      serviceId: haircutService.id,
      customerId: customerActor.id,
      customerName: 'João Passado',
      customerPhone: customerActor.phone,
      customerEmail: null,
      startAt: atSaoPaulo('2026-12-18', '10:00'),
      endAt: atSaoPaulo('2026-12-18', '10:45'),
      status: APPOINTMENT_STATUS.SCHEDULED,
      createdAt: new Date('2026-12-17T10:00:00.000Z'),
      cancelledAt: null,
      service: {
        id: haircutService.id,
        name: haircutService.name,
        durationMinutes: haircutService.durationMinutes,
        priceInCents: haircutService.priceInCents,
      },
    };
    repository.appointments.push(pastAppointment);

    // 2. Futuro criado na recepção (customerId = null) com o telefone do cliente -> pertence ao cliente!
    const receptionForCustomer = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-22T16:00:00-03:00',
        customerName: 'João via Recepção',
        customerPhone: '(11) 99888-7766',
      },
      employeeActor,
    );

    // 3. Futuro criado pelo próprio cliente (mesmo informando telefone alternativo, customerId = customerActor.id)
    const directByCustomer = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'João Direto',
        customerPhone: '(11) 95555-0000',
      },
      customerActor,
    );

    // 4. Futuro cancelado do próprio cliente
    const cancelledByCustomer = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T13:00:00-03:00',
        customerName: 'João Cancelado',
        customerPhone: '(11) 99888-7766',
      },
      customerActor,
    );
    await service.cancelAppointmentById(cancelledByCustomer.id, customerActor);

    // 5. Futuro criado por OUTRO cliente, mesmo que tenha digitado o telefone de customerActor -> NÃO pertence a customerActor!
    const otherCustomerWithSamePhone = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T15:00:00-03:00',
        customerName: 'Outro Cliente',
        customerPhone: '(11) 99888-7766',
      },
      otherCustomerActor,
    );
    expect(
      isAppointmentOwnedByUser(otherCustomerWithSamePhone, customerActor),
    ).toBe(false);

    const activeMine = await service.listMyAppointments(customerActor);
    expect(activeMine.map((item) => item.id)).toEqual([
      directByCustomer.id,
      receptionForCustomer.id,
    ]);

    const historyMine = await service.listMyAppointments(customerActor, {
      includeHistory: true,
    });
    expect(historyMine.map((item) => item.id)).toEqual([
      receptionForCustomer.id,
      cancelledByCustomer.id,
      directByCustomer.id,
      pastAppointment.id,
    ]);
  });

  it('deve cancelar por ID e por lookup para o próprio cliente ou equipe, e bloquear IDOR (403 FORBIDDEN) quando CUSTOMER tentar cancelar agendamento alheio', async () => {
    const ownAppt = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Mariana Costa',
        customerPhone: '(11) 99888-7766',
      },
      customerActor,
    );

    // Outro CUSTOMER tentando cancelar por ID -> 403 FORBIDDEN
    await expect(
      service.cancelAppointmentById(ownAppt.id, otherCustomerActor),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // Outro CUSTOMER tentando cancelar por lookup (telefone + data/hora) -> 403 FORBIDDEN
    await expect(
      service.cancelAppointmentByLookup(
        {
          customerPhone: '(11) 99888-7766',
          date: '2026-12-21',
          time: '10:00',
        },
        otherCustomerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // Próprio cliente cancela por ID -> 200
    currentNow = atSaoPaulo('2026-12-18', '16:00');
    const cancelledById = await service.cancelAppointmentById(
      ownAppt.id,
      customerActor,
    );
    expect(cancelledById.status).toBe('CANCELLED');
    expect(cancelledById.cancelledAt).toEqual(currentNow);

    // Repetir cancelamento pelo próprio cliente -> 409; por outro cliente -> continua 403 sem vazar estado
    await expect(
      service.cancelAppointmentById(ownAppt.id, customerActor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_ALREADY_CANCELLED',
    });
    await expect(
      service.cancelAppointmentById(ownAppt.id, otherCustomerActor),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // ID inexistente -> 404
    await expect(
      service.cancelAppointmentById(randomUUID(), customerActor),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'APPOINTMENT_NOT_FOUND',
    });

    // Agendamento criado pela recepção (customerId = null) com o telefone do cliente -> próprio cliente pode cancelar via lookup
    const apptReception = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T10:00:00-03:00',
        customerName: 'Mariana Recepção',
        customerPhone: '11998887766',
      },
      employeeActor,
    );

    const cancelledByDateTime = await service.cancelAppointmentByLookup(
      {
        customerPhone: '(11) 99888-7766',
        date: '2026-12-21',
        time: '10:00',
      },
      customerActor,
    );
    expect(cancelledByDateTime.id).toBe(apptReception.id);
    expect(cancelledByDateTime.status).toBe('CANCELLED');

    // Tentar cancelar novamente por lookup quando só restam cancelados -> 409 para o dono, 403 para terceiro
    await expect(
      service.cancelAppointmentByLookup(
        {
          customerPhone: '11998887766',
          startAt: '2026-12-21T10:00:00-03:00',
        },
        customerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'APPOINTMENT_ALREADY_CANCELLED',
    });
    await expect(
      service.cancelAppointmentByLookup(
        {
          customerPhone: '11998887766',
          startAt: '2026-12-21T10:00:00-03:00',
        },
        otherCustomerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // EMPLOYEE e ADMIN podem cancelar agendamento de qualquer cliente
    const thirdPartyAppt = await service.createAppointment(
      {
        serviceId: haircutService.id,
        startAt: '2026-12-21T11:30:00-03:00',
        customerName: 'Outro Cliente',
        customerPhone: '11911112222',
      },
      otherCustomerActor,
    );
    const cancelledByAdmin = await service.cancelAppointmentById(
      thirdPartyAppt.id,
      adminActor,
    );
    expect(cancelledByAdmin.status).toBe('CANCELLED');

    // Lookup inexistente -> 404
    await expect(
      service.cancelAppointmentByLookup(
        {
          customerPhone: '11998887766',
          date: '2026-12-21',
          time: '16:00',
        },
        customerActor,
      ),
    ).rejects.toThrowError(AppError);
  });
});
