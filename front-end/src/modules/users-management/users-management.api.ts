import { apiClient, type ApiClient } from '../../infra/http/api-client';
import type { UserRole } from '../auth/auth.types';

export const MANAGEABLE_TEAM_ROLES = ['EMPLOYEE', 'ADMIN'] as const;

export type ManageableTeamRole = (typeof MANAGEABLE_TEAM_ROLES)[number];

/** Contrato público espelhado de `back-end/src/modules/users/users.schema.ts` (sem `passwordHash`). */
export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListUsersFilters {
  role?: UserRole;
  includeInactive?: boolean;
  search?: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: ManageableTeamRole;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  password?: string;
}

export const usersManagementQueryKeys = {
  usersRoot: ['users'] as const,
  usersList: (filters: ListUsersFilters = {}) =>
    [
      'users',
      'list',
      filters.role ?? 'ALL',
      filters.includeInactive ?? true,
      filters.search ?? '',
    ] as const,
};

export function createUsersManagementApi(client: ApiClient = apiClient) {
  return {
    listUsers: (filters: ListUsersFilters = {}) =>
      client.get<ManagedUser[]>('/users', {
        query: {
          role: filters.role,
          includeInactive: filters.includeInactive ?? true,
          search: filters.search,
        },
      }),
    createUser: (input: CreateUserInput) =>
      client.post<ManagedUser, CreateUserInput>('/users', input),
    updateUser: (id: string, input: UpdateUserInput) =>
      client.patch<ManagedUser, UpdateUserInput>(
        `/users/${encodeURIComponent(id)}`,
        input,
      ),
    deactivateUser: (id: string) =>
      client.patch<ManagedUser>(`/users/${encodeURIComponent(id)}/deactivate`),
    activateUser: (id: string) =>
      client.patch<ManagedUser>(`/users/${encodeURIComponent(id)}/activate`),
  };
}

export const usersManagementApi = createUsersManagementApi();
