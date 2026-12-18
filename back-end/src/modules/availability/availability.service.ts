import { env } from '../../config/env.js';
import {
  filterAvailableTimeSlots,
  generateCandidateTimeSlots,
  getDayOfWeekFromDate,
  getZonedDayBoundsUtc,
} from '../../shared/date/time-slot.js';
import { AppError } from '../../shared/errors/app-error.js';
import { getAvailabilityQuerySchema } from './availability.schema.js';
import type {
  AvailabilityBusinessHoursLookupRepository,
  AvailabilityResult,
  AvailabilityServiceLookupRepository,
  AvailabilityServiceOptions,
  GetAvailabilityInput,
  ScheduledAppointmentsReader,
} from './availability.types.js';

export class AvailabilityService {
  private readonly timeZone: string;
  private readonly nowProvider: () => Date;

  constructor(
    private readonly servicesRepository: AvailabilityServiceLookupRepository,
    private readonly businessHoursRepository: AvailabilityBusinessHoursLookupRepository,
    private readonly appointmentsReader: ScheduledAppointmentsReader,
    options: AvailabilityServiceOptions = {},
  ) {
    this.timeZone = options.timeZone ?? env.BARBERSHOP_TIMEZONE;
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  public async getAvailability(input: GetAvailabilityInput): Promise<AvailabilityResult> {
    const parsed = getAvailabilityQuerySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_AVAILABILITY_QUERY', message);
    }

    const { date, serviceId } = parsed.data;
    const service = await this.servicesRepository.findById(serviceId);

    if (!service) {
      throw AppError.notFound('SERVICE_NOT_FOUND', 'Serviço não encontrado.');
    }

    if (!service.isActive) {
      throw AppError.unprocessableEntity(
        'SERVICE_INACTIVE',
        'O serviço selecionado está inativo e não aceita novos agendamentos.',
      );
    }

    const dayOfWeek = getDayOfWeekFromDate(date);
    const businessHours = await this.businessHoursRepository.findByDayOfWeek(dayOfWeek);

    if (!businessHours || !businessHours.isOpen) {
      return {
        date,
        serviceId: service.id,
        serviceDurationMinutes: service.durationMinutes,
        isOpen: false,
        slots: [],
      };
    }

    const candidates = generateCandidateTimeSlots({
      date,
      openTime: businessHours.openTime,
      closeTime: businessHours.closeTime,
      slotIntervalMinutes: businessHours.slotIntervalMinutes,
      serviceDurationMinutes: service.durationMinutes,
      timeZone: this.timeZone,
    });

    if (candidates.length === 0) {
      return {
        date,
        serviceId: service.id,
        serviceDurationMinutes: service.durationMinutes,
        isOpen: true,
        slots: [],
      };
    }

    const dayBounds = getZonedDayBoundsUtc(date, this.timeZone);
    const occupiedIntervals =
      await this.appointmentsReader.findScheduledIntervalsInRange(dayBounds);

    const slots = filterAvailableTimeSlots({
      candidates,
      occupiedIntervals,
      now: this.nowProvider(),
    });

    return {
      date,
      serviceId: service.id,
      serviceDurationMinutes: service.durationMinutes,
      isOpen: true,
      slots,
    };
  }
}
