import { apiClient, type ApiClient } from '../../infra/http/api-client';
import type { Appointment } from '../booking/booking.types';

export interface AppointmentFilters {
  date?: string;
  customer?: string;
}

export function createScheduleApi(client: ApiClient = apiClient) {
  return {
    listFutureAppointments: (filters: AppointmentFilters = {}) =>
      client.get<Appointment[]>('/appointments', {
        query: { date: filters.date, customer: filters.customer },
      }),
    cancelAppointment: (appointmentId: string) =>
      client.patch<Appointment>(
        `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
      ),
  };
}

export const scheduleApi = createScheduleApi();
