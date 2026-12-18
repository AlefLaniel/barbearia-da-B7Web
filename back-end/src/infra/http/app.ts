import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { errorHandler, notFoundHandler } from './error-handler.js';

export interface BuildAppOptions {
  logger?: FastifyServerOptions['logger'];
  corsOrigin?: string;
}

function resolveCorsOrigin(rawOrigin: string): boolean | string[] {
  if (rawOrigin === '*') {
    return true;
  }

  return rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timezone: z.string(),
  timestamp: z.string().datetime(),
});

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== 'test',
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: resolveCorsOrigin(options.corsOrigin ?? env.CORS_ORIGIN),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Barbearia B7Web — API REST',
        description:
          'API REST pública e operacional para gestão de serviços, expediente, disponibilidade e agendamentos da barbearia.',
        version: '1.0.0',
      },
      tags: [
        {
          name: 'Health',
          description: 'Monitoramento e disponibilidade do serviço HTTP',
        },
      ],
    },
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  app.withTypeProvider<ZodTypeProvider>().get(
    '/api/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Verifica a saúde operacional da API',
        response: {
          200: healthResponseSchema,
        },
      },
    },
    async () => ({
      status: 'ok' as const,
      service: 'barbearia-b7web-api',
      timezone: env.BARBERSHOP_TIMEZONE,
      timestamp: new Date().toISOString(),
    }),
  );

  return app;
}
