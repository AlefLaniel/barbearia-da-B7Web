import { describe, expect, it } from 'vitest';
import { DEFAULT_API_BASE_URL, parseEnv } from './env';

describe('parseEnv', () => {
  it('usa URL padrão quando VITE_API_BASE_URL não é informada ou está vazia', () => {
    expect(parseEnv({}).VITE_API_BASE_URL).toBe(DEFAULT_API_BASE_URL);
    expect(parseEnv({ VITE_API_BASE_URL: '   ' }).VITE_API_BASE_URL).toBe(
      DEFAULT_API_BASE_URL,
    );
  });

  it('remove barras finais da URL configurada', () => {
    expect(
      parseEnv({ VITE_API_BASE_URL: 'http://localhost:3333/api///' })
        .VITE_API_BASE_URL,
    ).toBe('http://localhost:3333/api');
  });

  it('lança erro descritivo quando VITE_API_BASE_URL é inválida', () => {
    expect(() => parseEnv({ VITE_API_BASE_URL: 'url-invalida' })).toThrow(
      /VITE_API_BASE_URL/,
    );
    expect(() =>
      parseEnv({ VITE_API_BASE_URL: 'ftp://localhost:3333/api' }),
    ).toThrow(/VITE_API_BASE_URL/);
  });
});
