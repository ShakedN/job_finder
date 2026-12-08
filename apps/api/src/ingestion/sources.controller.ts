import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Role, SourceKind, type SourceSummary } from '@jobradar/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { SourceRegistry } from '../sources/source-registry';
import { SourcesService } from '../sources/sources.service';
import { SourceSummaryDto } from './dto/ingestion-response.dto';
import { IngestionService } from './ingestion.service';

@ApiTags('ingestion (admin)')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Admins only' })
@Roles(Role.Admin)
@Controller('sources')
export class SourcesController {
  constructor(
    private readonly sources: SourcesService,
    private readonly registry: SourceRegistry,
    private readonly ingestion: IngestionService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [SourceSummaryDto] })
  async list(): Promise<SourceSummary[]> {
    const pages = await this.sources.findAll();
    const builtins = this.registry.listBuiltins();
    const lastRuns = await this.ingestion.lastRuns([
      ...builtins.map((b) => b.id),
      ...pages.map((p) => p._id),
    ]);
    const lastRun = (id: string): SourceSummary['lastRun'] => {
      const run = lastRuns.get(id);
      if (!run) return null;
      const { id: runId, status, startedAt, finishedAt, counts } = run;
      return { id: runId, status, startedAt, finishedAt, counts };
    };
    return [
      ...builtins.map((b) => ({
        id: b.id,
        kind: SourceKind.Builtin,
        name: b.name,
        company: null,
        url: null,
        enabled: true,
        lastRun: lastRun(b.id),
      })),
      ...pages.map((p) => ({
        id: p._id,
        kind: p.kind,
        name: `${p.company} careers page`,
        company: p.company,
        url: p.url,
        enabled: p.enabled,
        lastRun: lastRun(p._id),
      })),
    ];
  }
}
