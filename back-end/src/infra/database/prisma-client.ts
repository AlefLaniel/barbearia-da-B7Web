import { PrismaClient } from '@prisma/client';
import { env } from '../../config/env.js';

const globalForPrisma = globalThis as unknown as {
  prismaClient?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.prismaClient ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prismaClient = prisma;
}
