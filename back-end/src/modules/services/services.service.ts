import { AppError } from '../../shared/errors/app-error.js';
import {
  createServiceBodySchema,
  updateServiceBodySchema,
} from './services.schema.js';
import type {
  CreateServiceInput,
  ListServicesFilter,
  ServiceRecord,
  ServicesRepository,
  UpdateServiceInput,
} from './services.types.js';

export class ServicesService {
  constructor(private readonly servicesRepository: ServicesRepository) {}

  public async listServices(filter: ListServicesFilter = {}): Promise<ServiceRecord[]> {
    const includeInactive = filter.includeInactive ?? false;
    const services = await this.servicesRepository.findMany({ includeInactive });

    return [...services].sort((first, second) =>
      first.name.localeCompare(second.name, 'pt-BR', { sensitivity: 'base' }),
    );
  }

  public async createService(input: CreateServiceInput): Promise<ServiceRecord> {
    const parsed = createServiceBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_SERVICE_DATA', message);
    }

    return this.servicesRepository.create({
      name: parsed.data.name,
      durationMinutes: parsed.data.durationMinutes,
      priceInCents: parsed.data.priceInCents,
      description: parsed.data.description,
    });
  }

  public async updateService(
    id: string,
    input: UpdateServiceInput,
  ): Promise<ServiceRecord> {
    const parsed = updateServiceBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_SERVICE_DATA', message);
    }

    await this.ensureServiceExists(id);

    return this.servicesRepository.update(id, parsed.data);
  }

  public async deactivateService(id: string): Promise<ServiceRecord> {
    await this.ensureServiceExists(id);

    return this.servicesRepository.update(id, { isActive: false });
  }

  public async activateService(id: string): Promise<ServiceRecord> {
    await this.ensureServiceExists(id);

    return this.servicesRepository.update(id, { isActive: true });
  }

  private async ensureServiceExists(id: string): Promise<ServiceRecord> {
    const existingService = await this.servicesRepository.findById(id);

    if (!existingService) {
      throw AppError.notFound('SERVICE_NOT_FOUND', 'Serviço não encontrado.');
    }

    return existingService;
  }
}
