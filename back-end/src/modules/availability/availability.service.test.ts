import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  type TimeInterval,
  zonedDateTimeToUtc,
} from '../../shared/date/time-slot.js';
import type { BusinessHoursRecord } from '../business-hours/business-hours.types.js';
import type { ServiceRecord } from '../services/services.types.js';
import { AvailabilityService } from './availability.service.js';
import type {
  AvailabilityBusinessHoursLookupRepository,
  AvailabilityServiceLookupRepository,
  ScheduledAppointmentsReader,
} from './availability.types.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

class FakeServicesLookup implements AvailabilityServiceLookupRepository {
  private readonly services = new Map<string, ServiceRecord>();

  public set(service: ServiceRecord): void {
    this.services.set(service.id, service);
  }

  public async findById(id: string): Promise<ServiceRecord | null> {
    return this.services.get(id) ?? null;
  }
}

class FakeBusinessHoursLookup implements AvailabilityBusinessHoursLookupRepository {
  private readonly byDay = new Map<number, BusinessHoursRecord>();

  public set(record: BusinessHoursRecord): void {
    this.byDay.set(record.dayOfWeek, record);
  }

  public async findByDayOfWeek(dayOfWeek: number): Promise<BusinessHoursRecord | null> {
    return this.byDay.get(dayOfWeek) ?? null;
  }
}

class FakeScheduledAppointmentsReader implements ScheduledAppointmentsReader {
  public intervals: TimeInterval[] = [];
  public callsCount = 0;

  public async findScheduledIntervalsInRange(
    range: TimeInterval,
  ): Promise<TimeInterval[]> {
    this.callsCount += 1;

    return this.intervals.filter(
      (interval) =>
        interval.startAt.getTime() < range.endAt.getTime() &&
        interval.endAt.getTime() > range.startAt.getTime(),
    );
  }
}

function makeService(overrides: Partial<ServiceRecord> = {}): ServiceRecord {
  const now = new Date('2026-12-01T12:00:00.000Z');
  return {
    id: overrides.id ?? randomUUID(),
    name: overrides.name ?? 'Corte Masculino',
    durationMinutes: overrides.durationMinutes ?? 30,
    priceInCents: overrides.priceInCents ?? 4500,
    description: overrides.description ?? null,
    isActive: overrides.isActive ?? true,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  };
}

function makeBusinessHours(
  dayOfWeek: number,
  overrides: Partial<BusinessHoursRecord> = {},
): BusinessHoursRecord {
  return {
    id: overrides.id ?? randomUUID(),
    dayOfWeek,
    isOpen: overrides.isOpen ?? dayOfWeek !== 0,
    openTime: overrides.openTime ?? '09:00',
    closeTime: overrides.closeTime ?? '19:00',
    slotIntervalMinutes: overrides.slotIntervalMinutes ?? 30,
    updatedAt: overrides.updatedAt ?? new Date('2026-12-01T12:00:00.000Z'),
  };
}

describe('AvailabilityService (Unidade)', () => {
  let servicesRepo: FakeServicesLookup;
  let businessHoursRepo: FakeBusinessHoursLookup;
  let appointmentsReader: FakeScheduledAppointmentsReader;
  let currentNow: Date;
  let availabilityService: AvailabilityService;

  const atLocal = (date: string, time: string): Date =>
    zonedDateTimeToUtc(date, time, SAO_PAULO_TZ);

  beforeEach(() => {
    servicesRepo = new FakeServicesLookup();
    businessHoursRepo = new FakeBusinessHoursLookup();
    appointmentsReader = new FakeScheduledAppointmentsReader();
    currentNow = atLocal('2026-12-18', '10:00');

    for (let day = 0; day <= 6; day += 1) {
      businessHoursRepo.set(makeBusinessHours(day));
    }

    availabilityService = new AvailabilityService(
      servicesRepo,
      businessHoursRepo,
      appointmentsReader,
      {
        timeZone: SAO_PAULO_TZ,
        nowProvider: () => currentNow,
      },
    );
  });

  it('deve lançar 400 INVALID_AVAILABILITY_QUERY quando data ou serviceId forem inválidos', async () => {
    await expect(
      availabilityService.getAvailability({
        date: '2026-02-29',
        serviceId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_AVAILABILITY_QUERY',
      statusCode: 400,
    });

    await expect(
      availabilityService.getAvailability({
        date: '2026-12-21',
        serviceId: 'id-invalido',
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_AVAILABILITY_QUERY',
      statusCode: 400,
    });
  });

  it('deve lançar 404 SERVICE_NOT_FOUND quando o serviço não existir', async () => {
    await expect(
      availabilityService.getAvailability({
        date: '2026-12-21',
        serviceId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SERVICE_NOT_FOUND',
      statusCode: 404,
    });
  });

  it('deve lançar 422 SERVICE_INACTIVE quando o serviço estiver desativado (isActive = false)', async () => {
    const inactiveService = makeService({ isActive: false, durationMinutes: 45 });
    servicesRepo.set(inactiveService);

    await expect(
      availabilityService.getAvailability({
        date: '2026-12-21',
        serviceId: inactiveService.id,
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SERVICE_INACTIVE',
      statusCode: 422,
    });
  });

  it('deve retornar isOpen: false e slots: [] em dia fechado (Domingo) sem consultar agendamentos', async () => {
    const haircut = makeService({ durationMinutes: 30 });
    servicesRepo.set(haircut);

    // 2026-12-20 é Domingo (dayOfWeek = 0 -> isOpen = false)
    const result = await availabilityService.getAvailability({
      date: '2026-12-20',
      serviceId: haircut.id,
    });

    expect(result).toEqual({
      date: '2026-12-20',
      serviceId: haircut.id,
      serviceDurationMinutes: 30,
      isOpen: false,
      slots: [],
    });
    expect(appointmentsReader.callsCount).toBe(0);
  });

  it('deve bloquear slots que ultrapassem closeTime para serviços de 45 e 60 minutos', async () => {
    const combo45 = makeService({ name: 'Corte + Sobrancelha', durationMinutes: 45 });
    const combo60 = makeService({ name: 'Corte + Barba', durationMinutes: 60 });
    servicesRepo.set(combo45);
    servicesRepo.set(combo60);

    // Expediente curto na Segunda (dayOfWeek = 1): 17:00 às 19:00 com grade de 30 min
    businessHoursRepo.set(
      makeBusinessHours(1, {
        isOpen: true,
        openTime: '17:00',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
      }),
    );

    const result45 = await availabilityService.getAvailability({
      date: '2026-12-21',
      serviceId: combo45.id,
    });
    // 18:30 + 45m = 19:15 (> 19:00) -> bloqueado
    expect(result45.slots.map((slot) => slot.time)).toEqual(['17:00', '17:30', '18:00']);

    const result60 = await availabilityService.getAvailability({
      date: '2026-12-21',
      serviceId: combo60.id,
    });
    // 18:00 + 60m = 19:00 (permitido), 18:30 + 60m = 19:30 -> bloqueado
    expect(result60.slots.map((slot) => slot.time)).toEqual(['17:00', '17:30', '18:00']);
  });

  it('deve permitir intervalos contíguos sem conflito e bloquear múltiplos slots para serviços longos (45/60 min)', async () => {
    const service30 = makeService({ durationMinutes: 30 });
    const service45 = makeService({ durationMinutes: 45 });
    const service60 = makeService({ durationMinutes: 60 });
    servicesRepo.set(service30);
    servicesRepo.set(service45);
    servicesRepo.set(service60);

    businessHoursRepo.set(
      makeBusinessHours(1, {
        isOpen: true,
        openTime: '09:00',
        closeTime: '13:00',
        slotIntervalMinutes: 30,
      }),
    );

    // Agendamentos SCHEDULED no dia 2026-12-21:
    // 1) 09:30 às 10:00 (30 min)
    // 2) 11:00 às 11:45 (45 min)
    appointmentsReader.intervals = [
      { startAt: atLocal('2026-12-21', '09:30'), endAt: atLocal('2026-12-21', '10:00') },
      { startAt: atLocal('2026-12-21', '11:00'), endAt: atLocal('2026-12-21', '11:45') },
    ];

    // Para serviço de 30 min:
    // - 09:00 -> [09:00, 09:30) contíguo ao início 09:30 -> LIVRE
    // - 09:30 -> ocupado -> BLOQUEADO
    // - 10:00 -> [10:00, 10:30) contíguo ao fim 10:00 -> LIVRE
    // - 10:30 -> [10:30, 11:00) contíguo ao início 11:00 -> LIVRE
    // - 11:00 -> ocupado -> BLOQUEADO
    // - 11:30 -> [11:30, 12:00) sobrepõe [11:00, 11:45) -> BLOQUEADO
    // - 12:00 -> [12:00, 12:30) -> LIVRE
    // - 12:30 -> [12:30, 13:00) -> LIVRE
    const res30 = await availabilityService.getAvailability({
      date: '2026-12-21',
      serviceId: service30.id,
    });
    expect(res30.slots.map((s) => s.time)).toEqual([
      '09:00',
      '10:00',
      '10:30',
      '12:00',
      '12:30',
    ]);

    // Para serviço de 45 min:
    // - 09:00 -> [09:00, 09:45) conflita com [09:30, 10:00) -> BLOQUEADO
    // - 10:00 -> [10:00, 10:45) -> LIVRE
    // - 10:30 -> [10:30, 11:15) conflita com [11:00, 11:45) -> BLOQUEADO
    // - 12:00 -> [12:00, 12:45) -> LIVRE
    // - 12:30 -> [12:30, 13:15) ultrapassa closeTime 13:00 -> BLOQUEADO
    const res45 = await availabilityService.getAvailability({
      date: '2026-12-21',
      serviceId: service45.id,
    });
    expect(res45.slots.map((s) => s.time)).toEqual(['10:00', '12:00']);

    // Para serviço de 60 min:
    // - 09:00 -> [09:00, 10:00) conflita com [09:30, 10:00) -> BLOQUEADO
    // - 10:00 -> [10:00, 11:00) encaixa perfeitamente entre 10:00 e 11:00 (contíguo em ambos os lados!) -> LIVRE
    // - 10:30, 11:00, 11:30 -> conflitam com [11:00, 11:45) -> BLOQUEADOS
    // - 12:00 -> [12:00, 13:00) encaixa até closeTime -> LIVRE
    const res60 = await availabilityService.getAvailability({
      date: '2026-12-21',
      serviceId: service60.id,
    });
    expect(res60.slots.map((s) => s.time)).toEqual(['10:00', '12:00']);
  });

  it('deve excluir horários já passados ou iguais a agora (startAt <= now) no dia de hoje', async () => {
    const service30 = makeService({ durationMinutes: 30 });
    servicesRepo.set(service30);

    // Sexta-feira 2026-12-18 (dayOfWeek = 5): expediente 09:00 às 12:00
    businessHoursRepo.set(
      makeBusinessHours(5, {
        isOpen: true,
        openTime: '09:00',
        closeTime: '12:00',
        slotIntervalMinutes: 30,
      }),
    );

    // Agora é exatamente 10:30 no fuso da barbearia -> 09:00, 09:30, 10:00 e 10:30 devem ser excluídos
    currentNow = atLocal('2026-12-18', '10:30');

    const todayResult = await availabilityService.getAvailability({
      date: '2026-12-18',
      serviceId: service30.id,
    });

    expect(todayResult.isOpen).toBe(true);
    expect(todayResult.slots.map((slot) => slot.time)).toEqual(['11:00', '11:30']);
  });

  it('deve lidar corretamente com a virada de dia entre UTC e America/Sao_Paulo à noite', async () => {
    const service30 = makeService({ durationMinutes: 30 });
    servicesRepo.set(service30);

    businessHoursRepo.set(
      makeBusinessHours(5, {
        isOpen: true,
        openTime: '09:00',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
      }),
    );
    businessHoursRepo.set(
      makeBusinessHours(6, {
        isOpen: true,
        openTime: '09:00',
        closeTime: '11:00',
        slotIntervalMinutes: 30,
      }),
    );

    // São 22:30 de Sexta (2026-12-18) em São Paulo, o que já é 2026-12-19T01:30:00Z em UTC
    currentNow = atLocal('2026-12-18', '22:30');

    const fridayNight = await availabilityService.getAvailability({
      date: '2026-12-18',
      serviceId: service30.id,
    });
    expect(fridayNight.slots).toEqual([]);

    const saturdayMorning = await availabilityService.getAvailability({
      date: '2026-12-19',
      serviceId: service30.id,
    });
    expect(saturdayMorning.slots.map((slot) => slot.time)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
    ]);
  });
});
