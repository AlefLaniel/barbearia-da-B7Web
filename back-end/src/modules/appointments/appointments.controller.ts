import type { FastifyReply } from 'fastify';
import type { AuthenticatedUser } from '../../infra/http/auth-guard.js';
import { AppError, HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { AppointmentsService } from './appointments.service.js';
import type {
  AppointmentActor,
  AppointmentRecord,
  AppointmentResponseDto,
  CancelAppointmentByLookupInput,
  CreateAppointmentInput,
  ListAppointmentsQueryInput,
} from './appointments.types.js';

function toAppointmentResponseDto(
  appointment: AppointmentRecord,
): AppointmentResponseDto {
  return {
    id: appointment.id,
    serviceId: appointment.serviceId,
    customerId: appointment.customerId,
    customerName: appointment.customerName,
    customerPhone: appointment.customerPhone,
    customerEmail: appointment.customerEmail,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    status: appointment.status,
    createdAt: appointment.createdAt.toISOString(),
    cancelledAt: appointment.cancelledAt ? appointment.cancelledAt.toISOString() : null,
    service: {
      id: appointment.service.id,
      name: appointment.service.name,
      durationMinutes: appointment.service.durationMinutes,
      priceInCents: appointment.service.priceInCents,
    },
  };
}

function requireAuthenticatedActor(request: {
  authUser?: AuthenticatedUser;
}): AppointmentActor {
  if (!request.authUser) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Autenticação obrigatória para acessar agendamentos.',
    );
  }

  return {
    id: request.authUser.id,
    role: request.authUser.role,
    phone: request.authUser.phone,
  };
}

export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  public create = async (
    request: {
      body: CreateAppointmentInput;
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const actor = requireAuthenticatedActor(request);
    const created = await this.appointmentsService.createAppointment(
      request.body,
      actor,
    );

    reply.status(HTTP_STATUS.CREATED);
    return toAppointmentResponseDto(created);
  };

  public listMine = async (
    request: {
      query: { includeHistory: boolean };
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto[]> => {
    const actor = requireAuthenticatedActor(request);
    const appointments = await this.appointmentsService.listMyAppointments(
      actor,
      {
        includeHistory: request.query.includeHistory,
      },
    );

    reply.status(HTTP_STATUS.OK);
    return appointments.map(toAppointmentResponseDto);
  };

  public listFuture = async (
    request: { query: ListAppointmentsQueryInput },
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto[]> => {
    const appointments = await this.appointmentsService.listFutureAppointments({
      date: request.query.date,
      customer: request.query.customer,
    });

    reply.status(HTTP_STATUS.OK);
    return appointments.map(toAppointmentResponseDto);
  };

  public cancelById = async (
    request: {
      params: { id: string };
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const actor = requireAuthenticatedActor(request);
    const cancelled = await this.appointmentsService.cancelAppointmentById(
      request.params.id,
      actor,
    );

    reply.status(HTTP_STATUS.OK);
    return toAppointmentResponseDto(cancelled);
  };

  public cancelByLookup = async (
    request: {
      body: CancelAppointmentByLookupInput;
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const actor = requireAuthenticatedActor(request);
    const cancelled = await this.appointmentsService.cancelAppointmentByLookup(
      request.body,
      actor,
    );

    reply.status(HTTP_STATUS.OK);
    return toAppointmentResponseDto(cancelled);
  };
}
