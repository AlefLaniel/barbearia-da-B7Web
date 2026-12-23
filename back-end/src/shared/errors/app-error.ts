export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_SERVER_ERROR: 500,
} as const;

export type HttpStatusCode = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

export interface AppErrorOptions {
  code: string;
  message: string;
  statusCode?: number;
}

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor({ code, message, statusCode = HTTP_STATUS.BAD_REQUEST }: AppErrorOptions) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  public static badRequest(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.BAD_REQUEST });
  }

  public static unauthorized(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.UNAUTHORIZED });
  }

  public static forbidden(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.FORBIDDEN });
  }

  public static notFound(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.NOT_FOUND });
  }

  public static conflict(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.CONFLICT });
  }

  public static unprocessableEntity(code: string, message: string): AppError {
    return new AppError({ code, message, statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY });
  }
}
