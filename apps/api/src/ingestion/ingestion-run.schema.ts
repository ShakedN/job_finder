import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type IngestionCounts,
  IngestionRunStatus,
  IngestionTrigger,
  type LlmUsage,
} from '@jobradar/shared';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export const emptyCounts = (): IngestionCounts => ({
  fetched: 0,
  new: 0,
  updated: 0,
  unchanged: 0,
  closed: 0,
  invalid: 0,
  dropped: 0,
});

/** One source's part of an ingestion batch: the run log. */
@Schema({ collection: 'ingestionRuns', timestamps: false })
export class IngestionRun {
  @Prop({ required: true })
  batchId: string;

  @Prop({ required: true })
  sourceId: string;

  @Prop({ type: String, required: true, enum: Object.values(IngestionTrigger) })
  trigger: IngestionTrigger;

  @Prop({ type: String, required: true, enum: Object.values(IngestionRunStatus) })
  status: IngestionRunStatus;

  @Prop({ required: true })
  startedAt: Date;

  @Prop({ type: Date, default: null })
  finishedAt: Date | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: emptyCounts })
  counts: IngestionCounts;

  @Prop({ default: false })
  aiCacheHit: boolean;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  llm: LlmUsage | null;

  @Prop({ type: [String], default: [] })
  warnings: string[];

  @Prop({ type: String, default: null })
  error: string | null;
}

export type IngestionRunDocument = HydratedDocument<IngestionRun>;
export const IngestionRunSchema = SchemaFactory.createForClass(IngestionRun);
IngestionRunSchema.index({ startedAt: -1 });
IngestionRunSchema.index({ sourceId: 1, startedAt: -1 });
IngestionRunSchema.index({ status: 1 });
