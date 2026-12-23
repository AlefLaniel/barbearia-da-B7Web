import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnv, resolveDotenvPath } from './env.js';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b7web-env-test-'));
  tempDirs.push(dir);
  return dir;
}

describe('env config', () => {
  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('resolveDotenvPath encontra .env tanto a partir de src/config quanto de dist/src/config', () => {
    const projectRoot = createTempDir();
    const dotenvFile = path.join(projectRoot, '.env');
    fs.writeFileSync(dotenvFile, 'PORT=3333\n');

    const srcConfigDir = path.join(projectRoot, 'src', 'config');
    const distConfigDir = path.join(projectRoot, 'dist', 'src', 'config');
    fs.mkdirSync(srcConfigDir, { recursive: true });
    fs.mkdirSync(distConfigDir, { recursive: true });

    expect(resolveDotenvPath(srcConfigDir)).toBe(dotenvFile);
    expect(resolveDotenvPath(distConfigDir)).toBe(dotenvFile);
  });

  it('parseEnv valida JWT_SECRET com mínimo de 32 caracteres e aplica padrões esperados', () => {
    const parsed = parseEnv({
      DATABASE_URL: 'file:./dev.db',
      JWT_SECRET: '12345678901234567890123456789012',
    });

    expect(parsed.PORT).toBe(3333);
    expect(parsed.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(parsed.BARBERSHOP_TIMEZONE).toBe('America/Sao_Paulo');
    expect(parsed.JWT_EXPIRES_IN_SECONDS).toBe(86400);

    expect(() =>
      parseEnv({
        DATABASE_URL: 'file:./dev.db',
        JWT_SECRET: 'segredo-curto',
      }),
    ).toThrow(/JWT_SECRET/);
  });
});
