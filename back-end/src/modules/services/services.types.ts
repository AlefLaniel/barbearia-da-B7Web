export interface ServiceRecord {
  id: string;
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ServiceResponseDto {
  id: string;
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListServicesFilter {
  includeInactive?: boolean;
}

export interface CreateServiceInput {
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description?: string | null;
}

export interface CreateServiceData {
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
}

export interface UpdateServiceInput {
  name?: string;
  durationMinutes?: number;
  priceInCents?: number;
  description?: string | null;
}

export interface UpdateServiceData {
  name?: string;
  durationMinutes?: number;
  priceInCents?: number;
  description?: string | null;
  isActive?: boolean;
}

export interface ServicesRepository {
  findMany(filter: Required<ListServicesFilter>): Promise<ServiceRecord[]>;
  findById(id: string): Promise<ServiceRecord | null>;
  create(data: CreateServiceData): Promise<ServiceRecord>;
  update(id: string, data: UpdateServiceData): Promise<ServiceRecord>;
}
