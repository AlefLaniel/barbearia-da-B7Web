import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ServicesService } from './services.service.js';
import type {
  CreateServiceData,
  ListServicesFilter,
  ServiceRecord,
  ServicesRepository,
  UpdateServiceData,
} from './services.types.js';

class InMemoryServicesRepository implements ServicesRepository {
  private readonly items = new Map<string, ServiceRecord>();

  public async findMany(filter: Required<ListServicesFilter>): Promise<ServiceRecord[]> {
    const all = Array.from(this.items.values());

    return filter.includeInactive ? all : all.filter((item) => item.isActive);
  }

  public async findById(id: string): Promise<ServiceRecord | null> {
    return this.items.get(id) ?? null;
  }

  public async create(data: CreateServiceData): Promise<ServiceRecord> {
    const now = new Date();
    const record: ServiceRecord = {
      id: randomUUID(),
      name: data.name,
      durationMinutes: data.durationMinutes,
      priceInCents: data.priceInCents,
      description: data.description,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.items.set(record.id, record);
    return record;
  }

  public async update(id: string, data: UpdateServiceData): Promise<ServiceRecord> {
    const current = this.items.get(id);
    if (!current) {
      throw new Error(`Record ${id} not found in InMemoryServicesRepository`);
    }

    const updated: ServiceRecord = {
      ...current,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.durationMinutes !== undefined
        ? { durationMinutes: data.durationMinutes }
        : {}),
      ...(data.priceInCents !== undefined ? { priceInCents: data.priceInCents } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date(),
    };

    this.items.set(id, updated);
    return updated;
  }
}

describe('ServicesService (Unidade)', () => {
  let repository: InMemoryServicesRepository;
  let service: ServicesService;

  beforeEach(() => {
    repository = new InMemoryServicesRepository();
    service = new ServicesService(repository);
  });

  it('deve cadastrar um serviço ativo normalizando nome e descrição opcional', async () => {
    const created = await service.createService({
      name: '  Corte Degradê  ',
      durationMinutes: 45,
      priceInCents: 5000,
      description: '  Acabamento na navalha  ',
    });

    expect(created.id).toBeDefined();
    expect(created.name).toBe('Corte Degradê');
    expect(created.durationMinutes).toBe(45);
    expect(created.priceInCents).toBe(5000);
    expect(created.description).toBe('Acabamento na navalha');
    expect(created.isActive).toBe(true);

    const withoutDescription = await service.createService({
      name: 'Sobrancelha',
      durationMinutes: 15,
      priceInCents: 1500,
      description: '   ',
    });

    expect(withoutDescription.description).toBeNull();
  });

  it('deve listar apenas serviços ativos por padrão em ordem alfabética e incluir inativos quando solicitado', async () => {
    const corte = await service.createService({
      name: 'Corte Clássico',
      durationMinutes: 30,
      priceInCents: 4500,
    });
    const barba = await service.createService({
      name: 'Barba Terapia',
      durationMinutes: 30,
      priceInCents: 3500,
    });
    const acabamento = await service.createService({
      name: 'Acabamento',
      durationMinutes: 15,
      priceInCents: 2000,
    });

    await service.deactivateService(barba.id);

    const activeOnly = await service.listServices();
    expect(activeOnly.map((item) => item.id)).toEqual([acabamento.id, corte.id]);

    const allServices = await service.listServices({ includeInactive: true });
    expect(allServices.map((item) => item.id)).toEqual([
      acabamento.id,
      barba.id,
      corte.id,
    ]);
  });

  it('deve rejeitar cadastro com duração inválida (<= 0 ou fora dos limites) ou preço negativo', async () => {
    await expect(
      service.createService({
        name: 'Serviço Inválido',
        durationMinutes: 0,
        priceInCents: 3000,
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_SERVICE_DATA',
      statusCode: 400,
    });

    await expect(
      service.createService({
        name: 'Serviço Preço Negativo',
        durationMinutes: 30,
        priceInCents: -100,
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_SERVICE_DATA',
      statusCode: 400,
    });
  });

  it('deve atualizar parcialmente os campos de um serviço existente e permitir limpar descrição', async () => {
    const created = await service.createService({
      name: 'Corte Simples',
      durationMinutes: 30,
      priceInCents: 4000,
      description: 'Descrição inicial',
    });

    const updated = await service.updateService(created.id, {
      priceInCents: 4800,
      description: null,
    });

    expect(updated.name).toBe('Corte Simples');
    expect(updated.durationMinutes).toBe(30);
    expect(updated.priceInCents).toBe(4800);
    expect(updated.description).toBeNull();
  });

  it('deve rejeitar atualização vazia sem campos informados com erro 400', async () => {
    const created = await service.createService({
      name: 'Corte Simples',
      durationMinutes: 30,
      priceInCents: 4000,
    });

    await expect(service.updateService(created.id, {})).rejects.toMatchObject({
      name: 'AppError',
      code: 'INVALID_SERVICE_DATA',
      statusCode: 400,
    });
  });

  it('deve desativar e reativar um serviço preservando seu registro', async () => {
    const created = await service.createService({
      name: 'Combo Especial',
      durationMinutes: 60,
      priceInCents: 7500,
    });

    const deactivated = await service.deactivateService(created.id);
    expect(deactivated.isActive).toBe(false);

    const reactivated = await service.activateService(created.id);
    expect(reactivated.isActive).toBe(true);
  });

  it('deve lançar 404 SERVICE_NOT_FOUND ao editar, desativar ou reativar serviço inexistente', async () => {
    const nonExistentId = randomUUID();

    await expect(
      service.updateService(nonExistentId, { name: 'Novo Nome' }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SERVICE_NOT_FOUND',
      statusCode: 404,
    });

    await expect(service.deactivateService(nonExistentId)).rejects.toMatchObject({
      name: 'AppError',
      code: 'SERVICE_NOT_FOUND',
      statusCode: 404,
    });

    await expect(service.activateService(nonExistentId)).rejects.toMatchObject({
      name: 'AppError',
      code: 'SERVICE_NOT_FOUND',
      statusCode: 404,
    });
  });
});
