import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  hashPassword,
  verifyPassword,
} from '../../shared/security/password-hasher.js';
import { UsersService } from './users.service.js';
import type {
  CreateUserData,
  FindManyUsersRepositoryParams,
  PublicUserRecord,
  UpdateUserData,
  UserRole,
  UsersRepository,
} from './users.types.js';

interface StoredUserRecord extends PublicUserRecord {
  passwordHash: string;
}

class InMemoryUsersRepository implements UsersRepository {
  private readonly items = new Map<string, StoredUserRecord>();

  private toPublicRecord(record: StoredUserRecord): PublicUserRecord {
    const { passwordHash: _ignored, ...publicUser } = record;
    return publicUser;
  }

  public async findMany(
    params: FindManyUsersRepositoryParams,
  ): Promise<PublicUserRecord[]> {
    const all = Array.from(this.items.values());

    return all
      .filter((user) => {
        if (!params.includeInactive && !user.isActive) {
          return false;
        }
        if (params.role !== undefined && user.role !== params.role) {
          return false;
        }
        return true;
      })
      .map((user) => this.toPublicRecord(user));
  }

  public async findById(id: string): Promise<PublicUserRecord | null> {
    const found = this.items.get(id);
    return found ? this.toPublicRecord(found) : null;
  }

  public async findByEmail(email: string): Promise<PublicUserRecord | null> {
    for (const user of this.items.values()) {
      if (user.email === email) {
        return this.toPublicRecord(user);
      }
    }
    return null;
  }

  public async create(data: CreateUserData): Promise<PublicUserRecord> {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const created: StoredUserRecord = {
      id: randomUUID(),
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: data.passwordHash,
      role: data.role,
      isActive: data.isActive,
      createdAt: now,
      updatedAt: now,
    };

    this.items.set(created.id, created);
    return this.toPublicRecord(created);
  }

  public async update(
    id: string,
    data: UpdateUserData,
  ): Promise<PublicUserRecord> {
    const current = this.items.get(id);
    if (!current) {
      throw new Error(`User ${id} not found in InMemoryUsersRepository`);
    }

    const updated: StoredUserRecord = {
      ...current,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.role !== undefined ? { role: data.role } : {}),
      ...(data.passwordHash !== undefined
        ? { passwordHash: data.passwordHash }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date('2026-12-23T12:30:00.000Z'),
    };

    this.items.set(id, updated);
    return this.toPublicRecord(updated);
  }

  public async seedUser(params: {
    name: string;
    email: string;
    phone: string;
    plainPassword: string;
    role: UserRole;
    isActive?: boolean;
  }): Promise<StoredUserRecord> {
    const now = new Date('2026-12-23T10:00:00.000Z');
    const record: StoredUserRecord = {
      id: randomUUID(),
      name: params.name,
      email: params.email.toLowerCase(),
      phone: params.phone,
      passwordHash: await hashPassword(params.plainPassword),
      role: params.role,
      isActive: params.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };

    this.items.set(record.id, record);
    return record;
  }

  public getRawStoredUser(id: string): StoredUserRecord | undefined {
    return this.items.get(id);
  }
}

describe('UsersService (Unidade)', () => {
  let repository: InMemoryUsersRepository;
  let service: UsersService;
  let actorAdmin: StoredUserRecord;

  beforeEach(async () => {
    repository = new InMemoryUsersRepository();
    service = new UsersService(repository);
    actorAdmin = await repository.seedUser({
      name: 'Admin Principal',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
      isActive: true,
    });
  });

  it('deve criar usuário com role padrão EMPLOYEE (ou ADMIN explícito), normalizando dados e sem expor passwordHash', async () => {
    const defaultEmployee = await service.createUser({
      name: '  Marcos Barbeiro  ',
      email: '  MARCOS@BarbeariaB7.local ',
      phone: '(11) 97777-6666',
      password: 'SenhaInicial123',
    });

    expect(defaultEmployee.name).toBe('Marcos Barbeiro');
    expect(defaultEmployee.email).toBe('marcos@barbeariab7.local');
    expect(defaultEmployee.phone).toBe('11977776666');
    expect(defaultEmployee.role).toBe('EMPLOYEE');
    expect(defaultEmployee.isActive).toBe(true);
    expect('passwordHash' in defaultEmployee).toBe(false);

    const rawStored = repository.getRawStoredUser(defaultEmployee.id);
    expect(rawStored).toBeDefined();
    expect(
      await verifyPassword('SenhaInicial123', rawStored!.passwordHash),
    ).toBe(true);

    const secondAdmin = await service.createUser({
      name: 'Fernanda Gestora',
      email: 'fernanda@barbeariab7.local',
      phone: '11966665555',
      password: 'AdminForte123',
      role: 'ADMIN',
    });

    expect(secondAdmin.role).toBe('ADMIN');
    expect('passwordHash' in secondAdmin).toBe(false);
  });

  it('deve rejeitar criação com e-mail duplicado (409 EMAIL_ALREADY_EXISTS) ou role CUSTOMER/dados inválidos (400)', async () => {
    await expect(
      service.createUser({
        name: 'Outro Admin',
        email: '  ADMIN@barbeariab7.local ',
        phone: '11955554444',
        password: 'SenhaValida123',
        role: 'ADMIN',
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'EMAIL_ALREADY_EXISTS',
      statusCode: 409,
    });

    await expect(
      service.createUser({
        name: 'Tentativa Cliente',
        email: 'cliente@barbeariab7.local',
        phone: '11955554444',
        password: 'SenhaValida123',
        role: 'CUSTOMER' as unknown as 'EMPLOYEE',
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });

    await expect(
      service.createUser({
        name: 'Senha Curta',
        email: 'curta@barbeariab7.local',
        phone: '11955554444',
        password: '123',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });
  });

  it('deve listar usuários ordenados alfabeticamente por nome e combinar filtros role, includeInactive e search', async () => {
    await repository.seedUser({
      name: 'Zeca Barbeiro',
      email: 'zeca@barbeariab7.local',
      phone: '11988881111',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: true,
    });
    await repository.seedUser({
      name: 'Álvaro Funcionário',
      email: 'alvaro@barbeariab7.local',
      phone: '11977772222',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: true,
    });
    await repository.seedUser({
      name: 'Bruno Ex-Equipe',
      email: 'bruno.inativo@barbeariab7.local',
      phone: '11966663333',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: false,
    });
    await repository.seedUser({
      name: 'Carla Cliente',
      email: 'carla.cliente@email.com',
      phone: '21955554444',
      plainPassword: 'Cliente@123',
      role: 'CUSTOMER',
      isActive: true,
    });

    const defaultActive = await service.listUsers();
    expect(defaultActive.map((u) => u.name)).toEqual([
      'Admin Principal',
      'Álvaro Funcionário',
      'Carla Cliente',
      'Zeca Barbeiro',
    ]);
    for (const user of defaultActive) {
      expect('passwordHash' in user).toBe(false);
    }

    const allEmployees = await service.listUsers({
      role: 'EMPLOYEE',
      includeInactive: true,
    });
    expect(allEmployees.map((u) => u.name)).toEqual([
      'Álvaro Funcionário',
      'Bruno Ex-Equipe',
      'Zeca Barbeiro',
    ]);

    const searchByNameCaseInsensitive = await service.listUsers({
      search: 'ÁLVARO',
    });
    expect(searchByNameCaseInsensitive).toHaveLength(1);
    expect(searchByNameCaseInsensitive[0]?.email).toBe(
      'alvaro@barbeariab7.local',
    );

    const searchByEmail = await service.listUsers({
      includeInactive: true,
      search: 'BRUNO.INATIVO',
    });
    expect(searchByEmail).toHaveLength(1);
    expect(searchByEmail[0]?.name).toBe('Bruno Ex-Equipe');

    const searchByFormattedPhone = await service.listUsers({
      search: '(21) 95555',
    });
    expect(searchByFormattedPhone).toHaveLength(1);
    expect(searchByFormattedPhone[0]?.name).toBe('Carla Cliente');
  });

  it('deve atualizar parcialmente dados e senha opcional, permitindo manter o próprio e-mail e barrando conflito com terceiros', async () => {
    const employee = await repository.seedUser({
      name: 'Lucas Barbeiro',
      email: 'lucas@barbeariab7.local',
      phone: '11944443333',
      plainPassword: 'SenhaAntiga123',
      role: 'EMPLOYEE',
    });

    const updatedWithoutPasswordChange = await service.updateUser(
      employee.id,
      {
        name: '  Lucas Silva  ',
        email: 'LUCAS@barbeariab7.local',
        phone: '(11) 94444-9999',
      },
      actorAdmin.id,
    );

    expect(updatedWithoutPasswordChange.name).toBe('Lucas Silva');
    expect(updatedWithoutPasswordChange.email).toBe('lucas@barbeariab7.local');
    expect(updatedWithoutPasswordChange.phone).toBe('11944449999');
    expect('passwordHash' in updatedWithoutPasswordChange).toBe(false);
    expect(
      await verifyPassword(
        'SenhaAntiga123',
        repository.getRawStoredUser(employee.id)!.passwordHash,
      ),
    ).toBe(true);

    const updatedWithNewPassword = await service.updateUser(
      employee.id,
      {
        role: 'ADMIN',
        password: 'NovaSenhaForte456',
      },
      actorAdmin.id,
    );

    expect(updatedWithNewPassword.role).toBe('ADMIN');
    expect(
      await verifyPassword(
        'SenhaAntiga123',
        repository.getRawStoredUser(employee.id)!.passwordHash,
      ),
    ).toBe(false);
    expect(
      await verifyPassword(
        'NovaSenhaForte456',
        repository.getRawStoredUser(employee.id)!.passwordHash,
      ),
    ).toBe(true);

    await expect(
      service.updateUser(
        employee.id,
        { email: 'ADMIN@barbeariab7.local' },
        actorAdmin.id,
      ),
    ).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_EXISTS',
      statusCode: 409,
    });

    await expect(
      service.updateUser(employee.id, {}, actorAdmin.id),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });
  });

  it('deve bloquear com 422 SELF_ACTION_FORBIDDEN auto-desativação ou auto-rebaixamento de role pelo ADMIN logado', async () => {
    await expect(
      service.deactivateUser(actorAdmin.id, actorAdmin.id),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SELF_ACTION_FORBIDDEN',
      statusCode: 422,
    });

    await expect(
      service.updateUser(
        actorAdmin.id,
        { role: 'EMPLOYEE' },
        actorAdmin.id,
      ),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SELF_ACTION_FORBIDDEN',
      statusCode: 422,
    });

    await expect(
      service.updateUser(
        actorAdmin.id,
        { role: 'CUSTOMER' },
        actorAdmin.id,
      ),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'SELF_ACTION_FORBIDDEN',
      statusCode: 422,
    });

    // Deve permitir que o ADMIN atualize os próprios dados cadastrais mantendo role ADMIN
    const selfUpdated = await service.updateUser(
      actorAdmin.id,
      {
        name: 'Admin Principal Atualizado',
        role: 'ADMIN',
      },
      actorAdmin.id,
    );

    expect(selfUpdated.name).toBe('Admin Principal Atualizado');
    expect(selfUpdated.role).toBe('ADMIN');
  });

  it('deve desativar e reativar outros usuários e retornar 404 USER_NOT_FOUND para UUID inexistente', async () => {
    const employee = await repository.seedUser({
      name: 'Rafael Equipe',
      email: 'rafael@barbeariab7.local',
      phone: '11933332222',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
    });

    const deactivated = await service.deactivateUser(
      employee.id,
      actorAdmin.id,
    );
    expect(deactivated.isActive).toBe(false);
    expect('passwordHash' in deactivated).toBe(false);

    const reactivated = await service.activateUser(employee.id);
    expect(reactivated.isActive).toBe(true);
    expect('passwordHash' in reactivated).toBe(false);

    const unknownId = randomUUID();

    await expect(
      service.updateUser(unknownId, { name: 'Inexistente' }, actorAdmin.id),
    ).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
      statusCode: 404,
    });

    await expect(
      service.deactivateUser(unknownId, actorAdmin.id),
    ).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
      statusCode: 404,
    });

    await expect(service.activateUser(unknownId)).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
      statusCode: 404,
    });
  });
});
