import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingQueryKeys } from '../../booking/booking.api';
import { scheduleApi, type AppointmentFilters } from '../appointments.api';

export const scheduleQueryKeys = {
  futureAppointments: (filters: AppointmentFilters) =>
    [
      ...bookingQueryKeys.appointmentsRoot,
      'future',
      filters.date ?? '',
      filters.customer ?? '',
    ] as const,
};

export function useFutureAppointments(filters: AppointmentFilters) {
  return useQuery({
    queryKey: scheduleQueryKeys.futureAppointments(filters),
    queryFn: () => scheduleApi.listFutureAppointments(filters),
    select: (appointments) =>
      [...appointments].sort(
        (first, second) =>
          new Date(first.startAt).getTime() - new Date(second.startAt).getTime(),
      ),
  });
}

export function useCancelScheduledAppointment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (appointmentId: string) =>
      scheduleApi.cancelAppointment(appointmentId),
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
