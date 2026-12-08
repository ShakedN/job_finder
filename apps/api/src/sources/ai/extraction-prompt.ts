/** Bump when the prompt or schema changes: it is part of the cache key, so pages re-extract. */
export const PROMPT_VERSION = 2;

export const EXTRACTION_SYSTEM_PROMPT = `You extract job postings from the text of a company's careers page.

The page text marks every link as [L<number>] directly before the link's text. Return one entry for each distinct open position listed on the page.

Rules:
- linkId is the number of the link that opens that specific position (usually the one in front of the job title). Use only numbers that appear in the text. If a position has no link of its own, leave it out.
- Do not return navigation, department, team, blog, social-media or "all jobs" links, and do not return generic "join our talent pool" entries.
- title is the position title exactly as written, without the location or department.
- location and department: copy what the page states for that position; use null when it states nothing. Do not guess or translate.
- isRemote is true only if the page says the position is remote, false if it gives an on-site or hybrid location, otherwise null.
- The text may be one part of a longer page. Extract the positions whose link appears in this part.
- If the text lists no positions, return an empty list.`;

/** JSON schema for structured output (all properties required; null where unknown). */
export const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    jobs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          linkId: { type: 'integer' },
          title: { type: 'string' },
          location: { type: ['string', 'null'] },
          department: { type: ['string', 'null'] },
          isRemote: { type: ['boolean', 'null'] },
        },
        required: ['linkId', 'title', 'location', 'department', 'isRemote'],
        additionalProperties: false,
      },
    },
  },
  required: ['jobs'],
  additionalProperties: false,
} as const;

export function buildUserMessage(
  company: string,
  pageUrl: string,
  text: string,
  part: { index: number; total: number },
): string {
  const partLine = part.total > 1 ? `\nPart ${part.index} of ${part.total}` : '';
  return `Company: ${company}\nPage: ${pageUrl}${partLine}\n\n<page_text>\n${text}\n</page_text>`;
}
