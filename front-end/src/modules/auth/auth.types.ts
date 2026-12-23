export const USER_ROLES = ['CUSTOMER', 'EMPLOYEE', 'ADMIN'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Cliente',
  EMPLOYEE: 'Funcionário',
  ADMIN: 'Admin',
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCustomerPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export function getHomePathForRole(role: UserRole): string {
  return role === 'CUSTOMER' ? '/' : '/admin/agenda';
}
