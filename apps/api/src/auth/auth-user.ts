import type { Role } from '@jobradar/shared';
import type { Request } from 'express';

/** Claims carried in the access token. */
export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
}

/** The authenticated caller, attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}
