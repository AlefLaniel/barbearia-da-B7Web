import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrismaClient } from '../../infra/database/prisma-client.js';
import { AppError } from '../../shared/errors/app-error.js';
import type {
  CreateUserData,
  FindManyUsersRepositoryParams,
  PublicUserRecord,
  UpdateUserData,
  UserRole,
  UsersRepository,
} from './users.types.js';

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

type PrismaPublicUserRow = Prisma.UserGetPayload<{
  select: typeof PUBLIC_USER_SELECT;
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

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prismaClient: PrismaClient = defaultPrismaClient) {}

  public async findMany(
    params: FindManyUsersRepositoryParams,
  ): Promise<PublicUserRecord[]> {
    const whereClause: Prisma.UserWhereInput = {
      ...(params.role !== undefined ? { role: params.role } : {}),
      ...(params.includeInactive ? {} : { isActive: true }),
    };

    const rows = await this.prismaClient.user.findMany({
      where: whereClause,
      select: PUBLIC_USER_SELECT,
      orderBy: { name: 'asc' },
    });

    return rows.map(toPublicUserRecord);
  }

  public async findById(id: string): Promise<PublicUserRecord | null> {
    const row = await this.prismaClient.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });

    return row ? toPublicUserRecord(row) : null;
  }

  public async findByEmail(email: string): Promise<PublicUserRecord | null> {
    const row = await this.prismaClient.user.findUnique({
      where: { email },
      select: PUBLIC_USER_SELECT,
    });

    return row ? toPublicUserRecord(row) : null;
  }

  public async create(data: CreateUserData): Promise<PublicUserRecord> {
    try {
      const created = await this.prismaClient.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          passwordHash: data.passwordHash,
          role: data.role,
          isActive: data.isActive,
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

  public async update(id: string, data: UpdateUserData): Promise<PublicUserRecord> {
    try {
      const updated = await this.prismaClient.user.update({
        where: { id },
        data,
        select: PUBLIC_USER_SELECT,
      });

      return toPublicUserRecord(updated);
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
