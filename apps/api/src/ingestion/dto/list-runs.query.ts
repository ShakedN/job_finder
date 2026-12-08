import { ApiPropertyOptional } from '@nestjs/swagger';
import { IngestionRunStatus, JOBS_PAGE_SIZE_DEFAULT, JOBS_PAGE_SIZE_MAX } from '@jobradar/shared';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListRunsQuery {
  @ApiPropertyOptional({ example: 'ai:hibob' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceId?: string;

  @ApiPropertyOptional({ enum: Object.values(IngestionRunStatus) })
  @IsOptional()
  @IsIn(Object.values(IngestionRunStatus))
  status?: IngestionRunStatus;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: JOBS_PAGE_SIZE_MAX, default: JOBS_PAGE_SIZE_DEFAULT })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(JOBS_PAGE_SIZE_MAX)
  limit: number = JOBS_PAGE_SIZE_DEFAULT;
}
