import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import type { TimeInterval } from '../../shared/date/time-slot.js';
import type { ScheduledAppointmentsReader } from './availability.types.js';

const SCHEDULED_APPOINTMENT_STATUS = 'SCHEDULED';

export class PrismaAvailabilityRepository implements ScheduledAppointmentsReader {
  constructor(private readonly prismaClient: PrismaClient = defaultPrismaClient) {}

  public async findScheduledIntervalsInRange(
    range: TimeInterval,
  ): Promise<TimeInterval[]> {
    return this.prismaClient.appointment.findMany({
      where: {
        status: SCHEDULED_APPOINTMENT_STATUS,
        startAt: { lt: range.endAt },
        endAt: { gt: range.startAt },
      },
      select: {
        startAt: true,
        endAt: true,
      },
      orderBy: {
        startAt: 'asc',
      },
    });
  }
}
