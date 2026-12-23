import type { TimeInterval } from '../../shared/date/time-slot.js';
import type { UserRole } from '../../shared/security/jwt-token.js';
import type { BusinessHoursRecord } from '../business-hours/business-hours.types.js';
import type { ServiceRecord } from '../services/services.types.js';

export const APPOINTMENT_STATUS = {
  SCHEDULED: 'SCHEDULED',
  CANCELLED: 'CANCELLED',
} as const;

export type AppointmentStatus =
  (typeof APPOINTMENT_STATUS)[keyof typeof APPOINTMENT_STATUS];

export interface AppointmentActor {
  id: string;
  role: UserRole;
  phone: string;
}

export interface AppointmentServiceSummary {
  id: string;
  name: string;
  durationMinutes: number;
  priceInCents: number;
}

export interface AppointmentRecord {
  id: string;
  serviceId: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  createdAt: Date;
  cancelledAt: Date | null;
  service: AppointmentServiceSummary;
}

export interface AppointmentResponseDto {
  id: string;
  serviceId: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  createdAt: string;
  cancelledAt: string | null;
  service: AppointmentServiceSummary;
}

export interface CreateAppointmentInput {
  serviceId: string;
  startAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
}

export interface CreateAppointmentData {
  serviceId: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  startAt: Date;
  endAt: Date;
}

export interface ListAppointmentsQueryInput {
  date?: string;
  customer?: string;
}

export interface ListMyAppointmentsFilter {
  includeHistory?: boolean;
}

export interface FindFutureScheduledAppointmentsParams {
  startFrom: Date;
  startBefore?: Date;
}

export interface FindOwnedAppointmentsParams {
  userId: string;
  userPhone: string;
  includeHistory: boolean;
  now: Date;
}

export interface CancelAppointmentByLookupInput {
  customerPhone: string;
  startAt?: string;
  date?: string;
  time?: string;
}

export interface AppointmentTransactionContext {
  findServiceById(id: string): Promise<ServiceRecord | null>;
  findBusinessHoursByDayOfWeek(dayOfWeek: number): Promise<BusinessHoursRecord | null>;
  findScheduledIntervalsInRange(range: TimeInterval): Promise<TimeInterval[]>;
  createAppointment(data: CreateAppointmentData): Promise<AppointmentRecord>;
}

export interface AppointmentsRepository {
  executeInTransaction<T>(
    work: (context: AppointmentTransactionContext) => Promise<T>,
  ): Promise<T>;
  findFutureScheduled(
    params: FindFutureScheduledAppointmentsParams,
  ): Promise<AppointmentRecord[]>;
  findOwnedByUser(
    params: FindOwnedAppointmentsParams,
  ): Promise<AppointmentRecord[]>;
  findById(id: string): Promise<AppointmentRecord | null>;
  findByPhoneAndStartAt(
    customerPhone: string,
    startAt: Date,
  ): Promise<AppointmentRecord[]>;
  markAsCancelled(id: string, cancelledAt: Date): Promise<AppointmentRecord>;
}

export interface AppointmentsServiceOptions {
  timeZone?: string;
  nowProvider?: () => Date;
}
