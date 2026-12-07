import { InvalidJobUrlError, normalizeJobUrl } from './url-normalizer';

describe('normalizeJobUrl', () => {
  it.each([
    // host + scheme case
    ['HTTPS://Careers.Example.COM/jobs/123', 'https://careers.example.com/jobs/123'],
    // path case is significant and kept
    ['https://example.com/Jobs/ABC', 'https://example.com/Jobs/ABC'],
    // default ports dropped, others kept
    ['https://example.com:443/jobs/1', 'https://example.com/jobs/1'],
    ['http://example.com:80/jobs/1', 'http://example.com/jobs/1'],
    ['https://example.com:8443/jobs/1', 'https://example.com:8443/jobs/1'],
    // hash removed
    ['https://example.com/jobs/1#apply', 'https://example.com/jobs/1'],
    // trailing slashes removed, root keeps "/"
    ['https://example.com/jobs/1/', 'https://example.com/jobs/1'],
    ['https://example.com/jobs/1///', 'https://example.com/jobs/1'],
    ['https://example.com/', 'https://example.com/'],
    ['https://example.com', 'https://example.com/'],
    // surrounding whitespace
    ['  https://example.com/jobs/1  ', 'https://example.com/jobs/1'],
    // credentials stripped
    ['https://user:pw@example.com/jobs/1', 'https://example.com/jobs/1'],
    // www and http are NOT rewritten
    ['https://www.example.com/jobs/1', 'https://www.example.com/jobs/1'],
    ['http://example.com/jobs/1', 'http://example.com/jobs/1'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeJobUrl(input)).toBe(expected);
  });

  describe('query parameters', () => {
    it('removes every utm_* parameter, case-insensitively', () => {
      expect(
        normalizeJobUrl(
          'https://example.com/jobs/1?utm_source=linkedin&UTM_Medium=social&utm_campaign=x&utm_term=y&utm_content=z',
        ),
      ).toBe('https://example.com/jobs/1');
    });

    it.each([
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
    ])('removes tracking parameter %s', (param) => {
      expect(normalizeJobUrl(`https://example.com/jobs/1?${param}=abc`)).toBe(
        'https://example.com/jobs/1',
      );
    });

    it('keeps parameters that identify the job, e.g. Greenhouse gh_jid', () => {
      expect(
        normalizeJobUrl('https://acme.com/careers?gh_jid=4012345&gh_src=abc&utm_source=x'),
      ).toBe('https://acme.com/careers?gh_jid=4012345');
    });

    it('sorts remaining parameters so order does not matter', () => {
      const a = normalizeJobUrl('https://example.com/jobs?team=r%26d&id=7&lang=he');
      const b = normalizeJobUrl('https://example.com/jobs?lang=he&id=7&team=r%26d');
      expect(a).toBe(b);
      expect(a).toBe('https://example.com/jobs?id=7&lang=he&team=r%26d');
    });

    it('sorts repeated parameters by value', () => {
      expect(normalizeJobUrl('https://example.com/jobs?tag=b&tag=a')).toBe(
        'https://example.com/jobs?tag=a&tag=b',
      );
    });

    it('drops an empty query string entirely', () => {
      expect(normalizeJobUrl('https://example.com/jobs/1?')).toBe('https://example.com/jobs/1');
    });
  });

  it('treats tracking/hash/slash variants of one job as the same key', () => {
    const variants = [
      'https://jobs.example.com/acme/junior-backend-developer',
      'https://JOBS.example.com/acme/junior-backend-developer/',
      'https://jobs.example.com/acme/junior-backend-developer?utm_source=linkedin',
      'https://jobs.example.com/acme/junior-backend-developer#apply',
      'https://jobs.example.com:443/acme/junior-backend-developer/?ref=newsletter#top',
    ];
    expect(new Set(variants.map(normalizeJobUrl)).size).toBe(1);
  });

  it('handles encoded characters (e.g. Hebrew slugs) consistently', () => {
    const encoded = normalizeJobUrl('https://example.co.il/jobs/%D7%9E%D7%A4%D7%AA%D7%97');
    const raw = normalizeJobUrl('https://example.co.il/jobs/מפתח');
    expect(raw).toBe(encoded);
  });

  it('is idempotent', () => {
    const once = normalizeJobUrl('https://Example.com/a/b/?z=1&a=2&utm_source=x#h');
    expect(normalizeJobUrl(once)).toBe(once);
  });

  it.each(['', 'not a url', '/jobs/1', 'example.com/jobs/1'])(
    'rejects relative/invalid %p',
    (u) => {
      expect(() => normalizeJobUrl(u)).toThrow(InvalidJobUrlError);
    },
  );

  it.each(['mailto:jobs@example.com', 'ftp://example.com/jobs', 'javascript:alert(1)'])(
    'rejects non-http(s) URL %p',
    (u) => {
      expect(() => normalizeJobUrl(u)).toThrow(/unsupported protocol/);
    },
  );
});
