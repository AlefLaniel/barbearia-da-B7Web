import type {
  AvailabilityTimeSlot,
  TimeInterval,
} from '../../shared/date/time-slot.js';
import type { BusinessHoursRepository } from '../business-hours/business-hours.types.js';
import type { ServicesRepository } from '../services/services.types.js';

export interface GetAvailabilityInput {
  date: string;
  serviceId: string;
}

export interface AvailabilityResult {
  date: string;
  serviceId: string;
  serviceDurationMinutes: number;
  isOpen: boolean;
  slots: AvailabilityTimeSlot[];
}

export interface AvailabilitySlotResponseDto {
  time: string;
  startAt: string;
  endAt: string;
}

export interface AvailabilityResponseDto {
  date: string;
  serviceId: string;
  serviceDurationMinutes: number;
  isOpen: boolean;
  slots: AvailabilitySlotResponseDto[];
}

export interface ScheduledAppointmentsReader {
  findScheduledIntervalsInRange(range: TimeInterval): Promise<TimeInterval[]>;
}

export type AvailabilityServiceLookupRepository = Pick<ServicesRepository, 'findById'>;

export type AvailabilityBusinessHoursLookupRepository = Pick<
  BusinessHoursRepository,
  'findByDayOfWeek'
>;

export interface AvailabilityServiceOptions {
  timeZone?: string;
  nowProvider?: () => Date;
}
