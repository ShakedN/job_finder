export const Role = {
  User: 'user',
  Admin: 'admin',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Public view of a user. Never contains credentials. */
export interface UserResponse {
  id: string;
  email: string;
  role: Role;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export type LoginRequest = RegisterRequest;

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  /** Lifetime of the access token, as configured (e.g. `1h`). */
  expiresIn: string;
  user: UserResponse;
}
