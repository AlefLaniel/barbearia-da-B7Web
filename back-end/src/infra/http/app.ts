import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { PrismaClient } from '@prisma/client';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppointmentsController } from '../../modules/appointments/appointments.controller.js';
import { PrismaAppointmentsRepository } from '../../modules/appointments/appointments.repository.js';
import { registerAppointmentsRoutes } from '../../modules/appointments/appointments.routes.js';
import { AppointmentsService } from '../../modules/appointments/appointments.service.js';
import { AuthController } from '../../modules/auth/auth.controller.js';
import { PrismaAuthRepository } from '../../modules/auth/auth.repository.js';
import { registerAuthRoutes } from '../../modules/auth/auth.routes.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import { AvailabilityController } from '../../modules/availability/availability.controller.js';
import { PrismaAvailabilityRepository } from '../../modules/availability/availability.repository.js';
import { registerAvailabilityRoutes } from '../../modules/availability/availability.routes.js';
import { AvailabilityService } from '../../modules/availability/availability.service.js';
import { BusinessHoursController } from '../../modules/business-hours/business-hours.controller.js';
import { PrismaBusinessHoursRepository } from '../../modules/business-hours/business-hours.repository.js';
import { registerBusinessHoursRoutes } from '../../modules/business-hours/business-hours.routes.js';
import { BusinessHoursService } from '../../modules/business-hours/business-hours.service.js';
import { ServicesController } from '../../modules/services/services.controller.js';
import { PrismaServicesRepository } from '../../modules/services/services.repository.js';
import { registerServicesRoutes } from '../../modules/services/services.routes.js';
import { ServicesService } from '../../modules/services/services.service.js';
import { UsersController } from '../../modules/users/users.controller.js';
import { PrismaUsersRepository } from '../../modules/users/users.repository.js';
import { registerUsersRoutes } from '../../modules/users/users.routes.js';
import { UsersService } from '../../modules/users/users.service.js';
import { prisma as defaultPrismaClient } from '../database/prisma-client.js';
import { configureAuthGuard } from './auth-guard.js';
import { errorHandler, notFoundHandler } from './error-handler.js';

export interface BuildAppOptions {
  logger?: FastifyServerOptions['logger'];
  corsOrigin?: string;
  prismaClient?: PrismaClient;
  timeZone?: string;
  nowProvider?: () => Date;
  jwtSecret?: string;
  jwtExpiresInSeconds?: number;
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

const healthResponseSchema = z
  .object({
    status: z.literal('ok').describe('Indicador de disponibilidade operacional'),
    service: z.string().describe('Identificador do serviço da API'),
    timezone: z
      .string()
      .describe('Fuso horário IANA configurado para operação da barbearia'),
    timestamp: z
      .string()
      .datetime()
      .describe('Instante atual do servidor em formato ISO-8601 UTC'),
  })
  .describe('Estado operacional saudável da API');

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
      servers: [
        {
          url: `http://localhost:${env.PORT}`,
          description: 'Servidor local de desenvolvimento',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description:
              'Autenticação via token JWT HS256 no cabeçalho Authorization: Bearer <token>',
          },
        },
      },
      tags: [
        {
          name: 'Health',
          description: 'Monitoramento e disponibilidade do serviço HTTP',
        },
        {
          name: 'Auth',
          description:
            'Auto-cadastro de clientes, login com JWT e consulta do perfil autenticado',
        },
        {
          name: 'Users',
          description:
            'Gestão administrativa de equipe e usuários do sistema (exclusivo ADMIN)',
        },
        {
          name: 'Services',
          description: 'Catálogo e gestão lógica dos serviços da barbearia',
        },
        {
          name: 'Business Hours',
          description: 'Consulta e configuração do horário de funcionamento semanal',
        },
        {
          name: 'Availability',
          description: 'Consulta pública de disponibilidade de horários por data e serviço',
        },
        {
          name: 'Appointments',
          description:
            'Criação transacional, listagem futura com filtros e cancelamento de agendamentos',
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
        description:
          'Retorna o status operacional do servidor HTTP, o identificador do serviço, o fuso horário configurado e o timestamp atual.',
        response: {
          200: healthResponseSchema,
        },
      },
    },
    async () => ({
      status: 'ok' as const,
      service: 'barbearia-b7web-api',
      timezone: options.timeZone ?? env.BARBERSHOP_TIMEZONE,
      timestamp: new Date().toISOString(),
    }),
  );

  const prismaClient = options.prismaClient ?? defaultPrismaClient;

  configureAuthGuard(app, {
    prismaClient,
    jwtSecret: options.jwtSecret,
    nowProvider: options.nowProvider,
  });

  const authRepository = new PrismaAuthRepository(prismaClient);
  const authService = new AuthService(authRepository, {
    jwtSecret: options.jwtSecret,
    jwtExpiresInSeconds: options.jwtExpiresInSeconds,
    nowProvider: options.nowProvider,
  });
  const authController = new AuthController(authService);
  registerAuthRoutes(app, authController);

  const usersRepository = new PrismaUsersRepository(prismaClient);
  const usersService = new UsersService(usersRepository);
  const usersController = new UsersController(usersService);
  registerUsersRoutes(app, usersController);

  const servicesRepository = new PrismaServicesRepository(prismaClient);
  const servicesService = new ServicesService(servicesRepository);
  const servicesController = new ServicesController(servicesService);
  registerServicesRoutes(app, servicesController);

  const businessHoursRepository = new PrismaBusinessHoursRepository(prismaClient);
  const businessHoursService = new BusinessHoursService(businessHoursRepository);
  const businessHoursController = new BusinessHoursController(businessHoursService);
  registerBusinessHoursRoutes(app, businessHoursController);

  const availabilityRepository = new PrismaAvailabilityRepository(prismaClient);
  const availabilityService = new AvailabilityService(
    servicesRepository,
    businessHoursRepository,
    availabilityRepository,
    {
      timeZone: options.timeZone,
      nowProvider: options.nowProvider,
    },
  );
  const availabilityController = new AvailabilityController(availabilityService);
  registerAvailabilityRoutes(app, availabilityController);

  const appointmentsRepository = new PrismaAppointmentsRepository(prismaClient);
  const appointmentsService = new AppointmentsService(appointmentsRepository, {
    timeZone: options.timeZone,
    nowProvider: options.nowProvider,
  });
  const appointmentsController = new AppointmentsController(appointmentsService);
  registerAppointmentsRoutes(app, appointmentsController);

  return app;
}
