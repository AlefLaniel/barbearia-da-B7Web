import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BusinessHoursService } from './business-hours.service.js';
import type {
  BusinessHoursDayInput,
  BusinessHoursRecord,
  BusinessHoursRepository,
  UpsertBusinessHoursDayData,
} from './business-hours.types.js';

class InMemoryBusinessHoursRepository implements BusinessHoursRepository {
  private readonly items = new Map<number, BusinessHoursRecord>();

  constructor(initialDays: readonly BusinessHoursRecord[] = []) {
    for (const day of initialDays) {
      this.items.set(day.dayOfWeek, day);
    }
  }

  public async findAllOrdered(): Promise<BusinessHoursRecord[]> {
    return Array.from(this.items.values());
  }

  public async findByDayOfWeek(dayOfWeek: number): Promise<BusinessHoursRecord | null> {
    return this.items.get(dayOfWeek) ?? null;
  }

  public async replaceAll(
    days: readonly UpsertBusinessHoursDayData[],
  ): Promise<BusinessHoursRecord[]> {
    const updatedRecords: BusinessHoursRecord[] = [];

    for (const day of days) {
      const existing = this.items.get(day.dayOfWeek);
      const record: BusinessHoursRecord = {
        id: existing?.id ?? randomUUID(),
        dayOfWeek: day.dayOfWeek,
        isOpen: day.isOpen,
        openTime: day.openTime,
        closeTime: day.closeTime,
        slotIntervalMinutes: day.slotIntervalMinutes,
        updatedAt: new Date(),
      };
      this.items.set(day.dayOfWeek, record);
      updatedRecords.push(record);
    }

    return updatedRecords.sort((first, second) => first.dayOfWeek - second.dayOfWeek);
  }
}

function buildValidWeekDays(): BusinessHoursDayInput[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: dayOfWeek !== 0,
    openTime: '09:00',
    closeTime: '19:00',
    slotIntervalMinutes: 30,
  }));
}

describe('BusinessHoursService (Unidade)', () => {
  let repository: InMemoryBusinessHoursRepository;
  let service: BusinessHoursService;

  beforeEach(() => {
    const unorderedSeed: BusinessHoursRecord[] = [6, 2, 0, 4, 1, 5, 3].map(
      (dayOfWeek) => ({
        id: randomUUID(),
        dayOfWeek,
        isOpen: dayOfWeek !== 0,
        openTime: '09:00',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
        updatedAt: new Date(),
      }),
    );

    repository = new InMemoryBusinessHoursRepository(unorderedSeed);
    service = new BusinessHoursService(repository);
  });

  it('deve retornar os 7 dias da semana ordenados de 0 (Domingo) a 6 (Sábado)', async () => {
    const result = await service.listBusinessHours();

    expect(result).toHaveLength(7);
    expect(result.map((day) => day.dayOfWeek)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('deve atualizar os horários semanais com sucesso aplicando defaults em dias fechados sem horário informado', async () => {
    const days = buildValidWeekDays().reverse();
    days[6] = {
      dayOfWeek: 0,
      isOpen: false,
    };
    days[0] = {
      dayOfWeek: 6,
      isOpen: true,
      openTime: '08:30',
      closeTime: '16:00',
      slotIntervalMinutes: 15,
    };

    const updated = await service.updateBusinessHours({ days });

    expect(updated).toHaveLength(7);
    expect(updated.map((day) => day.dayOfWeek)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(updated[0]?.isOpen).toBe(false);
    expect(updated[0]?.openTime).toBe('09:00');
    expect(updated[0]?.closeTime).toBe('19:00');
    expect(updated[6]?.openTime).toBe('08:30');
    expect(updated[6]?.closeTime).toBe('16:00');
    expect(updated[6]?.slotIntervalMinutes).toBe(15);
  });

  it('deve rejeitar com erro 400 quando isOpen = true e openTime >= closeTime', async () => {
    const equalTimes = buildValidWeekDays();
    equalTimes[1] = {
      dayOfWeek: 1,
      isOpen: true,
      openTime: '10:00',
      closeTime: '10:00',
      slotIntervalMinutes: 30,
    };

    await expect(
      service.updateBusinessHours({ days: equalTimes }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });

    const invertedTimes = buildValidWeekDays();
    invertedTimes[2] = {
      dayOfWeek: 2,
      isOpen: true,
      openTime: '18:00',
      closeTime: '09:00',
      slotIntervalMinutes: 30,
    };

    await expect(
      service.updateBusinessHours({ days: invertedTimes }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });
  });

  it('deve rejeitar formato de horário inválido (fora do padrão HH:mm) ou ausente em dia aberto', async () => {
    const invalidFormat = buildValidWeekDays();
    invalidFormat[3] = {
      dayOfWeek: 3,
      isOpen: true,
      openTime: '9:00',
      closeTime: '19:00',
      slotIntervalMinutes: 30,
    };

    await expect(
      service.updateBusinessHours({ days: invalidFormat }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });

    const missingOpenTime = buildValidWeekDays();
    missingOpenTime[4] = {
      dayOfWeek: 4,
      isOpen: true,
      closeTime: '19:00',
      slotIntervalMinutes: 30,
    };

    await expect(
      service.updateBusinessHours({ days: missingOpenTime }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });
  });

  it('deve rejeitar slotIntervalMinutes menor ou igual a zero', async () => {
    const zeroInterval = buildValidWeekDays();
    zeroInterval[5] = {
      dayOfWeek: 5,
      isOpen: true,
      openTime: '09:00',
      closeTime: '19:00',
      slotIntervalMinutes: 0,
    };

    await expect(
      service.updateBusinessHours({ days: zeroInterval }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });
  });

  it('deve rejeitar quando não forem enviados todos os 7 dias sem duplicidade', async () => {
    const incompleteDays = buildValidWeekDays().slice(0, 6);

    await expect(
      service.updateBusinessHours({ days: incompleteDays }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });

    const duplicatedDay = buildValidWeekDays();
    duplicatedDay[6] = {
      dayOfWeek: 5,
      isOpen: true,
      openTime: '09:00',
      closeTime: '19:00',
      slotIntervalMinutes: 30,
    };

    await expect(
      service.updateBusinessHours({ days: duplicatedDay }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_BUSINESS_HOURS',
      statusCode: 400,
    });
  });
});
