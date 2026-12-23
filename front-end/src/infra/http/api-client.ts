import { env } from '../../config/env';

export const API_ERROR_CODES = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  HTTP_ERROR: 'HTTP_ERROR',
} as const;

export const OFFLINE_API_MESSAGE =
  'Não foi possível conectar ao servidor da barbearia. Verifique se a API está em execução e tente novamente.';

export interface BackendErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export interface ApiClientErrorParams {
  code: string;
  message: string;
  statusCode: number | null;
  isNetworkError?: boolean;
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly statusCode: number | null;
  public readonly isNetworkError: boolean;

  constructor({
    code,
    message,
    statusCode,
    isNetworkError = false,
  }: ApiClientErrorParams) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.statusCode = statusCode;
    this.isNetworkError = isNetworkError;
  }
}

export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}

const UNEXPECTED_ERROR_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente.';

/** Extrai uma mensagem segura para exibição ao usuário a partir de qualquer erro. */
export function getUserFacingErrorMessage(error: unknown): string {
  return isApiClientError(error) ? error.message : UNEXPECTED_ERROR_MESSAGE;
}

export type QueryParamPrimitive = string | number | boolean | null | undefined;
export type QueryParamsRecord = Record<string, QueryParamPrimitive>;

export type AuthTokenProvider = () => string | null;
export type UnauthorizedHandler = () => void;

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: QueryParamsRecord;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  skipAuth?: boolean;
}

export type BodylessRequestOptions = Omit<ApiRequestOptions, 'method' | 'body'>;

export interface ApiClientConfig {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  tokenProvider?: AuthTokenProvider | null;
  onUnauthorized?: UnauthorizedHandler | null;
}

export interface ApiClient {
  setTokenProvider(provider: AuthTokenProvider | null): void;
  setOnUnauthorized(handler: UnauthorizedHandler | null): void;
  request<TResponse>(path: string, options?: ApiRequestOptions): Promise<TResponse>;
  get<TResponse>(path: string, options?: BodylessRequestOptions): Promise<TResponse>;
  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: BodylessRequestOptions,
  ): Promise<TResponse>;
  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: BodylessRequestOptions,
  ): Promise<TResponse>;
  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: BodylessRequestOptions,
  ): Promise<TResponse>;
  delete<TResponse>(path: string, options?: BodylessRequestOptions): Promise<TResponse>;
}

const PUBLIC_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/api/auth/login',
  '/api/auth/register',
]);

function normalizePath(path: string): string {
  const withLeadingSlash = path.startsWith('/') ? path : `/${path}`;
  const withoutQuery = withLeadingSlash.split('?')[0] ?? withLeadingSlash;
  return withoutQuery.replace(/\/+$/, '') || '/';
}

function isPublicAuthPath(path: string): boolean {
  return PUBLIC_AUTH_PATHS.has(normalizePath(path));
}

function hasAuthorizationHeader(headers: Record<string, string>): boolean {
  return Object.keys(headers).some(
    (headerName) => headerName.toLowerCase() === 'authorization',
  );
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function isBackendErrorPayload(payload: unknown): payload is BackendErrorPayload {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) {
    return false;
  }

  const candidate = (payload as { error: unknown }).error;
  if (typeof candidate !== 'object' || candidate === null) {
    return false;
  }

  return (
    'code' in candidate &&
    typeof candidate.code === 'string' &&
    candidate.code.trim().length > 0 &&
    'message' in candidate &&
    typeof candidate.message === 'string' &&
    candidate.message.trim().length > 0
  );
}

function getFallbackHttpMessage(statusCode: number): string {
  if (statusCode === 401) {
    return 'Sua sessão expirou ou não está autenticada. Faça login novamente.';
  }

  if (statusCode === 403) {
    return 'Você não tem permissão para realizar esta operação.';
  }

  if (statusCode === 404) {
    return 'O recurso solicitado não foi encontrado.';
  }

  if (statusCode >= 500) {
    return 'O servidor encontrou um erro inesperado. Tente novamente em instantes.';
  }

  return 'Não foi possível concluir a solicitação.';
}

function buildRequestUrl(
  baseUrl: string,
  path: string,
  query?: QueryParamsRecord,
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${normalizedBase}${normalizedPath}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && String(value).length > 0) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

async function parseJsonSafely(rawText: string): Promise<unknown> {
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    throw new ApiClientError({
      code: API_ERROR_CODES.INVALID_RESPONSE,
      message: 'O servidor retornou uma resposta em formato inesperado.',
      statusCode: null,
    });
  }
}

async function throwHttpError(response: Response, rawText: string): Promise<never> {
  if (rawText.trim().length > 0) {
    try {
      const parsedPayload = JSON.parse(rawText) as unknown;
      if (isBackendErrorPayload(parsedPayload)) {
        throw new ApiClientError({
          code: parsedPayload.error.code,
          message: parsedPayload.error.message,
          statusCode: response.status,
        });
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw error;
      }
    }
  }

  throw new ApiClientError({
    code: API_ERROR_CODES.HTTP_ERROR,
    message: getFallbackHttpMessage(response.status),
    statusCode: response.status,
  });
}

export function createApiClient(config: ApiClientConfig = {}): ApiClient {
  const baseUrl = config.baseUrl ?? env.VITE_API_BASE_URL;
  const fetchFn: typeof fetch =
    config.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
  let tokenProvider: AuthTokenProvider | null = config.tokenProvider ?? null;
  let onUnauthorized: UnauthorizedHandler | null = config.onUnauthorized ?? null;

  function setTokenProvider(provider: AuthTokenProvider | null): void {
    tokenProvider = provider;
  }

  function setOnUnauthorized(handler: UnauthorizedHandler | null): void {
    onUnauthorized = handler;
  }

  async function request<TResponse>(
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<TResponse> {
    const {
      method = 'GET',
      query,
      body,
      headers = {},
      signal,
      skipAuth = false,
    } = options;
    const url = buildRequestUrl(baseUrl, path, query);
    const hasJsonBody = body !== undefined;
    const isPublicAuth = isPublicAuthPath(path);

    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    };

    const hasExplicitAuthorization = hasAuthorizationHeader(requestHeaders);
    let wasAuthenticated = hasExplicitAuthorization;

    if (!skipAuth && !isPublicAuth && !hasExplicitAuthorization) {
      const token = tokenProvider?.()?.trim() ?? '';
      if (token.length > 0) {
        requestHeaders.Authorization = `Bearer ${token}`;
        wasAuthenticated = true;
      }
    }

    let response: Response;
    try {
      response = await fetchFn(url, {
        method,
        headers: requestHeaders,
        body: hasJsonBody ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }

      throw new ApiClientError({
        code: API_ERROR_CODES.NETWORK_ERROR,
        message: OFFLINE_API_MESSAGE,
        statusCode: null,
        isNetworkError: true,
      });
    }

    const rawText = await response.text();

    if (!response.ok) {
      if (response.status === 401 && wasAuthenticated && !isPublicAuth) {
        onUnauthorized?.();
      }

      return throwHttpError(response, rawText);
    }

    if (response.status === 204 || rawText.trim().length === 0) {
      return undefined as TResponse;
    }

    return (await parseJsonSafely(rawText)) as TResponse;
  }

  return {
    setTokenProvider,
    setOnUnauthorized,
    request,
    get: <TResponse>(path: string, options?: BodylessRequestOptions) =>
      request<TResponse>(path, { ...options, method: 'GET' }),
    post: <TResponse, TBody = unknown>(
      path: string,
      body?: TBody,
      options?: BodylessRequestOptions,
    ) => request<TResponse>(path, { ...options, method: 'POST', body }),
    put: <TResponse, TBody = unknown>(
      path: string,
      body?: TBody,
      options?: BodylessRequestOptions,
    ) => request<TResponse>(path, { ...options, method: 'PUT', body }),
    patch: <TResponse, TBody = unknown>(
      path: string,
      body?: TBody,
      options?: BodylessRequestOptions,
    ) => request<TResponse>(path, { ...options, method: 'PATCH', body }),
    delete: <TResponse>(path: string, options?: BodylessRequestOptions) =>
      request<TResponse>(path, { ...options, method: 'DELETE' }),
  };
}

export const apiClient: ApiClient = createApiClient();
