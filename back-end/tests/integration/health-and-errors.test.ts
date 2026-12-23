import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseEnv } from '../../src/config/env.js';
import { buildApp } from '../../src/infra/http/app.js';
import { AppError } from '../../src/shared/errors/app-error.js';

describe('Infraestrutura HTTP — Healthcheck, OpenAPI e Tratamento de Erros', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('deve responder 200 OK em GET /api/health com status, fuso horário e timestamp ISO', async () => {
    app = await buildApp({ logger: false });

    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      status: string;
      service: string;
      timezone: string;
      timestamp: string;
    }>();

    expect(body.status).toBe('ok');
    expect(body.service).toBe('barbearia-b7web-api');
    expect(body.timezone).toBe('America/Sao_Paulo');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it('informa o mesmo fuso configurado para os agendamentos', async () => {
    app = await buildApp({ logger: false, timeZone: 'America/Manaus' });
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.json().timezone).toBe('America/Manaus');
  });

  it('deve expor a especificação OpenAPI e a interface Swagger em /docs', async () => {
    app = await buildApp({ logger: false });

    const openApiResponse = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(openApiResponse.statusCode).toBe(200);
    const spec = openApiResponse.json<{
      openapi: string;
      info: { title: string };
      paths: Record<string, unknown>;
    }>();

    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.info.title).toContain('Barbearia B7Web');
    expect(spec.paths['/api/health']).toBeDefined();

    const uiResponse = await app.inject({
      method: 'GET',
      url: '/docs',
    });

    expect([200, 302]).toContain(uiResponse.statusCode);
  });

  it('deve formatar AppError no contrato padronizado { error: { code, message } }', async () => {
    app = await buildApp({ logger: false });

    app.get('/api/test-conflict', async () => {
      throw AppError.conflict(
        'APPOINTMENT_CONFLICT',
        'O horário selecionado não está mais disponível.',
      );
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/test-conflict',
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: {
        code: 'APPOINTMENT_CONFLICT',
        message: 'O horário selecionado não está mais disponível.',
      },
    });
  });

  it('deve retornar 400 VALIDATION_ERROR quando o payload falhar na validação Zod da rota', async () => {
    app = await buildApp({ logger: false });

    app.withTypeProvider<ZodTypeProvider>().post(
      '/api/test-validation',
      {
        schema: {
          body: z.object({
            durationMinutes: z.number().int().positive(),
          }),
        },
      },
      async (request) => ({ ok: true, durationMinutes: request.body.durationMinutes }),
    );

    const response = await app.inject({
      method: 'POST',
      url: '/api/test-validation',
      payload: { durationMinutes: -10 },
    });

    expect(response.statusCode).toBe(400);
    const body = response.json<{ error: { code: string; message: string } }>();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toContain('durationMinutes');
  });

  it('deve retornar 404 ROUTE_NOT_FOUND padronizado para rotas inexistentes', async () => {
    app = await buildApp({ logger: false });

    const response = await app.inject({
      method: 'GET',
      url: '/api/rota-inexistente',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Rota GET /api/rota-inexistente não encontrada.',
      },
    });
  });

  it('deve mascarar erros inesperados com 500 INTERNAL_SERVER_ERROR sem expor detalhes internos', async () => {
    app = await buildApp({ logger: false });

    app.get('/api/test-unexpected-error', async () => {
      throw new Error('SQLITE_CONSTRAINT_SECRET_INTERNAL_DETAIL');
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/test-unexpected-error',
    });

    expect(response.statusCode).toBe(500);
    const body = response.json<{ error: { code: string; message: string } }>();
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Ocorreu um erro interno inesperado.',
      },
    });
    expect(JSON.stringify(body)).not.toContain('SQLITE_CONSTRAINT_SECRET_INTERNAL_DETAIL');
  });
});

describe('Configuração de Ambiente (parseEnv)', () => {
  it('deve validar variáveis válidas, aplicar coerção numérica em PORT e padrão em JWT_EXPIRES_IN_SECONDS', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      PORT: '4000',
      DATABASE_URL: 'file:./dev.db',
      BARBERSHOP_TIMEZONE: 'America/Sao_Paulo',
      CORS_ORIGIN: 'http://localhost:5173',
      JWT_SECRET: 'test-only-jwt-secret-with-at-least-32-chars',
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.BARBERSHOP_TIMEZONE).toBe('America/Sao_Paulo');
    expect(parsed.JWT_EXPIRES_IN_SECONDS).toBe(86400);
  });

  it('deve lançar erro descritivo quando DATABASE_URL estiver ausente, JWT_SECRET for curto ou fuso horário for inválido', () => {
    expect(() =>
      parseEnv({
        PORT: '3333',
        BARBERSHOP_TIMEZONE: 'Fuso/Inexistente',
      }),
    ).toThrow(/Falha na validação das variáveis de ambiente/);

    expect(() =>
      parseEnv({
        DATABASE_URL: 'file:./dev.db',
        JWT_SECRET: 'segredo-curto',
      }),
    ).toThrow(/JWT_SECRET/);
  });
});
