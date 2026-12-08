import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reduceHtml } from './html-reducer';

const PAGE_URL = 'https://careers.acme.example/';
const fixture = readFileSync(
  join(__dirname, '../../../test/fixtures/career-pages/acme-careers.html'),
  'utf8',
);

describe('reduceHtml', () => {
  const page = reduceHtml(fixture, PAGE_URL);

  it('removes scripts, styles, svg, noscript and the head', () => {
    expect(page.text).not.toContain('should not appear');
    expect(page.text).not.toContain('color: red');
    expect(page.text).not.toContain('icon text');
    expect(page.text).not.toContain('Enable JavaScript');
    expect(page.text).not.toContain('Careers at Acme Robotics');
  });

  it('keeps visible text with block elements on their own lines', () => {
    expect(page.text).toContain('Join Acme Robotics\nWe build friendly robots in Israel.');
    expect(page.text).toContain('R&D · Tel Aviv, Israel');
  });

  it('numbers distinct links, resolving relative URLs and inlining markers', () => {
    const byText = new Map(page.links.map((l) => [l.text, l]));
    const junior = byText.get('Junior Backend Developer');
    expect(junior?.url).toBe(
      'https://careers.acme.example/jobs/junior-backend-developer/1001?utm_source=site',
    );
    expect(page.text).toContain(`[L${junior!.id}] Junior Backend Developer`);
    expect(byText.get('Senior Data Engineer')).toBeDefined();
    expect(page.links.map((l) => l.id)).toEqual(page.links.map((_, i) => i + 1));
  });

  it('reuses the id for the same normalized URL', () => {
    const junior = page.links.find((l) => l.text === 'Junior Backend Developer')!;
    expect(page.links.filter((l) => l.url.includes('/1001'))).toHaveLength(1);
    expect(page.text).toContain(`[L${junior.id}] Apply now`);
  });

  it('skips fragments, mailto and the page itself; labels icon links', () => {
    const urls = page.links.map((l) => l.url);
    expect(urls.some((u) => u.startsWith('mailto:'))).toBe(false);
    expect(urls).not.toContain(PAGE_URL);
    expect(page.links.find((l) => l.url.includes('linkedin'))?.text).toBe('LinkedIn');
  });

  it('hashes deterministically and changes with the content', () => {
    expect(reduceHtml(fixture, PAGE_URL).contentHash).toBe(page.contentHash);
    const edited = fixture.replace('Frontend Engineer', 'Frontend Developer');
    expect(reduceHtml(edited, PAGE_URL).contentHash).not.toBe(page.contentHash);
    const markupOnly = fixture.replace('<li class="job">', '<li class="job card">');
    expect(reduceHtml(markupOnly, PAGE_URL).contentHash).toBe(page.contentHash);
  });
});
