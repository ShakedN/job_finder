import { InvalidJobUrlError } from '../ingestion/url-normalizer';
import type { RawJob } from '../sources/raw-job';
import {
  cleanLine,
  cleanText,
  contentHash,
  InvalidRawJobError,
  normalizeRawJob,
} from './job-content';

const raw: RawJob = {
  url: 'https://jobs.example.com/acme/1?utm_source=x',
  title: '  Junior   Backend\tDeveloper ',
  company: 'Acme',
  location: ' Tel Aviv ',
  description: 'Line one   here.\r\n\r\n\r\n\r\nLine two.',
};

describe('cleanLine', () => {
  it.each([
    ['  a   b\tc\n d ', 'a b c d'],
    ['', null],
    ['   ', null],
    [null, null],
    [undefined, null],
  ])('%p → %p', (input, expected) => {
    expect(cleanLine(input)).toBe(expected);
  });
});

describe('cleanText', () => {
  it('keeps paragraphs but collapses spaces and blank-line runs', () => {
    expect(cleanText('  Hello   world \r\n\r\n\r\n\r\n  Second\t\tpara  ')).toBe(
      'Hello world\n\nSecond para',
    );
  });

  it('returns null for empty text', () => {
    expect(cleanText(' \n\n ')).toBeNull();
    expect(cleanText(undefined)).toBeNull();
  });
});

describe('normalizeRawJob', () => {
  it('cleans fields, normalizes the URL and defaults optional fields', () => {
    expect(normalizeRawJob(raw)).toEqual({
      url: 'https://jobs.example.com/acme/1?utm_source=x',
      normalizedUrl: 'https://jobs.example.com/acme/1',
      title: 'Junior Backend Developer',
      company: 'Acme',
      location: 'Tel Aviv',
      isRemote: false,
      department: null,
      description: 'Line one here.\n\nLine two.',
      postedAt: null,
      externalId: null,
      contentHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
  });

  it('rejects a job without a title or company', () => {
    expect(() => normalizeRawJob({ ...raw, title: '  ' })).toThrow(InvalidRawJobError);
    expect(() => normalizeRawJob({ ...raw, company: '' })).toThrow(InvalidRawJobError);
  });

  it('rejects an invalid URL', () => {
    expect(() => normalizeRawJob({ ...raw, url: '/relative' })).toThrow(InvalidJobUrlError);
  });
});

describe('contentHash', () => {
  const base = normalizeRawJob(raw);

  it('is stable for the same content', () => {
    expect(normalizeRawJob({ ...raw }).contentHash).toBe(base.contentHash);
  });

  it('ignores whitespace-only differences', () => {
    const spaced = normalizeRawJob({ ...raw, title: 'Junior Backend Developer' });
    expect(spaced.contentHash).toBe(base.contentHash);
  });

  it('ignores URL tracking differences (they are not content)', () => {
    const other = normalizeRawJob({ ...raw, url: 'https://jobs.example.com/acme/1#apply' });
    expect(other.contentHash).toBe(base.contentHash);
  });

  it.each([
    ['title', { title: 'Junior Frontend Developer' }],
    ['company', { company: 'Acme Labs' }],
    ['location', { location: 'Haifa' }],
    ['isRemote', { isRemote: true }],
    ['department', { department: 'R&D' }],
    ['description', { description: 'Something else' }],
  ])('changes when %s changes', (_field, change) => {
    expect(normalizeRawJob({ ...raw, ...change }).contentHash).not.toBe(base.contentHash);
  });

  it('does not collide when values shift between fields', () => {
    const a = contentHash({ ...base, title: 'a b', company: 'c' });
    const b = contentHash({ ...base, title: 'a', company: 'b c' });
    expect(a).not.toBe(b);
  });
});
