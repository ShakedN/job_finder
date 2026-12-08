import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SourceKind } from '@jobradar/shared';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import type { RawJob } from './raw-job';

/** The last AI extraction of a page, reused while the page content is unchanged. */
export interface ExtractionCache {
  /** sha256 of page content + model + prompt version. */
  key: string;
  jobs: RawJob[];
  invalid: number;
  dropped: number;
  extractedAt: Date;
}

/** A configured career page (and, from M4, sources discovered by AI and approved by an admin). */
@Schema({ collection: 'sources', timestamps: true })
export class Source {
  /** e.g. `ai:hibob`. */
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: String, required: true, enum: Object.values(SourceKind) })
  kind: SourceKind;

  @Prop({ required: true })
  company: string;

  @Prop({ required: true })
  url: string;

  /** Admins can switch a source off; config sync never overwrites this. */
  @Prop({ default: true })
  enabled: boolean;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  extractionCache: ExtractionCache | null;
}

export type SourceDocument = HydratedDocument<Source>;
export const SourceSchema = SchemaFactory.createForClass(Source);
