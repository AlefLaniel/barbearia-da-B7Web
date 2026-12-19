import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  businessHoursApi,
  businessHoursQueryKeys,
  type UpdateBusinessHoursInput,
} from '../business-hours.api';

export function useBusinessHours() {
  return useQuery({
    queryKey: businessHoursQueryKeys.businessHours,
    queryFn: businessHoursApi.listBusinessHours,
  });
}

/** O expediente altera diretamente a grade de disponibilidade exibida aos clientes. */
export function useUpdateBusinessHours() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateBusinessHoursInput) => businessHoursApi.updateBusinessHours(input),
    onSuccess: (updatedDays) => {
      queryClient.setQueryData(businessHoursQueryKeys.businessHours, updatedDays);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: businessHoursQueryKeys.businessHours }),
        queryClient.invalidateQueries({ queryKey: businessHoursQueryKeys.servicesRoot }),
        queryClient.invalidateQueries({ queryKey: businessHoursQueryKeys.availabilityRoot }),
      ]);
    },
  });
}
