import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { AvailabilityService } from './availability.service.js';
import type {
  AvailabilityResponseDto,
  AvailabilityResult,
  GetAvailabilityInput,
} from './availability.types.js';

function toAvailabilityResponseDto(result: AvailabilityResult): AvailabilityResponseDto {
  return {
    date: result.date,
    serviceId: result.serviceId,
    serviceDurationMinutes: result.serviceDurationMinutes,
    isOpen: result.isOpen,
    slots: result.slots.map((slot) => ({
      time: slot.time,
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
    })),
  };
}

export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  public getAvailability = async (
    request: FastifyRequest<{ Querystring: GetAvailabilityInput }>,
    reply: FastifyReply,
  ): Promise<AvailabilityResponseDto> => {
    const availability = await this.availabilityService.getAvailability({
      date: request.query.date,
      serviceId: request.query.serviceId,
    });

    reply.status(HTTP_STATUS.OK);
    return toAvailabilityResponseDto(availability);
  };
}
