import { AppError } from '../../shared/errors/app-error.js';
import {
  DEFAULT_CLOSED_CLOSE_TIME,
  DEFAULT_CLOSED_OPEN_TIME,
  updateBusinessHoursBodySchema,
} from './business-hours.schema.js';
import type {
  BusinessHoursRecord,
  BusinessHoursRepository,
  UpdateBusinessHoursInput,
  UpsertBusinessHoursDayData,
} from './business-hours.types.js';

export class BusinessHoursService {
  constructor(private readonly businessHoursRepository: BusinessHoursRepository) {}

  public async listBusinessHours(): Promise<BusinessHoursRecord[]> {
    const records = await this.businessHoursRepository.findAllOrdered();

    return [...records].sort((first, second) => first.dayOfWeek - second.dayOfWeek);
  }

  public async updateBusinessHours(
    input: UpdateBusinessHoursInput,
  ): Promise<BusinessHoursRecord[]> {
    const parsed = updateBusinessHoursBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_BUSINESS_HOURS', message);
    }

    const normalizedDays: UpsertBusinessHoursDayData[] = parsed.data.days
      .map((day) => ({
        dayOfWeek: day.dayOfWeek,
        isOpen: day.isOpen,
        openTime: day.openTime ?? DEFAULT_CLOSED_OPEN_TIME,
        closeTime: day.closeTime ?? DEFAULT_CLOSED_CLOSE_TIME,
        slotIntervalMinutes: day.slotIntervalMinutes,
      }))
      .sort((first, second) => first.dayOfWeek - second.dayOfWeek);

    return this.businessHoursRepository.replaceAll(normalizedDays);
  }
}
