import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError, HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { AuthService } from './auth.service.js';
import type {
  AuthSessionResponseDto,
  AuthSessionResult,
  LoginInput,
  PublicUserRecord,
  RegisterCustomerInput,
  UserResponseDto,
} from './auth.types.js';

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

function toAuthSessionResponseDto(
  session: AuthSessionResult,
): AuthSessionResponseDto {
  return {
    token: session.token,
    user: toUserResponseDto(session.user),
  };
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  public register = async (
    request: FastifyRequest<{ Body: RegisterCustomerInput }>,
    reply: FastifyReply,
  ): Promise<AuthSessionResponseDto> => {
    const session = await this.authService.register(request.body);

    reply.status(HTTP_STATUS.CREATED);
    return toAuthSessionResponseDto(session);
  };

  public login = async (
    request: FastifyRequest<{ Body: LoginInput }>,
    reply: FastifyReply,
  ): Promise<AuthSessionResponseDto> => {
    const session = await this.authService.login(request.body);

    reply.status(HTTP_STATUS.OK);
    return toAuthSessionResponseDto(session);
  };

  public me = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<UserResponseDto> => {
    if (!request.authUser) {
      throw AppError.unauthorized(
        'UNAUTHORIZED',
        'Autenticação obrigatória para consultar o perfil.',
      );
    }

    const user = await this.authService.getProfile(request.authUser.id);

    reply.status(HTTP_STATUS.OK);
    return toUserResponseDto(user);
  };
}
