import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../infra/http/error-handler.js';
import type { AppointmentsController } from './appointments.controller.js';
import {
  appointmentIdParamsSchema,
  appointmentListResponseSchema,
  appointmentResponseSchema,
  cancelAppointmentByLookupBodySchema,
  createAppointmentBodySchema,
  listAppointmentsQuerySchema,
} from './appointments.schema.js';

export function registerAppointmentsRoutes(
  app: FastifyInstance,
  controller: AppointmentsController,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    '/api/appointments',
    {
      schema: {
        tags: ['Appointments'],
        summary: 'Cria um novo agendamento de serviço',
        description:
          'Registra um novo agendamento validando, dentro de transação ACID, serviço ativo, data/hora futura, enquadramento integral no expediente semanal da barbearia e ausência de sobreposição com outros agendamentos SCHEDULED.',
        body: createAppointmentBodySchema,
        response: {
          201: appointmentResponseSchema.describe('Agendamento criado com sucesso'),
          400: errorResponseSchema.describe('Dados de entrada inválidos'),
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
    '/api/appointments',
    {
      schema: {
        tags: ['Appointments'],
        summary: 'Lista agendamentos futuros ativos',
        description:
          'Lista agendamentos futuros (startAt >= agora e status = SCHEDULED) ordenados cronologicamente (startAt ASC), com suporte a filtros combináveis por data (YYYY-MM-DD) e cliente (nome, e-mail ou dígitos do telefone).',
        querystring: listAppointmentsQuerySchema,
        response: {
          200: appointmentListResponseSchema.describe(
            'Lista de agendamentos futuros ativos ordenada por startAt ASC',
          ),
          400: errorResponseSchema.describe('Filtros de consulta inválidos'),
        },
      },
    },
    controller.listFuture,
  );

  typedApp.patch(
    '/api/appointments/:id/cancel',
    {
      schema: {
        tags: ['Appointments'],
        summary: 'Cancela um agendamento pelo ID',
        description:
          'Realiza o cancelamento lógico de um agendamento ativo (SCHEDULED -> CANCELLED), registrando cancelledAt e liberando imediatamente o horário na grade de disponibilidade.',
        params: appointmentIdParamsSchema,
        response: {
          200: appointmentResponseSchema.describe('Agendamento cancelado com sucesso'),
          400: errorResponseSchema.describe('UUID do agendamento inválido'),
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
      schema: {
        tags: ['Appointments'],
        summary: 'Cancela um agendamento por telefone e data/hora',
        description:
          'Localiza e cancela um agendamento ativo combinando o telefone do cliente (com ou sem máscara) com startAt (ISO-8601) ou com o par date (YYYY-MM-DD) e time (HH:mm) no fuso da barbearia.',
        body: cancelAppointmentByLookupBodySchema,
        response: {
          200: appointmentResponseSchema.describe('Agendamento localizado e cancelado com sucesso'),
          400: errorResponseSchema.describe(
            'Payload inválido (telefone inválido ou combinação incorreta de startAt vs. date + time)',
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
