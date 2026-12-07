/**
 * A job as returned by a source (ATS API, AI extraction, seed data) before normalization.
 * Every source maps its own format to this shape; ingestion takes it from there.
 */
export interface RawJob {
  url: string;
  title: string;
  company: string;
  location?: string | null;
  isRemote?: boolean;
  /** Plain text. */
  description?: string | null;
  department?: string | null;
  postedAt?: Date | null;
  /** The source's own id for the job, if it has one. */
  externalId?: string | null;
}
