import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { env } from '../../src/config/env.js';
import { normalizePhone } from '../../src/shared/contact/phone-normalizer.js';
import {
  signJwt,
  type UserRole,
} from '../../src/shared/security/jwt-token.js';
import { hashPassword } from '../../src/shared/security/password-hasher.js';

export const DEFAULT_TEST_JWT_SECRET = env.JWT_SECRET;
export const DEFAULT_TEST_JWT_EXPIRES_IN_SECONDS = 86400 * 30;

export interface AuthenticatedTestUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  plainPassword: string;
  token: string;
  authHeader: {
    authorization: string;
  };
}

export interface CreateAuthenticatedTestUserOptions {
  role?: UserRole;
  name?: string;
  email?: string;
  phone?: string;
  plainPassword?: string;
  isActive?: boolean;
  jwtSecret?: string;
  expiresInSeconds?: number;
  now?: Date;
}

export interface StandardTestRoleActors {
  admin: AuthenticatedTestUser;
  employee: AuthenticatedTestUser;
  customer: AuthenticatedTestUser;
  otherCustomer: AuthenticatedTestUser;
}

function defaultPhoneForRole(role: UserRole): string {
  if (role === 'ADMIN') {
    return '11999990001';
  }
  if (role === 'EMPLOYEE') {
    return '11999990002';
  }
  return '11999990003';
}

function defaultNameForRole(role: UserRole): string {
  if (role === 'ADMIN') {
    return 'Administrador Teste';
  }
  if (role === 'EMPLOYEE') {
    return 'Funcionário Teste';
  }
  return 'Cliente Teste';
}

const cachedPasswordHashes = new Map<string, Promise<string>>();

function getCachedPasswordHash(plainPassword: string): Promise<string> {
  const cached = cachedPasswordHashes.get(plainPassword);
  if (cached) {
    return cached;
  }

  const hashPromise = hashPassword(plainPassword);
  cachedPasswordHashes.set(plainPassword, hashPromise);
  return hashPromise;
}

export async function createAuthenticatedTestUser(
  prisma: PrismaClient,
  options: CreateAuthenticatedTestUserOptions = {},
): Promise<AuthenticatedTestUser> {
  const role: UserRole = options.role ?? 'CUSTOMER';
  const uniqueSuffix = randomUUID().slice(0, 8);
  const name = (options.name ?? defaultNameForRole(role)).trim();
  const email = (
    options.email ?? `${role.toLowerCase()}.${uniqueSuffix}@barbeariab7.local`
  )
    .trim()
    .toLowerCase();
  const phone = normalizePhone(options.phone ?? defaultPhoneForRole(role));
  const plainPassword = options.plainPassword ?? 'SenhaForte@123';
  const isActive = options.isActive ?? true;

  const createdUser = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash: await getCachedPasswordHash(plainPassword),
      role,
      isActive,
    },
  });

  const token = signJwt(
    {
      sub: createdUser.id,
      role,
      email: createdUser.email,
      name: createdUser.name,
    },
    {
      secret: options.jwtSecret ?? DEFAULT_TEST_JWT_SECRET,
      expiresInSeconds:
        options.expiresInSeconds ?? DEFAULT_TEST_JWT_EXPIRES_IN_SECONDS,
      now: options.now,
    },
  );

  return {
    id: createdUser.id,
    name: createdUser.name,
    email: createdUser.email,
    phone: createdUser.phone,
    role,
    isActive: createdUser.isActive,
    plainPassword,
    token,
    authHeader: {
      authorization: `Bearer ${token}`,
    },
  };
}

export async function createStandardTestRoleActors(
  prisma: PrismaClient,
  options: { jwtSecret?: string; now?: Date } = {},
): Promise<StandardTestRoleActors> {
  const [admin, employee, customer, otherCustomer] = await Promise.all([
    createAuthenticatedTestUser(prisma, {
      role: 'ADMIN',
      name: 'Admin Barbearia',
      email: 'admin@barbeariab7.local',
      phone: '11999990001',
      plainPassword: 'Admin@123',
      jwtSecret: options.jwtSecret,
      now: options.now,
    }),
    createAuthenticatedTestUser(prisma, {
      role: 'EMPLOYEE',
      name: 'Funcionário Barbearia',
      email: 'funcionario@barbeariab7.local',
      phone: '11999990002',
      plainPassword: 'Func@123',
      jwtSecret: options.jwtSecret,
      now: options.now,
    }),
    createAuthenticatedTestUser(prisma, {
      role: 'CUSTOMER',
      name: 'Cliente Principal',
      email: 'cliente@barbeariab7.local',
      phone: '11999990003',
      plainPassword: 'Cliente@123',
      jwtSecret: options.jwtSecret,
      now: options.now,
    }),
    createAuthenticatedTestUser(prisma, {
      role: 'CUSTOMER',
      name: 'Outro Cliente',
      email: 'outro.cliente@barbeariab7.local',
      phone: '11999990004',
      plainPassword: 'Cliente@456',
      jwtSecret: options.jwtSecret,
      now: options.now,
    }),
  ]);

  return { admin, employee, customer, otherCustomer };
}
