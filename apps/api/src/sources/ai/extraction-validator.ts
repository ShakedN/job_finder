import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { RawJob } from '../raw-job';
import { ExtractedJobDto } from './extraction.dto';
import type { PageLink } from './html-reducer';

export interface ValidatedExtraction {
  jobs: RawJob[];
  /** Items that failed validation (wrong types, empty title, …). */
  invalid: number;
  /** Items pointing at a link that does not exist on the page. */
  dropped: number;
}

const clean = (s: string | null | undefined): string | null => {
  const v = s?.replace(/\s+/g, ' ').trim();
  return v ? v : null;
};

/**
 * Turns the AI's output into RawJobs. The job URL always comes from the page's own link list,
 * never from the AI, so a hallucinated link cannot reach the job pool.
 */
export function validateExtraction(
  output: unknown,
  links: PageLink[],
  company: string,
): ValidatedExtraction {
  const items =
    output && typeof output === 'object' && Array.isArray((output as { jobs?: unknown }).jobs)
      ? (output as { jobs: unknown[] }).jobs
      : null;
  if (!items) throw new Error('AI output is not an object with a jobs array');

  const linkById = new Map(links.map((l) => [l.id, l]));
  const result: ValidatedExtraction = { jobs: [], invalid: 0, dropped: 0 };

  for (const item of items) {
    if (!item || typeof item !== 'object') {
      result.invalid++;
      continue;
    }
    const dto = plainToInstance(ExtractedJobDto, item);
    if (validateSync(dto).length > 0) {
      result.invalid++;
      continue;
    }
    const link = linkById.get(dto.linkId);
    if (!link) {
      result.dropped++;
      continue;
    }
    const title = clean(dto.title);
    if (!title) {
      result.invalid++;
      continue;
    }
    result.jobs.push({
      url: link.url,
      title,
      company,
      location: clean(dto.location),
      department: clean(dto.department),
      isRemote: dto.isRemote ?? false,
      description: dto.description?.trim() || null,
    });
  }
  return result;
}
