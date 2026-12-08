import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiAcceptedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type IngestionRun,
  IngestionTrigger,
  type IngestResponse,
  type Paginated,
  Role,
} from '@jobradar/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { IngestRequestDto } from './dto/ingest.request';
import {
  IngestionRunDto,
  IngestResponseDto,
  PaginatedIngestionRunsDto,
} from './dto/ingestion-response.dto';
import { ListRunsQuery } from './dto/list-runs.query';
import { IngestionService } from './ingestion.service';

@ApiTags('ingestion (admin)')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Admins only' })
@Roles(Role.Admin)
@Controller('ingest')
export class IngestionController {
  constructor(private readonly ingestion: IngestionService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Start an ingestion batch in the background' })
  @ApiAcceptedResponse({ type: IngestResponseDto })
  @ApiBadRequestResponse({ description: 'Unknown source id or invalid body' })
  @ApiConflictResponse({ description: 'A batch is already running' })
  start(@Body() body: IngestRequestDto): Promise<IngestResponse> {
    return this.ingestion.start(body.sourceIds, IngestionTrigger.Manual);
  }

  @Get('runs')
  @ApiOperation({ summary: 'Run log, newest first' })
  @ApiOkResponse({ type: PaginatedIngestionRunsDto })
  listRuns(@Query() query: ListRunsQuery): Promise<Paginated<IngestionRun>> {
    return this.ingestion.listRuns(query);
  }

  @Get('runs/:id')
  @ApiOkResponse({ type: IngestionRunDto })
  @ApiNotFoundResponse({ description: 'No run with this id' })
  async findRun(@Param('id', ParseObjectIdPipe) id: string): Promise<IngestionRun> {
    const run = await this.ingestion.findRun(id);
    if (!run) throw new NotFoundException('Run not found');
    return run;
  }
}
