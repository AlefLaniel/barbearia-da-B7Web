import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../errors/app-error.js';

export const USER_ROLES = ['CUSTOMER', 'EMPLOYEE', 'ADMIN'] as const;

export type UserRole = (typeof USER_ROLES)[number];

const JWT_ALGORITHM = 'HS256';
const JWT_TYPE = 'JWT';
const MIN_SECRET_LENGTH = 32;
const BASE64URL_SEGMENT_REGEX = /^[A-Za-z0-9_-]+$/;

const jwtHeaderSchema = z.object({
  alg: z.literal(JWT_ALGORITHM),
  typ: z.literal(JWT_TYPE).optional(),
});

export const jwtClaimsSchema = z.object({
  sub: z.string().trim().min(1),
  role: z.enum(USER_ROLES),
  email: z.string().trim().email(),
  name: z.string().trim().min(1),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});

export type JwtClaims = z.infer<typeof jwtClaimsSchema>;

export interface SignJwtPayloadInput {
  sub: string;
  role: UserRole;
  email: string;
  name: string;
}

export interface SignJwtOptions {
  secret: string;
  expiresInSeconds: number;
  now?: Date;
}

export interface VerifyJwtOptions {
  secret: string;
  now?: Date;
}

function encodeBase64UrlJson(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
}

function decodeBase64UrlJson(segment: string): unknown {
  if (!BASE64URL_SEGMENT_REGEX.test(segment)) {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação malformado.');
  }

  try {
    const rawJson = Buffer.from(segment, 'base64url').toString('utf-8');
    return JSON.parse(rawJson) as unknown;
  } catch {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação malformado.');
  }
}

function assertValidSecret(secret: string): void {
  if (typeof secret !== 'string' || secret.trim().length < MIN_SECRET_LENGTH) {
    throw new Error(
      `O segredo JWT deve possuir pelo menos ${MIN_SECRET_LENGTH} caracteres.`,
    );
  }
}

/**
 * Assina um token JWT compatível com a RFC 7519 usando HMAC SHA-256 (`HS256`) e `base64url`.
 */
export function signJwt(
  payload: SignJwtPayloadInput,
  options: SignJwtOptions,
): string {
  assertValidSecret(options.secret);

  if (!Number.isInteger(options.expiresInSeconds) || options.expiresInSeconds <= 0) {
    throw new Error('O tempo de expiração do JWT deve ser um inteiro positivo.');
  }

  const nowDate = options.now ?? new Date();
  const issuedAtSeconds = Math.floor(nowDate.getTime() / 1000);
  const expiresAtSeconds = issuedAtSeconds + options.expiresInSeconds;

  const validatedClaims = jwtClaimsSchema.parse({
    sub: payload.sub,
    role: payload.role,
    email: payload.email,
    name: payload.name,
    iat: issuedAtSeconds,
    exp: expiresAtSeconds,
  });

  const encodedHeader = encodeBase64UrlJson({
    alg: JWT_ALGORITHM,
    typ: JWT_TYPE,
  });
  const encodedPayload = encodeBase64UrlJson(validatedClaims);
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signature = createHmac('sha256', options.secret)
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

/**
 * Verifica um token JWT `HS256` validando formato `base64url`, `header.alg === "HS256"`,
 * assinatura HMAC em tempo constante (`timingSafeEqual`), expiração (`exp`) e schema Zod das claims.
 */
export function verifyJwt(token: string, options: VerifyJwtOptions): JwtClaims {
  assertValidSecret(options.secret);

  if (typeof token !== 'string' || token.trim().length === 0) {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação ausente.');
  }

  const segments = token.split('.');
  if (segments.length !== 3) {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação malformado.');
  }

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  if (
    !encodedHeader ||
    !encodedPayload ||
    !encodedSignature ||
    !BASE64URL_SEGMENT_REGEX.test(encodedSignature)
  ) {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação malformado.');
  }

  const parsedHeader = jwtHeaderSchema.safeParse(decodeBase64UrlJson(encodedHeader));
  if (!parsedHeader.success) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Cabeçalho ou algoritmo do token JWT inválido.',
    );
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSignatureBuffer = createHmac('sha256', options.secret)
    .update(signingInput)
    .digest();
  const providedSignatureBuffer = Buffer.from(encodedSignature, 'base64url');

  if (
    providedSignatureBuffer.toString('base64url') !== encodedSignature ||
    providedSignatureBuffer.length !== expectedSignatureBuffer.length ||
    !timingSafeEqual(providedSignatureBuffer, expectedSignatureBuffer)
  ) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Assinatura do token de autenticação inválida.',
    );
  }

  const parsedClaims = jwtClaimsSchema.safeParse(decodeBase64UrlJson(encodedPayload));
  if (!parsedClaims.success) {
    throw AppError.unauthorized(
      'UNAUTHORIZED',
      'Claims do token de autenticação inválidas.',
    );
  }

  const nowInSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  if (
    parsedClaims.data.exp <= nowInSeconds ||
    parsedClaims.data.exp <= parsedClaims.data.iat
  ) {
    throw AppError.unauthorized('UNAUTHORIZED', 'Token de autenticação expirado.');
  }

  return parsedClaims.data;
}
