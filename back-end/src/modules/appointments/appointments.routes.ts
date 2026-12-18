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
          201: appointmentResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          422: errorResponseSchema,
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
          200: appointmentListResponseSchema,
          400: errorResponseSchema,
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
          200: appointmentResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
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
          200: appointmentResponseSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    controller.cancelByLookup,
  );
}
