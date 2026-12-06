import { ApiProperty } from '@nestjs/swagger';
import { DependencyState, type HealthResponse, HealthStatus } from '@jobradar/shared';

export class HealthResponseDto implements HealthResponse {
  @ApiProperty({ enum: Object.values(HealthStatus), example: HealthStatus.Ok })
  status: HealthStatus;

  @ApiProperty({ enum: Object.values(DependencyState), example: DependencyState.Up })
  db: DependencyState;

  @ApiProperty({ description: 'Process uptime in seconds', example: 42.1 })
  uptime: number;
}
