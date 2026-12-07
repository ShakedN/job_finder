import type { ExecutionContext } from '@nestjs/common';

/** Minimal ExecutionContext for guard unit tests. */
export function httpContext(request: object): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}
