import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  servicesManagementApi,
  servicesManagementQueryKeys,
  type ServiceInput,
} from '../services-management.api';

export function useAllServices() {
  return useQuery({
    queryKey: servicesManagementQueryKeys.allServices,
    queryFn: servicesManagementApi.listAllServices,
  });
}

/** Serviços afetam o catálogo público e a grade de disponibilidade (duração). */
function useInvalidateServiceCaches() {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: servicesManagementQueryKeys.servicesRoot }),
      queryClient.invalidateQueries({ queryKey: servicesManagementQueryKeys.availabilityRoot }),
    ]);
}

export interface SaveServiceVariables {
  id: string | null;
  input: ServiceInput;
}

export function useSaveService() {
  const invalidate = useInvalidateServiceCaches();

  return useMutation({
    mutationFn: ({ id, input }: SaveServiceVariables) =>
      id ? servicesManagementApi.updateService(id, input) : servicesManagementApi.createService(input),
    onSuccess: invalidate,
  });
}

export interface ToggleServiceStatusVariables {
  id: string;
  activate: boolean;
}

export function useToggleServiceStatus() {
  const invalidate = useInvalidateServiceCaches();

  return useMutation({
    mutationFn: ({ id, activate }: ToggleServiceStatusVariables) =>
      activate
        ? servicesManagementApi.activateService(id)
        : servicesManagementApi.deactivateService(id),
    onSuccess: invalidate,
  });
}
