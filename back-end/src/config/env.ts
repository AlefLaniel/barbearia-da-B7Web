import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export function resolveDotenvPath(currentDir: string): string {
  const candidates = [
    path.resolve(currentDir, '../../.env'),
    path.resolve(currentDir, '../../../.env'),
  ];

  return (
    candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0]!
  );
}

dotenv.config({ path: resolveDotenvPath(__dirname) });

const DEFAULT_PORT = 3333;
const MAX_TCP_PORT = 65535;
const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const DEFAULT_CORS_ORIGIN = 'http://localhost:5173';
const MIN_JWT_SECRET_LENGTH = 32;
const DEFAULT_JWT_EXPIRES_IN_SECONDS = 86400;

function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce
    .number({ invalid_type_error: 'PORT deve ser um número válido.' })
    .int('PORT deve ser um número inteiro.')
    .min(1, 'PORT deve estar entre 1 e 65535.')
    .max(MAX_TCP_PORT, 'PORT deve estar entre 1 e 65535.')
    .default(DEFAULT_PORT),
  DATABASE_URL: z
    .string({ required_error: 'DATABASE_URL é obrigatória.' })
    .trim()
    .min(1, 'DATABASE_URL não pode ser vazia.'),
  BARBERSHOP_TIMEZONE: z
    .string()
    .trim()
    .min(1, 'BARBERSHOP_TIMEZONE não pode ser vazio.')
    .default(DEFAULT_TIMEZONE)
    .refine(
      isValidIanaTimeZone,
      'BARBERSHOP_TIMEZONE deve ser um fuso horário IANA válido (ex.: America/Sao_Paulo).',
    ),
  CORS_ORIGIN: z
    .string()
    .trim()
    .min(1, 'CORS_ORIGIN não pode ser vazio.')
    .default(DEFAULT_CORS_ORIGIN),
  JWT_SECRET: z
    .string({ required_error: 'JWT_SECRET é obrigatória.' })
    .trim()
    .min(
      MIN_JWT_SECRET_LENGTH,
      `JWT_SECRET deve ter pelo menos ${MIN_JWT_SECRET_LENGTH} caracteres.`,
    ),
  JWT_EXPIRES_IN_SECONDS: z.coerce
    .number({
      invalid_type_error: 'JWT_EXPIRES_IN_SECONDS deve ser um número válido.',
    })
    .int('JWT_EXPIRES_IN_SECONDS deve ser um número inteiro.')
    .positive('JWT_EXPIRES_IN_SECONDS deve ser maior que zero.')
    .default(DEFAULT_JWT_EXPIRES_IN_SECONDS),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formattedIssues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');

    throw new Error(`Falha na validação das variáveis de ambiente: ${formattedIssues}`);
  }

  return parsed.data;
}

export const env: Env = parseEnv(process.env);
