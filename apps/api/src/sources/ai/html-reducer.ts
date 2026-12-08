import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import type { AnyNode, Element, Text } from 'domhandler';
import { InvalidJobUrlError, normalizeJobUrl } from '../../ingestion/url-normalizer';

export interface PageLink {
  /** Stable within one reduced page; the AI refers to links by this id. */
  id: number;
  /** Absolute URL as found on the page (resolved against the page URL). */
  url: string;
  text: string;
}

export interface ReducedPage {
  /** Visible text with every link inlined as `[L<id>] link text`. */
  text: string;
  links: PageLink[];
  /** sha256 of text + links: unchanged page → unchanged hash. */
  contentHash: string;
}

const DROP = 'script, style, noscript, template, svg, iframe, canvas, head, link, meta, form';
const BLOCK = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'dd',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'section',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'ul',
]);

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Turns a career page into compact text for the AI: scripts, styles and markup are removed,
 * block elements become line breaks, and each distinct http(s) link is numbered so the AI
 * can point at a link instead of writing a URL.
 */
export function reduceHtml(html: string, pageUrl: string): ReducedPage {
  const $ = cheerio.load(html);
  $(DROP).remove();

  const links: PageLink[] = [];
  const idByKey = new Map<string, number>();
  const pageKey = safeNormalize(pageUrl);
  const out: string[] = [];

  const linkId = (el: Element): number | null => {
    const href = el.attribs.href?.trim();
    if (!href || href.startsWith('#')) return null;
    let absolute: string;
    try {
      absolute = new URL(href, pageUrl).toString();
    } catch {
      return null;
    }
    const key = safeNormalize(absolute);
    if (!key || key === pageKey) return null;
    const known = idByKey.get(key);
    if (known !== undefined) return known;
    const id = links.length + 1;
    const text =
      collapse($(el).text()) || collapse(el.attribs['aria-label'] ?? el.attribs.title ?? '');
    links.push({ id, url: absolute, text });
    idByKey.set(key, id);
    return id;
  };

  const walk = (nodes: AnyNode[]): void => {
    for (const node of nodes) {
      // domhandler's node types are an enum we only import as a type; compare as strings.
      const kind: string = node.type;
      if (kind === 'text') {
        out.push((node as Text).data);
      } else if (kind === 'tag') {
        const el = node as Element;
        const name = el.name.toLowerCase();
        const block = BLOCK.has(name);
        if (block) out.push('\n');
        if (name === 'a') {
          const id = linkId(el);
          if (id !== null) out.push(` [L${id}] `);
        }
        walk(el.children);
        if (block) out.push('\n');
      }
    }
  };
  walk($.root().children().toArray());

  const text = out.join('').split('\n').map(collapse).filter(Boolean).join('\n');
  const contentHash = createHash('sha256')
    .update(JSON.stringify([text, links.map((l) => l.url)]))
    .digest('hex');
  return { text, links, contentHash };
}

function safeNormalize(url: string): string | null {
  try {
    return normalizeJobUrl(url);
  } catch (error) {
    if (error instanceof InvalidJobUrlError) return null;
    throw error;
  }
}
