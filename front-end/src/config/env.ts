import { z } from 'zod';

export const DEFAULT_API_BASE_URL = 'http://localhost:3333/api';

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

function isHttpOrHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const envSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : DEFAULT_API_BASE_URL))
    .refine(
      isHttpOrHttpsUrl,
      'VITE_API_BASE_URL deve ser uma URL HTTP/HTTPS válida (ex.: http://localhost:3333/api).',
    )
    .transform(stripTrailingSlashes),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formattedIssues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');

    throw new Error(`Falha na validação das variáveis de ambiente: ${formattedIssues}`);
  }

  return parsed.data;
}

export const env: Env = parseEnv(import.meta.env);
