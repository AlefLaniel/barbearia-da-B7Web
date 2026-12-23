import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { UserRole } from '../../shared/security/jwt-token.js';
import type {
  AuthRepository,
  AuthUserWithPasswordRecord,
  CreateCustomerUserData,
  PublicUserRecord,
} from './auth.types.js';

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.UserSelect;

const USER_WITH_PASSWORD_SELECT = {
  ...PUBLIC_USER_SELECT,
  passwordHash: true,
} as const satisfies Prisma.UserSelect;

type PrismaPublicUserRow = Prisma.UserGetPayload<{
  select: typeof PUBLIC_USER_SELECT;
}>;

type PrismaUserWithPasswordRow = Prisma.UserGetPayload<{
  select: typeof USER_WITH_PASSWORD_SELECT;
}>;

function toPublicUserRecord(row: PrismaPublicUserRow): PublicUserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role as UserRole,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toUserWithPasswordRecord(
  row: PrismaUserWithPasswordRow,
): AuthUserWithPasswordRecord {
  return {
    ...toPublicUserRecord(row),
    passwordHash: row.passwordHash,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prismaClient: PrismaClient = defaultPrismaClient) {}

  public async findByEmailWithPassword(
    email: string,
  ): Promise<AuthUserWithPasswordRecord | null> {
    const row = await this.prismaClient.user.findUnique({
      where: { email },
      select: USER_WITH_PASSWORD_SELECT,
    });

    return row ? toUserWithPasswordRecord(row) : null;
  }

  public async findPublicById(id: string): Promise<PublicUserRecord | null> {
    const row = await this.prismaClient.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });

    return row ? toPublicUserRecord(row) : null;
  }

  public async createCustomer(
    data: CreateCustomerUserData,
  ): Promise<PublicUserRecord> {
    try {
      const created = await this.prismaClient.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          passwordHash: data.passwordHash,
          role: 'CUSTOMER',
          isActive: true,
        },
        select: PUBLIC_USER_SELECT,
      });

      return toPublicUserRecord(created);
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw AppError.conflict(
          'EMAIL_ALREADY_EXISTS',
          'Já existe uma conta cadastrada com este e-mail.',
        );
      }

      throw error;
    }
  }
}
