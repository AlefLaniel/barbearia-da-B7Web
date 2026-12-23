import { describe, expect, it, vi } from 'vitest';
import {
  API_ERROR_CODES,
  ApiClientError,
  createApiClient,
  isApiClientError,
  OFFLINE_API_MESSAGE,
} from './api-client';

function createJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiClient', () => {
  it('executa GET tipado serializando query params válidos e ignorando vazios', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      createJsonResponse(200, [{ id: '1', name: 'Corte Masculino' }]),
    );
    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api/',
      fetchFn: fetchMock,
    });

    const result = await client.get<Array<{ id: string; name: string }>>(
      '/services',
      {
        query: {
          includeInactive: true,
          customer: undefined,
          empty: '',
        },
      },
    );

    expect(result).toEqual([{ id: '1', name: 'Corte Masculino' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:3333/api/services?includeInactive=true',
    );
  });

  it('envia Content-Type application/json apenas quando há body na requisição', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(201, { id: 'appt-1' }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { id: 'appt-1', status: 'CANCELLED' }),
      );

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
    });

    await client.post('/appointments', { customerName: 'João Silva' });
    const postInit = fetchMock.mock.calls[0]?.[1];
    expect(postInit?.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });

    await client.patch('/appointments/appt-1/cancel');
    const patchInit = fetchMock.mock.calls[1]?.[1];
    expect(patchInit?.headers).toEqual({
      Accept: 'application/json',
    });
  });

  it('injeta header Authorization Bearer quando o tokenProvider retorna um token válido', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => createJsonResponse(200, { id: 'user-1' }));

    let currentToken: string | null = 'jwt-token-123';
    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
      tokenProvider: () => currentToken,
    });

    await client.get('/auth/me');
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer jwt-token-123',
    });

    currentToken = null;
    await client.get('/services');
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({
      Accept: 'application/json',
    });
  });

  it('não envia token Bearer em rotas públicas de login/cadastro ou com skipAuth', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        createJsonResponse(200, { token: 'novo-jwt' }),
      );

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
      tokenProvider: () => 'token-antigo',
    });

    await client.post('/auth/login', { email: 'a@b.com', password: '123456' });
    await client.post('/auth/register', {
      name: 'Ana',
      email: 'a@b.com',
      phone: '11999998888',
      password: '123456',
    });
    await client.get('/services', { skipAuth: true });

    for (const call of fetchMock.mock.calls) {
      const headers = call[1]?.headers as Record<string, string>;
      expect(headers.Authorization).toBeUndefined();
    }
  });

  it('aciona onUnauthorized ao receber 401 em requisição autenticada, mas ignora 401 em login/cadastro ou sem token', async () => {
    const onUnauthorized = vi.fn();
    const unauthorizedResponse = () =>
      createJsonResponse(401, {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Sessão inválida ou expirada.',
        },
      });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => unauthorizedResponse());

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
    });
    client.setOnUnauthorized(onUnauthorized);

    // 1) Sem token -> não foi requisição autenticada, não dispara onUnauthorized
    await expect(client.get('/appointments')).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
    expect(onUnauthorized).not.toHaveBeenCalled();

    // 2) Com token em /auth/login -> rota pública de auth, não dispara onUnauthorized
    client.setTokenProvider(() => 'jwt-valido');
    await expect(
      client.post('/auth/login', { email: 'x@y.com', password: 'errada' }),
    ).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(onUnauthorized).not.toHaveBeenCalled();

    // 3) Com token em rota protegida -> dispara onUnauthorized exatamente uma vez
    await expect(client.get('/auth/me')).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('traduz respostas de erro padronizadas do back-end (error.code e error.message)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      createJsonResponse(409, {
        error: {
          code: 'APPOINTMENT_CONFLICT',
          message: 'O horário selecionado não está mais disponível.',
        },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
    });

    await expect(
      client.post('/appointments', { serviceId: 'svc-1' }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(isApiClientError(error)).toBe(true);
      if (!isApiClientError(error)) {
        return false;
      }

      expect(error).toBeInstanceOf(ApiClientError);
      expect(error.code).toBe('APPOINTMENT_CONFLICT');
      expect(error.message).toBe(
        'O horário selecionado não está mais disponível.',
      );
      expect(error.statusCode).toBe(409);
      expect(error.isNetworkError).toBe(false);
      return true;
    });
  });

  it('retorna mensagem amigável quando a API estiver offline ou inacessível', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError('Failed to fetch'));

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
    });

    await expect(client.get('/health')).rejects.toMatchObject({
      code: API_ERROR_CODES.NETWORK_ERROR,
      message: OFFLINE_API_MESSAGE,
      statusCode: null,
      isNetworkError: true,
    });
  });

  it('preserva AbortError sem mascarar cancelamento intencional como queda de rede', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abortError);

    const client = createApiClient({
      baseUrl: 'http://localhost:3333/api',
      fetchFn: fetchMock,
    });

    await expect(client.get('/services')).rejects.toBe(abortError);
  });
});
