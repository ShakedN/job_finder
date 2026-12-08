/**
 * Splits reduced page text into chunks of at most `maxChars` so very large career pages
 * (e.g. ones that inline every job description) can be extracted in several AI calls.
 *
 * Cuts happen at line boundaries, preferably right before a line that starts with a link
 * marker (`[L12] …`), which is where a new job card usually begins.
 */
export function splitForExtraction(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const lines = text.split('\n');
  const chunks: string[] = [];
  let current: string[] = [];
  let size = 0;
  /** Index in `current` of the last line that starts with a link marker. */
  let lastMarker = -1;

  const flush = (upTo: number): void => {
    chunks.push(current.slice(0, upTo).join('\n'));
    current = current.slice(upTo);
    size = current.reduce((n, l) => n + l.length + 1, 0);
    lastMarker = current.findLastIndex((l) => l.startsWith('[L'));
  };

  for (const line of lines) {
    // A single line longer than a chunk is cut hard; it's prose, not a job boundary.
    const pieces =
      line.length > maxChars ? (line.match(new RegExp(`.{1,${maxChars}}`, 'gs')) ?? []) : [line];
    for (const piece of pieces) {
      if (size + piece.length + 1 > maxChars && current.length > 0) {
        flush(lastMarker > 0 ? lastMarker : current.length);
        if (size + piece.length + 1 > maxChars && current.length > 0) flush(current.length);
      }
      if (piece.startsWith('[L')) lastMarker = current.length;
      current.push(piece);
      size += piece.length + 1;
    }
  }
  if (current.length > 0) chunks.push(current.join('\n'));
  return chunks;
}
