import type { FastifyReply } from 'fastify';
import type { AuthenticatedUser } from '../../infra/http/auth-guard.js';
import { AppError, HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { UsersService } from './users.service.js';
import type {
  CreateUserInput,
  ListUsersFilter,
  PublicUserRecord,
  UpdateUserInput,
  UserResponseDto,
} from './users.types.js';

function toUserResponseDto(user: PublicUserRecord): UserResponseDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function requireAuthenticatedActorId(request: {
  authUser?: AuthenticatedUser;
}): string {
  if (!request.authUser) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Autenticação obrigatória para gerenciar usuários.',
    );
  }

  return request.authUser.id;
}

export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  public list = async (
    request: {
      query: {
        role?: ListUsersFilter['role'];
        includeInactive: boolean;
        search?: string;
      };
    },
    reply: FastifyReply,
  ): Promise<UserResponseDto[]> => {
    const users = await this.usersService.listUsers({
      role: request.query.role,
      includeInactive: request.query.includeInactive,
      search: request.query.search,
    });

    reply.status(HTTP_STATUS.OK);
    return users.map(toUserResponseDto);
  };

  public create = async (
    request: { body: CreateUserInput },
    reply: FastifyReply,
  ): Promise<UserResponseDto> => {
    const createdUser = await this.usersService.createUser(request.body);

    reply.status(HTTP_STATUS.CREATED);
    return toUserResponseDto(createdUser);
  };

  public update = async (
    request: {
      params: { id: string };
      body: UpdateUserInput;
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<UserResponseDto> => {
    const actorUserId = requireAuthenticatedActorId(request);
    const updatedUser = await this.usersService.updateUser(
      request.params.id,
      request.body,
      actorUserId,
    );

    reply.status(HTTP_STATUS.OK);
    return toUserResponseDto(updatedUser);
  };

  public deactivate = async (
    request: {
      params: { id: string };
      authUser?: AuthenticatedUser;
    },
    reply: FastifyReply,
  ): Promise<UserResponseDto> => {
    const actorUserId = requireAuthenticatedActorId(request);
    const deactivatedUser = await this.usersService.deactivateUser(
      request.params.id,
      actorUserId,
    );

    reply.status(HTTP_STATUS.OK);
    return toUserResponseDto(deactivatedUser);
  };

  public activate = async (
    request: { params: { id: string } },
    reply: FastifyReply,
  ): Promise<UserResponseDto> => {
    const activatedUser = await this.usersService.activateUser(request.params.id);

    reply.status(HTTP_STATUS.OK);
    return toUserResponseDto(activatedUser);
  };
}
