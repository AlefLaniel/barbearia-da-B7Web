export const AUTH_TOKEN_STORAGE_KEY = 'barbearia_b7web.auth_token';

export function getStoredToken(): string | null {
  try {
    const rawValue = globalThis.localStorage?.getItem(AUTH_TOKEN_STORAGE_KEY);
    const trimmed = rawValue?.trim() ?? '';
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (trimmed.length === 0) {
      globalThis.localStorage?.removeItem(AUTH_TOKEN_STORAGE_KEY);
      return;
    }

    globalThis.localStorage?.setItem(AUTH_TOKEN_STORAGE_KEY, trimmed);
  } catch {
    // Ambientes restritos sem acesso ao Web Storage operam apenas em memória.
  }
}

export function clearStoredToken(): void {
  try {
    globalThis.localStorage?.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignora falhas de acesso ao Web Storage na limpeza.
  }
}

export const tokenStorage = {
  getStoredToken,
  setStoredToken,
  clearStoredToken,
};
