import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { DependencyState, type HealthResponse, HealthStatus } from '@jobradar/shared';
import { Connection, ConnectionStates } from 'mongoose';

@Injectable()
export class HealthService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  check(): HealthResponse {
    const dbUp = this.connection.readyState === ConnectionStates.connected;
    return {
      status: dbUp ? HealthStatus.Ok : HealthStatus.Degraded,
      db: dbUp ? DependencyState.Up : DependencyState.Down,
      uptime: Math.round(process.uptime() * 10) / 10,
    };
  }
}
