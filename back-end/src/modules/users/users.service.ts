import {
  extractPhoneDigits,
  isPhoneLikeSearchTerm,
  normalizePhone,
} from '../../shared/contact/phone-normalizer.js';
import { AppError } from '../../shared/errors/app-error.js';
import { hashPassword } from '../../shared/security/password-hasher.js';
import {
  createUserBodySchema,
  listUsersFilterSchema,
  updateUserBodySchema,
  userIdParamsSchema,
} from './users.schema.js';
import type {
  CreateUserInput,
  ListUsersFilter,
  PublicUserRecord,
  UpdateUserData,
  UpdateUserInput,
  UsersRepository,
} from './users.types.js';

function matchesUserSearchFilter(
  user: PublicUserRecord,
  rawSearchTerm: string,
): boolean {
  const normalizedLowerTerm = rawSearchTerm.trim().toLocaleLowerCase('pt-BR');

  if (normalizedLowerTerm.length === 0) {
    return true;
  }

  if (user.name.toLocaleLowerCase('pt-BR').includes(normalizedLowerTerm)) {
    return true;
  }

  if (user.email.toLocaleLowerCase('pt-BR').includes(normalizedLowerTerm)) {
    return true;
  }

  if (!isPhoneLikeSearchTerm(rawSearchTerm)) {
    return false;
  }

  const searchDigits = extractPhoneDigits(rawSearchTerm);
  return searchDigits.length > 0 && user.phone.includes(searchDigits);
}

export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  public async listUsers(filter: ListUsersFilter = {}): Promise<PublicUserRecord[]> {
    const parsedFilter = listUsersFilterSchema.safeParse(filter);

    if (!parsedFilter.success) {
      const message = parsedFilter.error.issues
        .map((issue) => issue.message)
        .join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    const { role, includeInactive, search } = parsedFilter.data;
    const users = await this.usersRepository.findMany({
      role,
      includeInactive,
    });

    const filtered =
      search !== undefined
        ? users.filter((user) => matchesUserSearchFilter(user, search))
        : users;

    return [...filtered].sort((first, second) =>
      first.name.localeCompare(second.name, 'pt-BR', { sensitivity: 'base' }),
    );
  }

  public async createUser(input: CreateUserInput): Promise<PublicUserRecord> {
    const parsed = createUserBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const normalizedPhone = normalizePhone(parsed.data.phone);

    const existingUser = await this.usersRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw AppError.conflict(
        'EMAIL_ALREADY_EXISTS',
        'Já existe uma conta cadastrada com este e-mail.',
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);

    return this.usersRepository.create({
      name: parsed.data.name,
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      role: parsed.data.role,
      isActive: true,
    });
  }

  public async updateUser(
    id: string,
    input: UpdateUserInput,
    actorUserId: string,
  ): Promise<PublicUserRecord> {
    const validatedId = this.parseUserId(id);
    const parsed = updateUserBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    const existingUser = await this.ensureUserExists(validatedId);

    if (
      existingUser.id === actorUserId &&
      parsed.data.role !== undefined &&
      parsed.data.role !== 'ADMIN'
    ) {
      throw AppError.unprocessableEntity(
        'SELF_ACTION_FORBIDDEN',
        'Não é permitido alterar o próprio perfil de administrador para outro papel.',
      );
    }

    const updateData: UpdateUserData = {};

    if (parsed.data.name !== undefined) {
      updateData.name = parsed.data.name;
    }

    if (parsed.data.email !== undefined) {
      const normalizedEmail = parsed.data.email.trim().toLowerCase();
      const userWithSameEmail =
        await this.usersRepository.findByEmail(normalizedEmail);

      if (userWithSameEmail && userWithSameEmail.id !== existingUser.id) {
        throw AppError.conflict(
          'EMAIL_ALREADY_EXISTS',
          'Já existe uma conta cadastrada com este e-mail.',
        );
      }

      updateData.email = normalizedEmail;
    }

    if (parsed.data.phone !== undefined) {
      updateData.phone = normalizePhone(parsed.data.phone);
    }

    if (parsed.data.role !== undefined) {
      updateData.role = parsed.data.role;
    }

    if (parsed.data.password !== undefined) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
    }

    return this.usersRepository.update(existingUser.id, updateData);
  }

  public async deactivateUser(
    id: string,
    actorUserId: string,
  ): Promise<PublicUserRecord> {
    const validatedId = this.parseUserId(id);
    const existingUser = await this.ensureUserExists(validatedId);

    if (existingUser.id === actorUserId) {
      throw AppError.unprocessableEntity(
        'SELF_ACTION_FORBIDDEN',
        'Não é permitido desativar a própria conta de administrador.',
      );
    }

    return this.usersRepository.update(existingUser.id, { isActive: false });
  }

  public async activateUser(id: string): Promise<PublicUserRecord> {
    const validatedId = this.parseUserId(id);
    const existingUser = await this.ensureUserExists(validatedId);

    return this.usersRepository.update(existingUser.id, { isActive: true });
  }

  private parseUserId(id: string): string {
    const parsed = userIdParamsSchema.safeParse({ id });

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('VALIDATION_ERROR', message);
    }

    return parsed.data.id;
  }

  private async ensureUserExists(id: string): Promise<PublicUserRecord> {
    const existingUser = await this.usersRepository.findById(id);

    if (!existingUser) {
      throw AppError.notFound('USER_NOT_FOUND', 'Usuário não encontrado.');
    }

    return existingUser;
  }
}
