import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { JobDetail, JobListItem, Paginated } from '@jobradar/shared';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { JobDetailDto, PaginatedJobsDto } from './dto/job-response.dto';
import { ListJobsQuery } from './dto/list-jobs.query';
import { toJobDetail } from './job.mapper';
import { JobsService } from './jobs.service';

@ApiTags('jobs')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @ApiOkResponse({ type: PaginatedJobsDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query() query: ListJobsQuery): Promise<Paginated<JobListItem>> {
    return this.jobsService.list(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: JobDetailDto })
  @ApiBadRequestResponse({ description: 'Malformed id' })
  @ApiNotFoundResponse({ description: 'No job with this id' })
  async findOne(@Param('id', ParseObjectIdPipe) id: string): Promise<JobDetail> {
    const job = await this.jobsService.findById(id);
    if (!job) throw new NotFoundException('Job not found');
    return toJobDetail(job);
  }
}
