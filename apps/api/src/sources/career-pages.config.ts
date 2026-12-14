/**
 * Career pages read by the AI provider. Adding a company = adding one entry.
 *
 * Only pages that list their jobs as real HTML links (no JavaScript rendering) and allow
 * crawling in robots.txt. Checked 2026-12-08.
 */
export interface CareerPageConfig {
  /** Stored on every job from this page; keep it stable. */
  id: `ai:${string}`;
  company: string;
  url: string;
}

export const CAREER_PAGES: CareerPageConfig[] = [
  { id: 'ai:mobileye', company: 'Mobileye', url: 'https://careers.mobileye.com/jobs' },
  { id: 'ai:nice', company: 'NICE', url: 'https://www.nice.com/careers/apply' },
  { id: 'ai:monday', company: 'monday.com', url: 'https://monday.com/careers' },
  { id: 'ai:hibob', company: 'HiBob', url: 'https://www.hibob.com/careers/' },
  { id: 'ai:jfrog', company: 'JFrog', url: 'https://join.jfrog.com/positions/' },
];

/** Injection token so tests can swap the list (and never touch real sites). */
export const CAREER_PAGE_CONFIGS = Symbol('CAREER_PAGE_CONFIGS');
