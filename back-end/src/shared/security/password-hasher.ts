import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

const HASH_ALGORITHM_PREFIX = 'scrypt';
const SALT_BYTE_LENGTH = 16;
const DERIVED_KEY_BYTE_LENGTH = 64;
const HEX_STRING_REGEX = /^[0-9a-f]+$/i;

const SCRYPT_COST_OPTIONS: ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
};

function deriveScryptKey(
  plainPassword: string,
  salt: Buffer,
  keyLength: number,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      plainPassword,
      salt,
      keyLength,
      SCRYPT_COST_OPTIONS,
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

function isValidHexOfByteLength(value: string, expectedByteLength: number): boolean {
  return (
    value.length === expectedByteLength * 2 && HEX_STRING_REGEX.test(value)
  );
}

/**
 * Gera um hash seguro de senha utilizando `scrypt` nativo com salt aleatório de 16 bytes.
 * Formato persistido: `scrypt$<saltHex>$<hashHex>`.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new Error('A senha para geração de hash não pode ser vazia.');
  }

  const salt = randomBytes(SALT_BYTE_LENGTH);
  const derivedKey = await deriveScryptKey(
    plainPassword,
    salt,
    DERIVED_KEY_BYTE_LENGTH,
  );

  return `${HASH_ALGORITHM_PREFIX}$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

/**
 * Verifica uma senha em texto plano contra um hash no formato `scrypt$<saltHex>$<hashHex>`
 * utilizando comparação em tempo constante (`timingSafeEqual`).
 */
export async function verifyPassword(
  plainPassword: string,
  storedPasswordHash: string,
): Promise<boolean> {
  if (
    typeof plainPassword !== 'string' ||
    plainPassword.length === 0 ||
    typeof storedPasswordHash !== 'string'
  ) {
    return false;
  }

  const parts = storedPasswordHash.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const [algorithm, saltHex, expectedHashHex] = parts;
  if (
    algorithm !== HASH_ALGORITHM_PREFIX ||
    !saltHex ||
    !expectedHashHex ||
    !isValidHexOfByteLength(saltHex, SALT_BYTE_LENGTH) ||
    !isValidHexOfByteLength(expectedHashHex, DERIVED_KEY_BYTE_LENGTH)
  ) {
    return false;
  }

  const saltBuffer = Buffer.from(saltHex, 'hex');
  const expectedHashBuffer = Buffer.from(expectedHashHex, 'hex');
  const derivedKeyBuffer = await deriveScryptKey(
    plainPassword,
    saltBuffer,
    expectedHashBuffer.length,
  );

  if (derivedKeyBuffer.length !== expectedHashBuffer.length) {
    return false;
  }

  return timingSafeEqual(derivedKeyBuffer, expectedHashBuffer);
}
