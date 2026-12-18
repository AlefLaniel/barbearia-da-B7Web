import { randomUUID } from 'node:crypto';
import { readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

export interface IsolatedSqliteTestDatabase {
  prisma: PrismaClient;
  databaseFilePath: string;
  cleanup: () => Promise<void>;
}

const MIGRATIONS_ROOT_DIR = path.resolve(__dirname, '../../prisma/migrations');

function splitSqlStatements(sqlContent: string): string[] {
  return sqlContent
    .split(';')
    .map((chunk) =>
      chunk
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement.length > 0);
}

async function applyPrismaMigrations(prisma: PrismaClient): Promise<void> {
  const entries = await readdir(MIGRATIONS_ROOT_DIR, { withFileTypes: true });
  const migrationDirectories = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((first, second) => first.localeCompare(second));

  for (const directoryName of migrationDirectories) {
    const migrationSqlPath = path.join(
      MIGRATIONS_ROOT_DIR,
      directoryName,
      'migration.sql',
    );
    const sqlContent = await readFile(migrationSqlPath, 'utf-8');
    const statements = splitSqlStatements(sqlContent);

    for (const statement of statements) {
      await prisma.$executeRawUnsafe(statement);
    }
  }
}

export async function createIsolatedSqliteTestDatabase(): Promise<IsolatedSqliteTestDatabase> {
  const databaseFilePath = path.join(
    os.tmpdir(),
    `barbearia-b7web-test-${randomUUID()}.db`,
  );
  const databaseUrl = `file:${databaseFilePath}`;

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
  });

  await applyPrismaMigrations(prisma);

  const cleanup = async (): Promise<void> => {
    await prisma.$disconnect();
    const auxiliaryFiles = [
      databaseFilePath,
      `${databaseFilePath}-journal`,
      `${databaseFilePath}-wal`,
      `${databaseFilePath}-shm`,
    ];

    await Promise.all(
      auxiliaryFiles.map((filePath) => rm(filePath, { force: true })),
    );
  };

  return {
    prisma,
    databaseFilePath,
    cleanup,
  };
}
