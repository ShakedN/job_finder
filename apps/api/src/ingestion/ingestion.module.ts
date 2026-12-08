import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JobsModule } from '../jobs/jobs.module';
import { SourcesModule } from '../sources/sources.module';
import { IngestionRun, IngestionRunSchema } from './ingestion-run.schema';
import { IngestionController } from './ingestion.controller';
import { IngestionService } from './ingestion.service';
import { SourcesController } from './sources.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: IngestionRun.name, schema: IngestionRunSchema }]),
    JobsModule,
    SourcesModule,
  ],
  controllers: [IngestionController, SourcesController],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
