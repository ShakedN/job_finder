import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse } from '@jobradar/shared';
import type { Request, Response } from 'express';

/**
 * Turns every thrown error into the same JSON shape. Unknown errors become a generic 500
 * and are logged server-side; their message and stack never reach the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const body = this.toErrorBody(exception, request.originalUrl ?? request.url);
    if (body.statusCode >= 500) {
      this.logger.error(
        `${request.method} ${body.path} → ${body.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    response.status(body.statusCode).json(body);
  }

  private toErrorBody(exception: unknown, path: string): ApiErrorResponse {
    const timestamp = new Date().toISOString();

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const res = exception.getResponse();
      const message =
        typeof res === 'string'
          ? res
          : ((res as { message?: string | string[] }).message ?? exception.message);
      const error =
        typeof res === 'object' && 'error' in res && typeof res.error === 'string'
          ? res.error
          : (HttpStatus[statusCode] ?? 'Error');
      return { statusCode, error: humanize(error), message, path, timestamp };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path,
      timestamp,
    };
  }
}

/** `NOT_FOUND` → `Not Found`; already-human strings pass through unchanged. */
function humanize(error: string): string {
  if (!/^[A-Z_]+$/.test(error)) return error;
  return error
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
