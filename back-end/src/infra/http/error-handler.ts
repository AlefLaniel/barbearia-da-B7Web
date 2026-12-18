import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { ZodError, z } from 'zod';
import { AppError, HTTP_STATUS } from '../../shared/errors/app-error.js';

export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z
        .string()
        .describe('Código padronizado do erro para tratamento programático'),
      message: z
        .string()
        .describe('Mensagem descritiva e amigável em português'),
    }),
  })
  .describe('Estrutura padronizada de erro da API');

export interface ErrorResponsePayload {
  error: {
    code: string;
    message: string;
  };
}

function buildErrorPayload(code: string, message: string): ErrorResponsePayload {
  return {
    error: {
      code,
      message,
    },
  };
}

function formatZodIssues(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const field = issue.path.join('.');
      return field ? `${field}: ${issue.message}` : issue.message;
    })
    .join('; ');
}

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (error instanceof AppError) {
    return reply
      .status(error.statusCode)
      .send(buildErrorPayload(error.code, error.message));
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    const details = error.validation
      .map((issue) => {
        const pathLabel = issue.instancePath.replace(/^\//, '').replace(/\//g, '.');
        return pathLabel ? `${pathLabel}: ${issue.message}` : issue.message;
      })
      .join('; ');

    return reply
      .status(HTTP_STATUS.BAD_REQUEST)
      .send(
        buildErrorPayload(
          'VALIDATION_ERROR',
          details || 'Dados de entrada inválidos.',
        ),
      );
  }

  if (error instanceof ZodError) {
    return reply
      .status(HTTP_STATUS.BAD_REQUEST)
      .send(buildErrorPayload('VALIDATION_ERROR', formatZodIssues(error)));
  }

  if (isResponseSerializationError(error)) {
    request.log.error({ err: error }, 'Response serialization failure');
    return reply
      .status(HTTP_STATUS.INTERNAL_SERVER_ERROR)
      .send(
        buildErrorPayload(
          'INTERNAL_SERVER_ERROR',
          'Ocorreu um erro interno inesperado.',
        ),
      );
  }

  const fastifyStatusCode =
    'statusCode' in error && typeof error.statusCode === 'number'
      ? error.statusCode
      : undefined;

  if (fastifyStatusCode === 415) {
    return reply
      .status(fastifyStatusCode)
      .send(
        buildErrorPayload(
          'UNSUPPORTED_MEDIA_TYPE',
          'O cabeçalho Content-Type deve ser application/json.',
        ),
      );
  }

  if (
    fastifyStatusCode !== undefined &&
    fastifyStatusCode >= HTTP_STATUS.BAD_REQUEST &&
    fastifyStatusCode < HTTP_STATUS.INTERNAL_SERVER_ERROR
  ) {
    return reply
      .status(fastifyStatusCode)
      .send(
        buildErrorPayload(
          'BAD_REQUEST',
          'A requisição enviada é inválida ou malformada.',
        ),
      );
  }

  request.log.error({ err: error }, 'Unhandled server error');

  return reply
    .status(HTTP_STATUS.INTERNAL_SERVER_ERROR)
    .send(
      buildErrorPayload(
        'INTERNAL_SERVER_ERROR',
        'Ocorreu um erro interno inesperado.',
      ),
    );
}

export function notFoundHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  return reply
    .status(HTTP_STATUS.NOT_FOUND)
    .send(
      buildErrorPayload(
        'ROUTE_NOT_FOUND',
        `Rota ${request.method} ${request.url} não encontrada.`,
      ),
    );
}
