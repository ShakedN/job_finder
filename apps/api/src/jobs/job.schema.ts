import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'jobs', timestamps: true })
export class Job {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  company: string;

  @Prop({ type: String, default: null })
  location: string | null;

  @Prop({ default: false })
  isRemote: boolean;

  @Prop({ type: String, default: null })
  description: string | null;

  @Prop({ type: String, default: null })
  department: string | null;

  @Prop({ type: Date, default: null })
  postedAt: Date | null;

  @Prop({ type: String, default: null })
  externalId: string | null;

  /** The link as the source gave it; this is what the UI opens. */
  @Prop({ required: true })
  url: string;

  /** Dedupe key: see ingestion/url-normalizer.ts. */
  @Prop({ required: true, unique: true })
  normalizedUrl: string;

  /** Which source last reported this job (e.g. `seed`, `greenhouse:acme`). */
  @Prop({ required: true })
  sourceId: string;

  /** sha256 of the user-visible fields; a change means the job was updated. */
  @Prop({ required: true })
  contentHash: string;

  @Prop({ required: true })
  firstSeenAt: Date;

  @Prop({ required: true })
  lastSeenAt: Date;

  /** Set when the job disappears from its source; null while open. */
  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type JobDocument = HydratedDocument<Job>;
export const JobSchema = SchemaFactory.createForClass(Job);

// Default feed: open jobs, newest first.
JobSchema.index({ closedAt: 1, firstSeenAt: -1 });
// Closing jobs that disappeared from a source.
JobSchema.index({ sourceId: 1, closedAt: 1 });
// Keyword search.
JobSchema.index(
  { title: 'text', company: 'text', description: 'text' },
  { name: 'job_text', weights: { title: 10, company: 5, description: 1 } },
);
