import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  usersManagementApi,
  usersManagementQueryKeys,
  type CreateUserInput,
  type ListUsersFilters,
  type UpdateUserInput,
} from '../users-management.api';

export function useUsers(filters: ListUsersFilters = {}) {
  return useQuery({
    queryKey: usersManagementQueryKeys.usersList(filters),
    queryFn: () => usersManagementApi.listUsers(filters),
  });
}

function useInvalidateUsersCache() {
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({
      queryKey: usersManagementQueryKeys.usersRoot,
    });
}

export function useCreateUser() {
  const invalidate = useInvalidateUsersCache();

  return useMutation({
    mutationFn: (input: CreateUserInput) =>
      usersManagementApi.createUser(input),
    onSuccess: invalidate,
  });
}

export interface UpdateUserVariables {
  id: string;
  input: UpdateUserInput;
}

export function useUpdateUser() {
  const invalidate = useInvalidateUsersCache();

  return useMutation({
    mutationFn: ({ id, input }: UpdateUserVariables) =>
      usersManagementApi.updateUser(id, input),
    onSuccess: invalidate,
  });
}

export interface ToggleUserStatusVariables {
  id: string;
  activate: boolean;
}

export function useToggleUserStatus() {
  const invalidate = useInvalidateUsersCache();

  return useMutation({
    mutationFn: ({ id, activate }: ToggleUserStatusVariables) =>
      activate
        ? usersManagementApi.activateUser(id)
        : usersManagementApi.deactivateUser(id),
    onSuccess: invalidate,
  });
}
