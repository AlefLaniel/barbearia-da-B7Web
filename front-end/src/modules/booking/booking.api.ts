import { apiClient, type ApiClient } from '../../infra/http/api-client';
import type {
  Appointment,
  BookableService,
  CreateAppointmentInput,
  DayAvailability,
} from './booking.types';

export const APPOINTMENT_CONFLICT_CODE = 'APPOINTMENT_CONFLICT';

export const bookingQueryKeys = {
  activeServices: ['services', 'active'] as const,
  availabilityRoot: ['availability'] as const,
  availability: (date: string, serviceId: string) =>
    ['availability', date, serviceId] as const,
  appointmentsRoot: ['appointments'] as const,
};

export function createBookingApi(client: ApiClient = apiClient) {
  return {
    listActiveServices: () => client.get<BookableService[]>('/services'),
    getAvailability: (date: string, serviceId: string) =>
      client.get<DayAvailability>('/availability', { query: { date, serviceId } }),
    createAppointment: (input: CreateAppointmentInput) =>
      client.post<Appointment, CreateAppointmentInput>('/appointments', input),
  };
}

export const bookingApi = createBookingApi();
