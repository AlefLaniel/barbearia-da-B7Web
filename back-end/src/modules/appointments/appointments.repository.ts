import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import { PrismaAvailabilityRepository } from '../availability/availability.repository.js';
import type { ScheduledAppointmentsReader } from '../availability/availability.types.js';
import { PrismaBusinessHoursRepository } from '../business-hours/business-hours.repository.js';
import type { BusinessHoursRepository } from '../business-hours/business-hours.types.js';
import { PrismaServicesRepository } from '../services/services.repository.js';
import type { ServicesRepository } from '../services/services.types.js';
import {
  APPOINTMENT_STATUS,
  type AppointmentRecord,
  type AppointmentsRepository,
  type AppointmentStatus,
  type AppointmentTransactionContext,
  type FindFutureScheduledAppointmentsParams,
  type FindOwnedAppointmentsParams,
} from './appointments.types.js';

const APPOINTMENT_INCLUDE = {
  service: {
    select: {
      id: true,
      name: true,
      durationMinutes: true,
      priceInCents: true,
    },
  },
} as const satisfies Prisma.AppointmentInclude;

type PrismaAppointmentWithService = Prisma.AppointmentGetPayload<{
  include: typeof APPOINTMENT_INCLUDE;
}>;

function toAppointmentRecord(row: PrismaAppointmentWithService): AppointmentRecord {
  return {
    id: row.id,
    serviceId: row.serviceId,
    customerId: row.customerId,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerEmail: row.customerEmail,
    startAt: row.startAt,
    endAt: row.endAt,
    status: row.status as AppointmentStatus,
    createdAt: row.createdAt,
    cancelledAt: row.cancelledAt,
    service: {
      id: row.service.id,
      name: row.service.name,
      durationMinutes: row.service.durationMinutes,
      priceInCents: row.service.priceInCents,
    },
  };
}

export interface TransactionalRepositoryFactories {
  createServicesRepository?: (
    client: PrismaClient,
  ) => Pick<ServicesRepository, 'findById'>;
  createBusinessHoursRepository?: (
    client: PrismaClient,
  ) => Pick<BusinessHoursRepository, 'findByDayOfWeek'>;
  createAvailabilityRepository?: (client: PrismaClient) => ScheduledAppointmentsReader;
}

export class PrismaAppointmentsRepository implements AppointmentsRepository {
  private readonly createServicesRepository: (
    client: PrismaClient,
  ) => Pick<ServicesRepository, 'findById'>;

  private readonly createBusinessHoursRepository: (
    client: PrismaClient,
  ) => Pick<BusinessHoursRepository, 'findByDayOfWeek'>;

  private readonly createAvailabilityRepository: (
    client: PrismaClient,
  ) => ScheduledAppointmentsReader;

  constructor(
    private readonly prismaClient: PrismaClient = defaultPrismaClient,
    factories: TransactionalRepositoryFactories = {},
  ) {
    this.createServicesRepository =
      factories.createServicesRepository ??
      ((client) => new PrismaServicesRepository(client));
    this.createBusinessHoursRepository =
      factories.createBusinessHoursRepository ??
      ((client) => new PrismaBusinessHoursRepository(client));
    this.createAvailabilityRepository =
      factories.createAvailabilityRepository ??
      ((client) => new PrismaAvailabilityRepository(client));
  }

  public async executeInTransaction<T>(
    work: (context: AppointmentTransactionContext) => Promise<T>,
  ): Promise<T> {
    return this.prismaClient.$transaction(async (tx) => {
      const transactionalClient = tx as unknown as PrismaClient;
      const servicesRepository = this.createServicesRepository(transactionalClient);
      const businessHoursRepository =
        this.createBusinessHoursRepository(transactionalClient);
      const availabilityRepository =
        this.createAvailabilityRepository(transactionalClient);

      return work({
        findServiceById: (id) => servicesRepository.findById(id),
        findBusinessHoursByDayOfWeek: (dayOfWeek) =>
          businessHoursRepository.findByDayOfWeek(dayOfWeek),
        findScheduledIntervalsInRange: (range) =>
          availabilityRepository.findScheduledIntervalsInRange(range),
        createAppointment: async (data) => {
          const created = await tx.appointment.create({
            data: {
              serviceId: data.serviceId,
              customerId: data.customerId,
              customerName: data.customerName,
              customerPhone: data.customerPhone,
              customerEmail: data.customerEmail,
              startAt: data.startAt,
              endAt: data.endAt,
              status: APPOINTMENT_STATUS.SCHEDULED,
            },
            include: APPOINTMENT_INCLUDE,
          });

          return toAppointmentRecord(created);
        },
      });
    });
  }

  public async findFutureScheduled(
    params: FindFutureScheduledAppointmentsParams,
  ): Promise<AppointmentRecord[]> {
    if (
      params.startBefore !== undefined &&
      params.startFrom.getTime() >= params.startBefore.getTime()
    ) {
      return [];
    }

    const startAtFilter: Prisma.DateTimeFilter =
      params.startBefore !== undefined
        ? { gte: params.startFrom, lt: params.startBefore }
        : { gte: params.startFrom };

    const rows = await this.prismaClient.appointment.findMany({
      where: {
        status: APPOINTMENT_STATUS.SCHEDULED,
        startAt: startAtFilter,
      },
      include: APPOINTMENT_INCLUDE,
      orderBy: {
        startAt: 'asc',
      },
    });

    return rows.map(toAppointmentRecord);
  }

  public async findOwnedByUser(
    params: FindOwnedAppointmentsParams,
  ): Promise<AppointmentRecord[]> {
    const ownershipConditions: Prisma.AppointmentWhereInput[] = [
      { customerId: params.userId },
    ];

    if (params.userPhone.length > 0) {
      ownershipConditions.push({
        customerId: null,
        customerPhone: params.userPhone,
      });
    }

    const where: Prisma.AppointmentWhereInput = params.includeHistory
      ? { OR: ownershipConditions }
      : {
          OR: ownershipConditions,
          status: APPOINTMENT_STATUS.SCHEDULED,
          startAt: { gte: params.now },
        };

    const rows = await this.prismaClient.appointment.findMany({
      where,
      include: APPOINTMENT_INCLUDE,
      orderBy: {
        startAt: params.includeHistory ? 'desc' : 'asc',
      },
    });

    return rows.map(toAppointmentRecord);
  }

  public async findById(id: string): Promise<AppointmentRecord | null> {
    const row = await this.prismaClient.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_INCLUDE,
    });

    return row ? toAppointmentRecord(row) : null;
  }

  public async findByPhoneAndStartAt(
    customerPhone: string,
    startAt: Date,
  ): Promise<AppointmentRecord[]> {
    const rows = await this.prismaClient.appointment.findMany({
      where: {
        customerPhone,
        startAt,
      },
      include: APPOINTMENT_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return rows.map(toAppointmentRecord);
  }

  public async markAsCancelled(
    id: string,
    cancelledAt: Date,
  ): Promise<AppointmentRecord> {
    const updated = await this.prismaClient.appointment.update({
      where: { id },
      data: {
        status: APPOINTMENT_STATUS.CANCELLED,
        cancelledAt,
      },
      include: APPOINTMENT_INCLUDE,
    });

    return toAppointmentRecord(updated);
  }
}
