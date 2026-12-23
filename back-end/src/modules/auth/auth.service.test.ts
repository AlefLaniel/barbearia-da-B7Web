import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { verifyJwt } from '../../shared/security/jwt-token.js';
import { hashPassword } from '../../shared/security/password-hasher.js';
import { AuthService } from './auth.service.js';
import type {
  AuthRepository,
  AuthUserWithPasswordRecord,
  CreateCustomerUserData,
  PublicUserRecord,
  UserRole,
} from './auth.types.js';

const TEST_JWT_SECRET = 'unit-test-jwt-secret-key-with-minimum-32-chars';

class InMemoryAuthRepository implements AuthRepository {
  private readonly users = new Map<string, AuthUserWithPasswordRecord>();

  public async findByEmailWithPassword(
    email: string,
  ): Promise<AuthUserWithPasswordRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  public async findPublicById(id: string): Promise<PublicUserRecord | null> {
    const user = this.users.get(id);
    if (!user) {
      return null;
    }

    const { passwordHash: _ignored, ...publicUser } = user;
    return publicUser;
  }

  public async createCustomer(
    data: CreateCustomerUserData,
  ): Promise<PublicUserRecord> {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const created: AuthUserWithPasswordRecord = {
      id: randomUUID(),
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: data.passwordHash,
      role: 'CUSTOMER',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(created.id, created);
    const { passwordHash: _ignored, ...publicUser } = created;
    return publicUser;
  }

  public async seedUser(params: {
    name: string;
    email: string;
    phone: string;
    plainPassword: string;
    role: UserRole;
    isActive: boolean;
  }): Promise<AuthUserWithPasswordRecord> {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const record: AuthUserWithPasswordRecord = {
      id: randomUUID(),
      name: params.name,
      email: params.email.toLowerCase(),
      phone: params.phone,
      passwordHash: await hashPassword(params.plainPassword),
      role: params.role,
      isActive: params.isActive,
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(record.id, record);
    return record;
  }

  public setUserActiveState(id: string, isActive: boolean): void {
    const current = this.users.get(id);
    if (current) {
      this.users.set(id, { ...current, isActive });
    }
  }
}

describe('AuthService (Unidade)', () => {
  let repository: InMemoryAuthRepository;
  let service: AuthService;
  const fixedNow = new Date('2026-12-23T15:00:00.000Z');

  beforeEach(() => {
    repository = new InMemoryAuthRepository();
    service = new AuthService(repository, {
      jwtSecret: TEST_JWT_SECRET,
      jwtExpiresInSeconds: 3600,
      nowProvider: () => fixedNow,
    });
  });

  it('deve registrar novo cliente com role fixo CUSTOMER, normalizando e-mail e telefone e sem expor passwordHash', async () => {
    const payloadWithExtraRole = {
      name: '  Carlos Pereira  ',
      email: '  CARLOS.PEREIRA@Email.COM ',
      phone: '(11) 98888-7777',
      password: 'MinhaSenhaSegura123',
      role: 'ADMIN',
    };

    const result = await service.register(payloadWithExtraRole);

    expect(result.user.name).toBe('Carlos Pereira');
    expect(result.user.email).toBe('carlos.pereira@email.com');
    expect(result.user.phone).toBe('11988887777');
    expect(result.user.role).toBe('CUSTOMER');
    expect(result.user.isActive).toBe(true);
    expect('passwordHash' in result.user).toBe(false);

    const claims = verifyJwt(result.token, {
      secret: TEST_JWT_SECRET,
      now: fixedNow,
    });
    expect(claims.sub).toBe(result.user.id);
    expect(claims.role).toBe('CUSTOMER');
    expect(claims.email).toBe('carlos.pereira@email.com');
    expect(claims.name).toBe('Carlos Pereira');
  });

  it('deve retornar 409 EMAIL_ALREADY_EXISTS ao tentar cadastrar e-mail duplicado (case-insensitive)', async () => {
    await service.register({
      name: 'Cliente Um',
      email: 'duplicado@email.com',
      phone: '11988887777',
      password: 'SenhaValida123',
    });

    await expect(
      service.register({
        name: 'Cliente Dois',
        email: '  DUPLICADO@EMAIL.COM ',
        phone: '11977776666',
        password: 'OutraSenha123',
      }),
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'EMAIL_ALREADY_EXISTS',
      statusCode: 409,
    });
  });

  it('deve rejeitar cadastro com senha menor que 6 caracteres ou telefone inválido com 400 VALIDATION_ERROR', async () => {
    await expect(
      service.register({
        name: 'João',
        email: 'joao@email.com',
        phone: '11999998888',
        password: '12345',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });

    await expect(
      service.register({
        name: 'João',
        email: 'joao@email.com',
        phone: '123',
        password: 'SenhaValida123',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });
  });

  it('deve autenticar usuário ativo no login e retornar 401 INVALID_CREDENTIALS para e-mail inexistente ou senha incorreta', async () => {
    await repository.seedUser({
      name: 'Funcionário B7',
      email: 'funcionario@barbeariab7.local',
      phone: '11999990002',
      plainPassword: 'Func@123',
      role: 'EMPLOYEE',
      isActive: true,
    });

    const session = await service.login({
      email: '  FUNCIONARIO@barbeariab7.local ',
      password: 'Func@123',
    });

    expect(session.user.role).toBe('EMPLOYEE');
    expect('passwordHash' in session.user).toBe(false);
    expect(
      verifyJwt(session.token, { secret: TEST_JWT_SECRET, now: fixedNow }).role,
    ).toBe('EMPLOYEE');

    await expect(
      service.login({
        email: 'funcionario@barbeariab7.local',
        password: 'SenhaErrada',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      statusCode: 401,
    });

    await expect(
      service.login({
        email: 'inexistente@barbeariab7.local',
        password: 'Func@123',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      statusCode: 401,
    });
  });

  it('deve retornar 403 USER_INACTIVE quando conta desativada informar senha correta (e 401 se senha estiver errada)', async () => {
    await repository.seedUser({
      name: 'Ex-Funcionário',
      email: 'inativo@barbeariab7.local',
      phone: '11999990099',
      plainPassword: 'SenhaCorreta123',
      role: 'EMPLOYEE',
      isActive: false,
    });

    await expect(
      service.login({
        email: 'inativo@barbeariab7.local',
        password: 'SenhaErrada123',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      statusCode: 401,
    });

    await expect(
      service.login({
        email: 'inativo@barbeariab7.local',
        password: 'SenhaCorreta123',
      }),
    ).rejects.toMatchObject({
      code: 'USER_INACTIVE',
      statusCode: 403,
    });
  });

  it('deve retornar perfil em getProfile apenas para usuário existente e ativo', async () => {
    const seeded = await repository.seedUser({
      name: 'Admin B7',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      role: 'ADMIN',
      isActive: true,
    });

    const profile = await service.getProfile(seeded.id);
    expect(profile.id).toBe(seeded.id);
    expect('passwordHash' in profile).toBe(false);

    repository.setUserActiveState(seeded.id, false);

    await expect(service.getProfile(seeded.id)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      statusCode: 401,
    });

    await expect(service.getProfile(randomUUID())).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      statusCode: 401,
    });
  });
});
