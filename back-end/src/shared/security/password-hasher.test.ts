import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password-hasher.js';

describe('password-hasher (scrypt nativo)', () => {
  it('deve gerar hash no formato scrypt$<saltHex16Bytes>$<hashHex64Bytes> com salts distintos', async () => {
    const firstHash = await hashPassword('SenhaForte@123');
    const secondHash = await hashPassword('SenhaForte@123');

    expect(firstHash).not.toBe(secondHash);
    expect(firstHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(secondHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  });

  it('deve validar corretamente a senha original e rejeitar senha incorreta', async () => {
    const storedHash = await hashPassword('MinhaSenhaSegura!2026');

    await expect(
      verifyPassword('MinhaSenhaSegura!2026', storedHash),
    ).resolves.toBe(true);
    await expect(
      verifyPassword('MinhaSenhaSegura!2027', storedHash),
    ).resolves.toBe(false);
    await expect(verifyPassword('', storedHash)).resolves.toBe(false);
  });

  it('deve rejeitar senha vazia ao tentar gerar hash', async () => {
    await expect(hashPassword('')).rejects.toThrow(
      /senha para geração de hash não pode ser vazia/i,
    );
  });

  it('deve retornar false de forma segura para hashes malformados, truncados ou com prefixo inválido', async () => {
    await expect(verifyPassword('Senha@123', '')).resolves.toBe(false);
    await expect(verifyPassword('Senha@123', 'texto-plano')).resolves.toBe(false);
    await expect(
      verifyPassword(
        'Senha@123',
        `bcrypt$${'a'.repeat(32)}$${'b'.repeat(128)}`,
      ),
    ).resolves.toBe(false);
    await expect(
      verifyPassword('Senha@123', 'scrypt$saltcurto$hashcurto'),
    ).resolves.toBe(false);
    await expect(
      verifyPassword(
        'Senha@123',
        `scrypt$${'z'.repeat(32)}$${'a'.repeat(128)}`,
      ),
    ).resolves.toBe(false);
    await expect(
      verifyPassword(
        'Senha@123',
        `scrypt$${'a'.repeat(32)}$${'b'.repeat(128)}$extra`,
      ),
    ).resolves.toBe(false);
  });
});
