import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { AppointmentsService } from './appointments.service.js';
import type {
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

export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  public create = async (
    request: FastifyRequest<{ Body: CreateAppointmentInput }>,
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const created = await this.appointmentsService.createAppointment(request.body);

    reply.status(HTTP_STATUS.CREATED);
    return toAppointmentResponseDto(created);
  };

  public listFuture = async (
    request: FastifyRequest<{ Querystring: ListAppointmentsQueryInput }>,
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
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const cancelled = await this.appointmentsService.cancelAppointmentById(
      request.params.id,
    );

    reply.status(HTTP_STATUS.OK);
    return toAppointmentResponseDto(cancelled);
  };

  public cancelByLookup = async (
    request: FastifyRequest<{ Body: CancelAppointmentByLookupInput }>,
    reply: FastifyReply,
  ): Promise<AppointmentResponseDto> => {
    const cancelled = await this.appointmentsService.cancelAppointmentByLookup(
      request.body,
    );

    reply.status(HTTP_STATUS.OK);
    return toAppointmentResponseDto(cancelled);
  };
}
