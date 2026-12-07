import { createHash } from 'node:crypto';
import { normalizeJobUrl } from '../ingestion/url-normalizer';
import type { RawJob } from '../sources/raw-job';

/** A RawJob after cleaning, ready to be upserted. */
export interface NormalizedJob {
  url: string;
  normalizedUrl: string;
  title: string;
  company: string;
  location: string | null;
  isRemote: boolean;
  description: string | null;
  department: string | null;
  postedAt: Date | null;
  externalId: string | null;
  contentHash: string;
}

/** Single-line fields: collapse all whitespace. Empty → null. */
export function cleanLine(value: string | null | undefined): string | null {
  const cleaned = value?.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned : null;
}

/** Multi-line text: keep paragraphs, collapse spaces inside lines and runs of blank lines. */
export function cleanText(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || null;
}

/** Hash of the fields a user sees. Changes ⇒ the job counts as "updated". */
export function contentHash(
  job: Pick<
    NormalizedJob,
    'title' | 'company' | 'location' | 'isRemote' | 'department' | 'description'
  >,
): string {
  const canonical = JSON.stringify([
    job.title,
    job.company,
    job.location,
    job.isRemote,
    job.department,
    job.description,
  ]);
  return createHash('sha256').update(canonical).digest('hex');
}

export class InvalidRawJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRawJobError';
  }
}

/** Cleans a RawJob and computes its dedupe key and content hash. Throws on unusable input. */
export function normalizeRawJob(raw: RawJob): NormalizedJob {
  const title = cleanLine(raw.title);
  const company = cleanLine(raw.company);
  if (!title) throw new InvalidRawJobError(`Job at ${raw.url} has no title`);
  if (!company) throw new InvalidRawJobError(`Job at ${raw.url} has no company`);

  const fields = {
    title,
    company,
    location: cleanLine(raw.location),
    isRemote: raw.isRemote ?? false,
    department: cleanLine(raw.department),
    description: cleanText(raw.description),
  };
  return {
    ...fields,
    url: raw.url.trim(),
    normalizedUrl: normalizeJobUrl(raw.url),
    postedAt: raw.postedAt ?? null,
    externalId: cleanLine(raw.externalId),
    contentHash: contentHash(fields),
  };
}
