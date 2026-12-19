import { apiClient, type ApiClient } from '../../infra/http/api-client';

/** Contratos espelhados de `back-end/src/modules/business-hours/business-hours.schema.ts`. */
export interface BusinessHoursDay {
  id: string;
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  updatedAt: string;
}

export interface BusinessHoursDayInput {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
}

export interface UpdateBusinessHoursInput {
  days: BusinessHoursDayInput[];
}

export const businessHoursQueryKeys = {
  businessHours: ['business-hours'] as const,
  servicesRoot: ['services'] as const,
  availabilityRoot: ['availability'] as const,
};

export function createBusinessHoursApi(client: ApiClient = apiClient) {
  return {
    listBusinessHours: () => client.get<BusinessHoursDay[]>('/business-hours'),
    updateBusinessHours: (input: UpdateBusinessHoursInput) =>
      client.put<BusinessHoursDay[], UpdateBusinessHoursInput>('/business-hours', input),
  };
}

export const businessHoursApi = createBusinessHoursApi();
