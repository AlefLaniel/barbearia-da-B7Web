import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signJwt, verifyJwt } from './jwt-token.js';

const TEST_SECRET = 'test-jwt-secret-key-with-at-least-32-characters-long';
const OTHER_SECRET = 'other-jwt-secret-key-with-at-least-32-characters-long';

describe('jwt-token (RFC 7519 HS256 nativo)', () => {
  it('deve assinar um JWT HS256 em base64url e verificar suas claims com sucesso', () => {
    const fixedNow = new Date('2026-12-23T12:00:00.000Z');
    const token = signJwt(
      {
        sub: '2c8b4e31-0f1a-4c6e-9b2d-84a1c5e7f901',
        role: 'CUSTOMER',
        email: 'carlos@email.com',
        name: 'Carlos Pereira',
      },
      {
        secret: TEST_SECRET,
        expiresInSeconds: 3600,
        now: fixedNow,
      },
    );

    const segments = token.split('.');
    expect(segments).toHaveLength(3);
    expect(token).not.toContain('=');
    expect(token).not.toContain('+');
    expect(token).not.toContain('/');

    const claims = verifyJwt(token, {
      secret: TEST_SECRET,
      now: new Date('2026-12-23T12:30:00.000Z'),
    });

    const expectedIat = Math.floor(fixedNow.getTime() / 1000);
    expect(claims).toEqual({
      sub: '2c8b4e31-0f1a-4c6e-9b2d-84a1c5e7f901',
      role: 'CUSTOMER',
      email: 'carlos@email.com',
      name: 'Carlos Pereira',
      iat: expectedIat,
      exp: expectedIat + 3600,
    });
  });

  it('deve rejeitar token expirado (now >= exp) com AppError 401 UNAUTHORIZED', () => {
    const issuedAt = new Date('2026-12-23T12:00:00.000Z');
    const token = signJwt(
      {
        sub: 'user-1',
        role: 'ADMIN',
        email: 'admin@barbeariab7.local',
        name: 'Administrador',
      },
      {
        secret: TEST_SECRET,
        expiresInSeconds: 60,
        now: issuedAt,
      },
    );

    expect(() =>
      verifyJwt(token, {
        secret: TEST_SECRET,
        now: new Date('2026-12-23T12:01:00.000Z'),
      }),
    ).toThrowError(
      expect.objectContaining({
        name: 'AppError',
        code: 'UNAUTHORIZED',
        statusCode: 401,
      }),
    );
  });

  it('deve rejeitar token assinado com outro segredo ou com payload adulterado', () => {
    const token = signJwt(
      {
        sub: 'user-1',
        role: 'CUSTOMER',
        email: 'cliente@barbeariab7.local',
        name: 'Cliente',
      },
      {
        secret: TEST_SECRET,
        expiresInSeconds: 3600,
      },
    );

    expect(() => verifyJwt(token, { secret: OTHER_SECRET })).toThrowError(
      expect.objectContaining({
        code: 'UNAUTHORIZED',
        statusCode: 401,
      }),
    );

    const [headerPart, , signaturePart] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sub: 'user-1',
        role: 'ADMIN',
        email: 'cliente@barbeariab7.local',
        name: 'Cliente',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      'utf-8',
    ).toString('base64url');

    const tamperedToken = `${headerPart}.${tamperedPayload}.${signaturePart}`;
    expect(() => verifyJwt(tamperedToken, { secret: TEST_SECRET })).toThrowError(
      expect.objectContaining({
        code: 'UNAUTHORIZED',
        statusCode: 401,
      }),
    );
  });

  it('deve rejeitar algoritmos diferentes de HS256 (incluindo alg: "none")', () => {
    const noneHeader = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' }),
      'utf-8',
    ).toString('base64url');
    const validPayload = Buffer.from(
      JSON.stringify({
        sub: 'user-1',
        role: 'ADMIN',
        email: 'admin@barbeariab7.local',
        name: 'Admin',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      'utf-8',
    ).toString('base64url');

    const forgedHmac = createHmac('sha256', TEST_SECRET)
      .update(`${noneHeader}.${validPayload}`)
      .digest('base64url');

    expect(() =>
      verifyJwt(`${noneHeader}.${validPayload}.${forgedHmac}`, {
        secret: TEST_SECRET,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: 'UNAUTHORIZED',
        statusCode: 401,
      }),
    );
  });

  it('deve rejeitar claims fora do schema Zod mesmo quando a assinatura HMAC for válida', () => {
    const validHeader = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
      'utf-8',
    ).toString('base64url');
    const invalidClaimsPayload = Buffer.from(
      JSON.stringify({
        sub: 'user-1',
        role: 'SUPERUSER_INVALIDO',
        email: 'email-invalido',
        name: '',
        iat: 1000,
        exp: 9999999999,
      }),
      'utf-8',
    ).toString('base64url');
    const signature = createHmac('sha256', TEST_SECRET)
      .update(`${validHeader}.${invalidClaimsPayload}`)
      .digest('base64url');

    expect(() =>
      verifyJwt(`${validHeader}.${invalidClaimsPayload}.${signature}`, {
        secret: TEST_SECRET,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: 'UNAUTHORIZED',
        statusCode: 401,
      }),
    );
  });

  it('deve rejeitar tokens ausentes, malformados ou segredos com menos de 32 caracteres', () => {
    expect(() => verifyJwt('', { secret: TEST_SECRET })).toThrowError(
      expect.objectContaining({ code: 'UNAUTHORIZED', statusCode: 401 }),
    );
    expect(() => verifyJwt('apenas.duaspartes', { secret: TEST_SECRET })).toThrowError(
      expect.objectContaining({ code: 'UNAUTHORIZED', statusCode: 401 }),
    );
    expect(() => verifyJwt('$$$.@@@.!!!', { secret: TEST_SECRET })).toThrowError(
      expect.objectContaining({ code: 'UNAUTHORIZED', statusCode: 401 }),
    );

    expect(() =>
      signJwt(
        {
          sub: 'user-1',
          role: 'CUSTOMER',
          email: 'a@b.com',
          name: 'Teste',
        },
        { secret: 'curto', expiresInSeconds: 3600 },
      ),
    ).toThrow(/pelo menos 32 caracteres/);
  });
});
