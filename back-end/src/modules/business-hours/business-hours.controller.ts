import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { BusinessHoursService } from './business-hours.service.js';
import type {
  BusinessHoursRecord,
  BusinessHoursResponseDto,
  UpdateBusinessHoursInput,
} from './business-hours.types.js';

function toBusinessHoursResponseDto(
  record: BusinessHoursRecord,
): BusinessHoursResponseDto {
  return {
    id: record.id,
    dayOfWeek: record.dayOfWeek,
    isOpen: record.isOpen,
    openTime: record.openTime,
    closeTime: record.closeTime,
    slotIntervalMinutes: record.slotIntervalMinutes,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class BusinessHoursController {
  constructor(private readonly businessHoursService: BusinessHoursService) {}

  public list = async (
    _request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<BusinessHoursResponseDto[]> => {
    const records = await this.businessHoursService.listBusinessHours();

    reply.status(HTTP_STATUS.OK);
    return records.map(toBusinessHoursResponseDto);
  };

  public update = async (
    request: FastifyRequest<{ Body: UpdateBusinessHoursInput }>,
    reply: FastifyReply,
  ): Promise<BusinessHoursResponseDto[]> => {
    const updatedRecords = await this.businessHoursService.updateBusinessHours(
      request.body,
    );

    reply.status(HTTP_STATUS.OK);
    return updatedRecords.map(toBusinessHoursResponseDto);
  };
}
