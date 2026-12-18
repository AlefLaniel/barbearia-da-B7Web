import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingApi, bookingQueryKeys } from '../booking.api';
import type { CreateAppointmentInput } from '../booking.types';

export function useActiveServices() {
  return useQuery({
    queryKey: bookingQueryKeys.activeServices,
    queryFn: bookingApi.listActiveServices,
  });
}

export function useDayAvailability(date: string, serviceId: string | null) {
  return useQuery({
    queryKey: bookingQueryKeys.availability(date, serviceId ?? ''),
    queryFn: () => bookingApi.getAvailability(date, serviceId ?? ''),
    enabled: Boolean(serviceId && date),
    staleTime: 0,
  });
}

/**
 * Invalida disponibilidade e agendamentos tanto no sucesso quanto no erro:
 * um 409 indica que a grade exibida ficou desatualizada.
 */
export function useCreateAppointment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateAppointmentInput) => bookingApi.createAppointment(input),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingQueryKeys.availabilityRoot }),
        queryClient.invalidateQueries({ queryKey: bookingQueryKeys.appointmentsRoot }),
      ]);
    },
  });
}
