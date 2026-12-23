import { env } from '../../config/env.js';
import { normalizePhone } from '../../shared/contact/phone-normalizer.js';
import { AppError } from '../../shared/errors/app-error.js';
import { signJwt } from '../../shared/security/jwt-token.js';
import {
  hashPassword,
  verifyPassword,
} from '../../shared/security/password-hasher.js';
import { loginBodySchema, registerBodySchema } from './auth.schema.js';
import type {
  AuthRepository,
  AuthSessionResult,
  AuthUserWithPasswordRecord,
  LoginInput,
  PublicUserRecord,
  RegisterCustomerInput,
} from './auth.types.js';

const DUMMY_SCRYPT_HASH = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

export interface AuthServiceOptions {
  jwtSecret?: string;
  jwtExpiresInSeconds?: number;
  nowProvider?: () => Date;
}

function stripPasswordHash(user: AuthUserWithPasswordRecord): PublicUserRecord {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export class AuthService {
  private readonly jwtSecret: string;
  private readonly jwtExpiresInSeconds: number;
  private readonly nowProvider: () => Date;

  constructor(
    private readonly authRepository: AuthRepository,
    options: AuthServiceOptions = {},
  ) {
    this.jwtSecret = options.jwtSecret ?? env.JWT_SECRET;
    this.jwtExpiresInSeconds =
      options.jwtExpiresInSeconds ?? env.JWT_EXPIRES_IN_SECONDS;
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  public async register(input: RegisterCustomerInput): Promise<AuthSessionResult> {
    const parsed = registerBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const normalizedPhone = normalizePhone(parsed.data.phone);

    const existingUser =
      await this.authRepository.findByEmailWithPassword(normalizedEmail);

    if (existingUser) {
      throw AppError.conflict(
        'EMAIL_ALREADY_EXISTS',
        'Já existe uma conta cadastrada com este e-mail.',
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const createdUser = await this.authRepository.createCustomer({
      name: parsed.data.name,
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      role: 'CUSTOMER',
      isActive: true,
    });

    const token = this.issueAccessToken(createdUser);

    return {
      token,
      user: createdUser,
    };
  }

  public async login(input: LoginInput): Promise<AuthSessionResult> {
    const parsed = loginBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const existingUser =
      await this.authRepository.findByEmailWithPassword(normalizedEmail);

    if (!existingUser) {
      await verifyPassword(parsed.data.password, DUMMY_SCRYPT_HASH);
      throw AppError.unauthorized(
        'INVALID_CREDENTIALS',
        'E-mail ou senha inválidos.',
      );
    }

    const isPasswordValid = await verifyPassword(
      parsed.data.password,
      existingUser.passwordHash,
    );

    if (!isPasswordValid) {
      throw AppError.unauthorized(
        'INVALID_CREDENTIALS',
        'E-mail ou senha inválidos.',
      );
    }

    if (!existingUser.isActive) {
      throw AppError.forbidden(
        'USER_INACTIVE',
        'Esta conta de usuário está desativada.',
      );
    }

    const publicUser = stripPasswordHash(existingUser);
    const token = this.issueAccessToken(publicUser);

    return {
      token,
      user: publicUser,
    };
  }

  public async getProfile(userId: string): Promise<PublicUserRecord> {
    const user = await this.authRepository.findPublicById(userId);

    if (!user || !user.isActive) {
      throw AppError.unauthorized(
        'UNAUTHORIZED',
        'Sessão inválida ou usuário inativo.',
      );
    }

    return user;
  }

  private issueAccessToken(user: PublicUserRecord): string {
    return signJwt(
      {
        sub: user.id,
        role: user.role,
        email: user.email,
        name: user.name,
      },
      {
        secret: this.jwtSecret,
        expiresInSeconds: this.jwtExpiresInSeconds,
        now: this.nowProvider(),
      },
    );
  }
}
