import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  JOBS_PAGE_SIZE_DEFAULT,
  JOBS_PAGE_SIZE_MAX,
  JobSort,
  JobStatus,
  type JobsQuery,
} from '@jobradar/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Query strings only carry strings: accept exactly "true"/"false", leave the rest to fail. */
const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ListJobsQuery implements JobsQuery {
  @ApiPropertyOptional({ description: 'Keyword search in title, company and description' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ description: 'Company name contains (case-insensitive)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  company?: string;

  @ApiPropertyOptional({ description: 'Location contains (case-insensitive)', example: 'Tel Aviv' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  location?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'remote must be true or false' })
  remote?: boolean;

  @ApiPropertyOptional({ example: 'seed' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceId?: string;

  @ApiPropertyOptional({ enum: Object.values(JobStatus), default: JobStatus.Open })
  @IsIn(Object.values(JobStatus))
  status: JobStatus = JobStatus.Open;

  @ApiPropertyOptional({
    description: 'Only jobs first seen after this ISO date',
    example: '2026-12-01',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'seenAfter must be an ISO 8601 date' })
  seenAfter?: string;

  @ApiPropertyOptional({
    enum: Object.values(JobSort),
    description: 'Defaults to relevance when q is given, otherwise newest',
  })
  @IsOptional()
  @IsIn(Object.values(JobSort))
  sort?: JobSort;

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
