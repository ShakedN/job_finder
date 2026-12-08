import { validateExtraction } from './extraction-validator';
import type { PageLink } from './html-reducer';

const links: PageLink[] = [
  { id: 1, url: 'https://co.example/jobs/1', text: 'Junior Dev' },
  { id: 2, url: 'https://co.example/jobs/2', text: 'QA' },
];

const job = (over: Record<string, unknown> = {}) => ({
  linkId: 1,
  title: 'Junior Dev',
  location: 'Tel Aviv',
  department: null,
  isRemote: null,
  description: null,
  ...over,
});

describe('validateExtraction', () => {
  it('maps valid items to RawJobs using the real link URL and the configured company', () => {
    const res = validateExtraction(
      { jobs: [job(), job({ linkId: 2, title: 'QA', isRemote: true })] },
      links,
      'Co',
    );
    expect(res).toEqual({
      invalid: 0,
      dropped: 0,
      jobs: [
        {
          url: 'https://co.example/jobs/1',
          title: 'Junior Dev',
          company: 'Co',
          location: 'Tel Aviv',
          department: null,
          isRemote: false,
          description: null,
        },
        expect.objectContaining({ url: 'https://co.example/jobs/2', isRemote: true }),
      ],
    });
  });

  it('drops items whose linkId is not on the page', () => {
    const res = validateExtraction({ jobs: [job({ linkId: 99 }), job()] }, links, 'Co');
    expect(res.dropped).toBe(1);
    expect(res.jobs).toHaveLength(1);
  });

  it('counts invalid items (missing or blank title, wrong types, non-objects)', () => {
    const res = validateExtraction(
      {
        jobs: [
          job({ title: '' }),
          job({ title: '   ' }),
          job({ linkId: '1' }),
          job({ isRemote: 'yes' }),
          { linkId: 1 },
          null,
          'text',
        ],
      },
      links,
      'Co',
    );
    expect(res.invalid).toBe(7);
    expect(res.jobs).toHaveLength(0);
  });

  it('collapses whitespace and turns empty strings into null', () => {
    const res = validateExtraction(
      { jobs: [job({ title: '  Junior \n Dev ', location: '  ', department: ' R&D ' })] },
      links,
      'Co',
    );
    expect(res.jobs[0]).toMatchObject({ title: 'Junior Dev', location: null, department: 'R&D' });
  });

  it('rejects output without a jobs array', () => {
    expect(() => validateExtraction({ items: [] }, links, 'Co')).toThrow('jobs array');
    expect(() => validateExtraction(null, links, 'Co')).toThrow();
  });
});
