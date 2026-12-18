import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import type {
  CreateServiceData,
  ListServicesFilter,
  ServiceRecord,
  ServicesRepository,
  UpdateServiceData,
} from './services.types.js';

export class PrismaServicesRepository implements ServicesRepository {
  constructor(private readonly prismaClient: PrismaClient = defaultPrismaClient) {}

  public async findMany(filter: Required<ListServicesFilter>): Promise<ServiceRecord[]> {
    return this.prismaClient.service.findMany({
      where: filter.includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  public async findById(id: string): Promise<ServiceRecord | null> {
    return this.prismaClient.service.findUnique({
      where: { id },
    });
  }

  public async create(data: CreateServiceData): Promise<ServiceRecord> {
    return this.prismaClient.service.create({
      data: {
        name: data.name,
        durationMinutes: data.durationMinutes,
        priceInCents: data.priceInCents,
        description: data.description,
        isActive: true,
      },
    });
  }

  public async update(id: string, data: UpdateServiceData): Promise<ServiceRecord> {
    return this.prismaClient.service.update({
      where: { id },
      data,
    });
  }
}
