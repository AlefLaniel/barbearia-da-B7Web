import { apiClient } from '../../infra/http/api-client';
import type {
  AuthSession,
  AuthUser,
  LoginCredentials,
  RegisterCustomerPayload,
} from './auth.types';

export const authApi = {
  register: (payload: RegisterCustomerPayload): Promise<AuthSession> =>
    apiClient.post<AuthSession, RegisterCustomerPayload>(
      '/auth/register',
      payload,
      { skipAuth: true },
    ),
  login: (credentials: LoginCredentials): Promise<AuthSession> =>
    apiClient.post<AuthSession, LoginCredentials>('/auth/login', credentials, {
      skipAuth: true,
    }),
  me: (signal?: AbortSignal): Promise<AuthUser> =>
    apiClient.get<AuthUser>('/auth/me', { signal }),
};
