export const JobStatus = {
  Open: 'open',
  Closed: 'closed',
  All: 'all',
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const JobSort = {
  Newest: 'newest',
  Oldest: 'oldest',
  /** Only valid together with a `q` search. */
  Relevance: 'relevance',
} as const;
export type JobSort = (typeof JobSort)[keyof typeof JobSort];

export const JOBS_PAGE_SIZE_DEFAULT = 20;
export const JOBS_PAGE_SIZE_MAX = 100;

/** A job as shown in lists (no description, to keep pages small). */
export interface JobListItem {
  id: string;
  title: string;
  company: string;
  location: string | null;
  isRemote: boolean;
  department: string | null;
  url: string;
  sourceId: string;
  /** ISO 8601 timestamps. */
  postedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  closedAt: string | null;
}

/** A single job with its full description. */
export interface JobDetail extends JobListItem {
  description: string | null;
}

/** Query parameters of `GET /api/jobs`. */
export interface JobsQuery {
  q?: string;
  company?: string;
  location?: string;
  remote?: boolean;
  sourceId?: string;
  status?: JobStatus;
  /** ISO 8601 date: only jobs first seen after it. */
  seenAfter?: string;
  sort?: JobSort;
  page?: number;
  limit?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
