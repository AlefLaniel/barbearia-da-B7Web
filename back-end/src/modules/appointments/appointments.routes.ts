import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  authenticateJwt,
  requireRoles,
} from '../../infra/http/auth-guard.js';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { AppointmentsController } from './appointments.controller.js';
import {
  appointmentIdParamsSchema,
  appointmentListResponseSchema,
  appointmentResponseSchema,
  cancelAppointmentByLookupBodySchema,
  createAppointmentBodySchema,
  listAppointmentsQuerySchema,
  listMyAppointmentsQuerySchema,
} from './appointments.schema.js';

export function registerAppointmentsRoutes(
  app: FastifyInstance,
  controller: AppointmentsController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticatedRolesGuard = [
    authenticateJwt,
    requireRoles(['CUSTOMER', 'EMPLOYEE', 'ADMIN']),
  ];
  const staffRolesGuard = [
    authenticateJwt,
    requireRoles(['EMPLOYEE', 'ADMIN']),
  ];

  typedApp.post(
    '/api/appointments',
    {
      preHandler: authenticatedRolesGuard,
      schema: {
        tags: ['Appointments'],
        summary: 'Cria um novo agendamento de serviço',
        description:
          'Registra um novo agendamento autenticado validando, dentro de transação ACID, serviço ativo, data/hora futura, expediente semanal e ausência de conflito. Vincula customerId = user.id para CUSTOMER e grava customerId = null para EMPLOYEE/ADMIN (modo recepção).',
        security: [{ bearerAuth: [] }],
        body: createAppointmentBodySchema,
        response: {
          201: appointmentResponseSchema.describe('Agendamento criado com sucesso'),
          400: errorResponseSchema.describe('Dados de entrada inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          404: errorResponseSchema.describe('Serviço não encontrado'),
          409: errorResponseSchema.describe(
            'Conflito de horário com outro agendamento ativo (SCHEDULED)',
          ),
          422: errorResponseSchema.describe(
            'Violação de regra de negócio (serviço inativo, horário no passado ou fora do expediente)',
          ),
        },
      },
    },
    controller.create,
  );

  typedApp.get(
    '/api/appointments/me',
    {
      preHandler: authenticatedRolesGuard,
      schema: {
        tags: ['Appointments'],
        summary: 'Lista os agendamentos pertencentes ao usuário autenticado',
        description:
          'Retorna os agendamentos próprios segundo a regra de ownership (customerId === user.id ou customerId === null && customerPhone === user.phone). Por padrão retorna apenas futuros SCHEDULED (startAt ASC); com ?includeHistory=true retorna todos ordenados por startAt DESC.',
        security: [{ bearerAuth: [] }],
        querystring: listMyAppointmentsQuerySchema,
        response: {
          200: appointmentListResponseSchema.describe(
            'Lista de agendamentos do usuário autenticado',
          ),
          400: errorResponseSchema.describe('Parâmetros de consulta inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
        },
      },
    },
    controller.listMine,
  );

  typedApp.get(
    '/api/appointments',
    {
      preHandler: staffRolesGuard,
      schema: {
        tags: ['Appointments'],
        summary: 'Lista agendamentos futuros ativos da barbearia (EMPLOYEE e ADMIN)',
        description:
          'Lista agendamentos futuros (startAt >= agora e status = SCHEDULED) ordenados cronologicamente (startAt ASC), com suporte a filtros combináveis por data (YYYY-MM-DD) e cliente (nome, e-mail ou dígitos do telefone).',
        security: [{ bearerAuth: [] }],
        querystring: listAppointmentsQuerySchema,
        response: {
          200: appointmentListResponseSchema.describe(
            'Lista de agendamentos futuros ativos ordenada por startAt ASC',
          ),
          400: errorResponseSchema.describe('Filtros de consulta inválidos'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Acesso restrito à equipe e administradores (FORBIDDEN)',
          ),
        },
      },
    },
    controller.listFuture,
  );

  typedApp.patch(
    '/api/appointments/:id/cancel',
    {
      preHandler: authenticatedRolesGuard,
      schema: {
        tags: ['Appointments'],
        summary: 'Cancela um agendamento pelo ID',
        description:
          'Realiza o cancelamento lógico de um agendamento ativo (SCHEDULED -> CANCELLED), registrando cancelledAt e liberando imediatamente o horário. EMPLOYEE e ADMIN podem cancelar qualquer agendamento; CUSTOMER só pode cancelar agendamentos próprios (403 FORBIDDEN caso contrário).',
        security: [{ bearerAuth: [] }],
        params: appointmentIdParamsSchema,
        response: {
          200: appointmentResponseSchema.describe('Agendamento cancelado com sucesso'),
          400: errorResponseSchema.describe('UUID do agendamento inválido'),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Tentativa proibida de cancelar agendamento de outro cliente (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe('Agendamento não encontrado'),
          409: errorResponseSchema.describe('O agendamento informado já está cancelado'),
        },
      },
    },
    controller.cancelById,
  );

  typedApp.post(
    '/api/appointments/cancel',
    {
      preHandler: authenticatedRolesGuard,
      schema: {
        tags: ['Appointments'],
        summary: 'Cancela um agendamento por telefone e data/hora',
        description:
          'Localiza e cancela um agendamento ativo combinando o telefone do cliente (com ou sem máscara) com startAt (ISO-8601) ou com o par date (YYYY-MM-DD) e time (HH:mm) no fuso da barbearia. CUSTOMER só pode cancelar agendamentos próprios (403 FORBIDDEN caso contrário).',
        security: [{ bearerAuth: [] }],
        body: cancelAppointmentByLookupBodySchema,
        response: {
          200: appointmentResponseSchema.describe('Agendamento localizado e cancelado com sucesso'),
          400: errorResponseSchema.describe(
            'Payload inválido (telefone inválido ou combinação incorreta de startAt vs. date + time)',
          ),
          401: errorResponseSchema.describe('Não autenticado'),
          403: errorResponseSchema.describe(
            'Tentativa proibida de cancelar agendamento de outro cliente (FORBIDDEN)',
          ),
          404: errorResponseSchema.describe(
            'Nenhum agendamento encontrado para o telefone e data/hora informados',
          ),
          409: errorResponseSchema.describe('O agendamento localizado já está cancelado'),
        },
      },
    },
    controller.cancelByLookup,
  );
}
