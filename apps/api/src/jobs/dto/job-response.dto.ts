import { ApiProperty } from '@nestjs/swagger';
import type { JobDetail, JobListItem, Paginated } from '@jobradar/shared';

export class JobListItemDto implements JobListItem {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Junior Backend Developer' }) title: string;
  @ApiProperty({ example: 'Acme Robotics' }) company: string;
  @ApiProperty({ type: String, nullable: true, example: 'Tel Aviv' }) location: string | null;
  @ApiProperty() isRemote: boolean;
  @ApiProperty({ type: String, nullable: true }) department: string | null;
  @ApiProperty({ description: 'Original link to the posting' }) url: string;
  @ApiProperty({ example: 'seed' }) sourceId: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) postedAt: string | null;
  @ApiProperty({ format: 'date-time' }) firstSeenAt: string;
  @ApiProperty({ format: 'date-time' }) lastSeenAt: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) closedAt: string | null;
}

export class JobDetailDto extends JobListItemDto implements JobDetail {
  @ApiProperty({ type: String, nullable: true }) description: string | null;
}

export class PaginatedJobsDto implements Paginated<JobListItem> {
  @ApiProperty({ type: [JobListItemDto] }) items: JobListItemDto[];
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) limit: number;
  @ApiProperty({ example: 25 }) total: number;
  @ApiProperty({ example: 2 }) totalPages: number;
}
