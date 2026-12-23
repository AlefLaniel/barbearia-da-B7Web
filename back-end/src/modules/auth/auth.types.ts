import type { UserRole } from '../../shared/security/jwt-token.js';

export type { UserRole };

export interface PublicUserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthUserWithPasswordRecord extends PublicUserRecord {
  passwordHash: string;
}

export interface UserResponseDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionResult {
  token: string;
  user: PublicUserRecord;
}

export interface AuthSessionResponseDto {
  token: string;
  user: UserResponseDto;
}

export interface RegisterCustomerInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface CreateCustomerUserData {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'CUSTOMER';
  isActive: true;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthRepository {
  findByEmailWithPassword(email: string): Promise<AuthUserWithPasswordRecord | null>;
  findPublicById(id: string): Promise<PublicUserRecord | null>;
  createCustomer(data: CreateCustomerUserData): Promise<PublicUserRecord>;
}
