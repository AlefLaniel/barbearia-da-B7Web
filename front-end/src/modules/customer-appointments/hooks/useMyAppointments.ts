import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingQueryKeys } from '../../booking/booking.api';
import {
  customerAppointmentsApi,
  myAppointmentsQueryKeys,
} from '../customer-appointments.api';

/** Consulta os agendamentos pertencentes ao usuário autenticado (`GET /api/appointments/me`). */
export function useMyAppointments(includeHistory = false) {
  return useQuery({
    queryKey: myAppointmentsQueryKeys.list(includeHistory),
    queryFn: () => customerAppointmentsApi.listMyAppointments(includeHistory),
  });
}

/** Cancela um agendamento próprio pelo ID e invalida os caches de agenda e disponibilidade. */
export function useCancelMyAppointment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (appointmentId: string) =>
      customerAppointmentsApi.cancelById(appointmentId),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: bookingQueryKeys.appointmentsRoot,
        }),
        queryClient.invalidateQueries({
          queryKey: bookingQueryKeys.availabilityRoot,
        }),
      ]);
    },
  });
}
