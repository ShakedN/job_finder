import type { JobDetail, JobListItem } from '@jobradar/shared';
import type { Job } from './job.schema';

type JobWithId = Job & { _id: { toString(): string } };

const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

export function toJobListItem(job: JobWithId): JobListItem {
  return {
    id: job._id.toString(),
    title: job.title,
    company: job.company,
    location: job.location ?? null,
    isRemote: job.isRemote,
    department: job.department ?? null,
    url: job.url,
    sourceId: job.sourceId,
    postedAt: iso(job.postedAt),
    firstSeenAt: job.firstSeenAt.toISOString(),
    lastSeenAt: job.lastSeenAt.toISOString(),
    closedAt: iso(job.closedAt),
  };
}

export function toJobDetail(job: JobWithId): JobDetail {
  return { ...toJobListItem(job), description: job.description ?? null };
}
