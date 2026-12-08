import { splitForExtraction } from './chunker';

const card = (n: number) => `[L${n}] Job ${n}\nTel Aviv\n${'Description text. '.repeat(3)}`;

describe('splitForExtraction', () => {
  it('returns small text unchanged as one chunk', () => {
    expect(splitForExtraction('a\nb', 100)).toEqual(['a\nb']);
  });

  it('keeps every chunk within the limit and loses no lines', () => {
    const text = Array.from({ length: 40 }, (_, i) => card(i + 1)).join('\n');
    const chunks = splitForExtraction(text, 300);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(300);
    expect(chunks.join('\n')).toBe(text);
  });

  it('cuts right before a link marker so job cards stay whole', () => {
    const text = Array.from({ length: 10 }, (_, i) => card(i + 1)).join('\n');
    const chunks = splitForExtraction(text, card(1).length * 3);
    for (const c of chunks) {
      expect(c.startsWith('[L')).toBe(true);
      // Each card's marker, title and location stay together.
      for (const m of c.matchAll(/\[L(\d+)\] Job (\d+)\nTel Aviv/g)) expect(m[1]).toBe(m[2]);
    }
  });

  it('hard-cuts a single line that is longer than a chunk', () => {
    const chunks = splitForExtraction(`intro\n${'x'.repeat(250)}\nend`, 100);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(100);
    expect(chunks.join('').replace(/\n/g, '')).toBe(`intro${'x'.repeat(250)}end`);
  });
});
