import { ApiProperty } from '@nestjs/swagger';
import {
  type IngestionCounts,
  type IngestionRun,
  IngestionRunStatus,
  IngestionTrigger,
  type IngestResponse,
  type LlmUsage,
  type Paginated,
  SourceKind,
  type SourceSummary,
} from '@jobradar/shared';

export class IngestionCountsDto implements IngestionCounts {
  @ApiProperty() fetched: number;
  @ApiProperty() new: number;
  @ApiProperty() updated: number;
  @ApiProperty() unchanged: number;
  @ApiProperty() closed: number;
  @ApiProperty({ description: 'Rejected by validation' }) invalid: number;
  @ApiProperty({ description: 'AI pointed at a link that is not on the page' }) dropped: number;
}

export class LlmUsageDto implements LlmUsage {
  @ApiProperty({ example: 'claude-opus-5-5' }) model: string;
  @ApiProperty() inputTokens: number;
  @ApiProperty() outputTokens: number;
  @ApiProperty() cacheReadTokens: number;
}

export class IngestionRunDto implements IngestionRun {
  @ApiProperty() id: string;
  @ApiProperty() batchId: string;
  @ApiProperty({ example: 'ai:hibob' }) sourceId: string;
  @ApiProperty({ enum: Object.values(IngestionTrigger) }) trigger: IngestionTrigger;
  @ApiProperty({ enum: Object.values(IngestionRunStatus) }) status: IngestionRunStatus;
  @ApiProperty({ format: 'date-time' }) startedAt: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) finishedAt: string | null;
  @ApiProperty({ type: IngestionCountsDto }) counts: IngestionCountsDto;
  @ApiProperty({ description: 'Page unchanged; previous AI extraction reused' })
  aiCacheHit: boolean;
  @ApiProperty({ type: LlmUsageDto, nullable: true }) llm: LlmUsageDto | null;
  @ApiProperty({ type: [String] }) warnings: string[];
  @ApiProperty({ type: String, nullable: true }) error: string | null;
}

export class PaginatedIngestionRunsDto implements Paginated<IngestionRun> {
  @ApiProperty({ type: [IngestionRunDto] }) items: IngestionRunDto[];
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() total: number;
  @ApiProperty() totalPages: number;
}

export class IngestResponseDto implements IngestResponse {
  @ApiProperty() batchId: string;
  @ApiProperty({ type: [String] }) sourceIds: string[];
}

export class SourceSummaryDto implements SourceSummary {
  @ApiProperty({ example: 'ai:hibob' }) id: string;
  @ApiProperty({ enum: Object.values(SourceKind) }) kind: SourceKind;
  @ApiProperty({ example: 'HiBob careers page' }) name: string;
  @ApiProperty({ type: String, nullable: true }) company: string | null;
  @ApiProperty({ type: String, nullable: true }) url: string | null;
  @ApiProperty() enabled: boolean;
  @ApiProperty({ type: IngestionRunDto, nullable: true }) lastRun: SourceSummary['lastRun'];
}
