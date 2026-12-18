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
      .mockResolvedValueOnce(createJsonResponse(200, { id: 'appt-1', status: 'CANCELLED' }));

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
