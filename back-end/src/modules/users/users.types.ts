import type {
  PublicUserRecord,
  UserResponseDto,
  UserRole,
} from '../auth/auth.types.js';

export type { PublicUserRecord, UserResponseDto, UserRole };

export const MANAGEABLE_TEAM_ROLES = ['EMPLOYEE', 'ADMIN'] as const;

export type ManageableTeamRole = (typeof MANAGEABLE_TEAM_ROLES)[number];

export interface ListUsersFilter {
  role?: UserRole;
  includeInactive?: boolean;
  search?: string;
}

export interface FindManyUsersRepositoryParams {
  role?: UserRole;
  includeInactive: boolean;
}

export interface CreateUserInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role?: ManageableTeamRole;
}

export interface CreateUserData {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: ManageableTeamRole;
  isActive: true;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  password?: string;
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  passwordHash?: string;
  isActive?: boolean;
}

export interface UsersRepository {
  findMany(params: FindManyUsersRepositoryParams): Promise<PublicUserRecord[]>;
  findById(id: string): Promise<PublicUserRecord | null>;
  findByEmail(email: string): Promise<PublicUserRecord | null>;
  create(data: CreateUserData): Promise<PublicUserRecord>;
  update(id: string, data: UpdateUserData): Promise<PublicUserRecord>;
}
