import { apiClient, type ApiClient } from '../../infra/http/api-client';
import type { Appointment } from '../booking/booking.types';
import type { CancelByIdFormValues, CancelByLookupFormValues } from './customer-appointments.schema';

export type CancelAppointmentRequest =
  | { mode: 'lookup'; values: CancelByLookupFormValues }
  | { mode: 'id'; values: CancelByIdFormValues };

export const myAppointmentsQueryKeys = {
  all: ['appointments', 'me'] as const,
  list: (includeHistory: boolean) =>
    ['appointments', 'me', { includeHistory }] as const,
};

export function createCustomerAppointmentsApi(client: ApiClient = apiClient) {
  return {
    listMyAppointments: (includeHistory = false) =>
      client.get<Appointment[]>('/appointments/me', {
        query: { includeHistory },
      }),
    cancelByLookup: (input: CancelByLookupFormValues) =>
      client.post<Appointment, CancelByLookupFormValues>('/appointments/cancel', input),
    cancelById: (appointmentId: string) =>
      client.patch<Appointment>(`/appointments/${encodeURIComponent(appointmentId)}/cancel`),
  };
}

export const customerAppointmentsApi = createCustomerAppointmentsApi();
