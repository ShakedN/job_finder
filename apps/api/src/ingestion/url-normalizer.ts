/**
 * Canonical form of a job URL, used as the dedupe key (`jobs.normalizedUrl`).
 *
 * - lowercases scheme and host, drops default ports
 * - removes the #hash and the trailing slash (the root path keeps its "/")
 * - removes tracking parameters (utm_*, click ids, ATS referral params)
 * - sorts the remaining query parameters
 *
 * Parameters that identify the job (e.g. Greenhouse's `gh_jid`) are kept: only known
 * tracking parameters are removed. `www.` and http/https are left alone on purpose,
 * since they can legitimately point to different pages.
 */

const TRACKING_PARAMS = new Set([
  'gclid',
  'dclid',
  'fbclid',
  'msclkid',
  'igshid',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'gh_src',
  'lever-source',
  'lever-origin',
  'ref',
  'referrer',
]);

export class InvalidJobUrlError extends Error {
  constructor(url: string, reason: string) {
    super(`Invalid job URL "${url}": ${reason}`);
    this.name = 'InvalidJobUrlError';
  }
}

function isTrackingParam(name: string): boolean {
  const key = name.toLowerCase();
  return key.startsWith('utm_') || TRACKING_PARAMS.has(key);
}

export function normalizeJobUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new InvalidJobUrlError(input, 'not an absolute URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidJobUrlError(input, `unsupported protocol ${url.protocol}`);
  }

  // URL already lowercases scheme + host and drops default ports (:80 / :443).
  url.hash = '';
  url.username = '';
  url.password = '';

  const kept = [...url.searchParams.entries()]
    .filter(([name]) => !isTrackingParam(name))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  url.search = new URLSearchParams(kept).toString();

  if (url.pathname.length > 1) {
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  }

  return url.toString();
}
