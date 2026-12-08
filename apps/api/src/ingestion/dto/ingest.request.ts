import { ApiPropertyOptional } from '@nestjs/swagger';
import type { IngestRequest } from '@jobradar/shared';
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class IngestRequestDto implements IngestRequest {
  @ApiPropertyOptional({
    type: [String],
    example: ['ai:hibob'],
    description: 'Sources to run; defaults to every enabled source',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  sourceIds?: string[];
}
