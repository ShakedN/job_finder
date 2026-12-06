export const HealthStatus = {
  Ok: 'ok',
  Degraded: 'degraded',
} as const;
export type HealthStatus = (typeof HealthStatus)[keyof typeof HealthStatus];

export const DependencyState = {
  Up: 'up',
  Down: 'down',
} as const;
export type DependencyState = (typeof DependencyState)[keyof typeof DependencyState];

/** Response body of `GET /api/health`. */
export interface HealthResponse {
  status: HealthStatus;
  db: DependencyState;
  /** Process uptime in seconds. */
  uptime: number;
}
