import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@jobradar/shared';
import type { AuthenticatedRequest, JwtPayload } from '../../auth/auth-user';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/** Global guard: every route requires a valid Bearer token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) throw new UnauthorizedException('Missing bearer token');

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (!isValidPayload(payload)) throw new UnauthorizedException('Invalid or expired token');

    request.user = { id: payload.sub, email: payload.email, role: payload.role };
    return true;
  }
}

function extractBearerToken(header: string | undefined): string | undefined {
  const [scheme, token] = header?.split(' ') ?? [];
  return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
}

function isValidPayload(payload: Partial<JwtPayload>): payload is JwtPayload {
  return (
    typeof payload.sub === 'string' &&
    typeof payload.email === 'string' &&
    Object.values<string>(Role).includes(payload.role as string)
  );
}
