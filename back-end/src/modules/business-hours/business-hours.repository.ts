import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import type {
  BusinessHoursRecord,
  BusinessHoursRepository,
  UpsertBusinessHoursDayData,
} from './business-hours.types.js';

export class PrismaBusinessHoursRepository implements BusinessHoursRepository {
  constructor(private readonly prismaClient: PrismaClient = defaultPrismaClient) {}

  public async findAllOrdered(): Promise<BusinessHoursRecord[]> {
    return this.prismaClient.businessHours.findMany({
      orderBy: { dayOfWeek: 'asc' },
    });
  }

  public async findByDayOfWeek(dayOfWeek: number): Promise<BusinessHoursRecord | null> {
    return this.prismaClient.businessHours.findUnique({
      where: { dayOfWeek },
    });
  }

  public async replaceAll(
    days: readonly UpsertBusinessHoursDayData[],
  ): Promise<BusinessHoursRecord[]> {
    const orderedDays = [...days].sort((first, second) => first.dayOfWeek - second.dayOfWeek);

    return this.prismaClient.$transaction(
      orderedDays.map((day) =>
        this.prismaClient.businessHours.upsert({
          where: { dayOfWeek: day.dayOfWeek },
          update: {
            isOpen: day.isOpen,
            openTime: day.openTime,
            closeTime: day.closeTime,
            slotIntervalMinutes: day.slotIntervalMinutes,
          },
          create: {
            dayOfWeek: day.dayOfWeek,
            isOpen: day.isOpen,
            openTime: day.openTime,
            closeTime: day.closeTime,
            slotIntervalMinutes: day.slotIntervalMinutes,
          },
        }),
      ),
    );
  }
}
