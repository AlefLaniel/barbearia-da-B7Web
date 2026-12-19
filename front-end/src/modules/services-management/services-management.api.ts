import { apiClient, type ApiClient } from '../../infra/http/api-client';

/** Contratos espelhados de `back-end/src/modules/services/services.schema.ts`. */
export interface ManagedService {
  id: string;
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceInput {
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
}

export const servicesManagementQueryKeys = {
  servicesRoot: ['services'] as const,
  allServices: ['services', 'all'] as const,
  availabilityRoot: ['availability'] as const,
};

export function createServicesManagementApi(client: ApiClient = apiClient) {
  return {
    listAllServices: () =>
      client.get<ManagedService[]>('/services', { query: { includeInactive: true } }),
    createService: (input: ServiceInput) =>
      client.post<ManagedService, ServiceInput>('/services', input),
    updateService: (id: string, input: ServiceInput) =>
      client.patch<ManagedService, ServiceInput>(`/services/${id}`, input),
    deactivateService: (id: string) =>
      client.patch<ManagedService>(`/services/${id}/deactivate`),
    activateService: (id: string) => client.patch<ManagedService>(`/services/${id}/activate`),
  };
}

export const servicesManagementApi = createServicesManagementApi();
