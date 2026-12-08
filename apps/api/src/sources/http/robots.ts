/**
 * Minimal robots.txt support (RFC 9309): user-agent groups, Allow/Disallow with longest match,
 * `*` wildcards and `$` end anchors. Crawl-delay and sitemaps are ignored.
 */

interface Rule {
  allow: boolean;
  pattern: string;
  regex: RegExp;
}

interface Group {
  agents: string[];
  rules: Rule[];
}

const toRegex = (pattern: string): RegExp => {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
};

/** Decodes percent-escapes where safe so `/a%2Db` and `/a-b` compare equal. */
const normalizePath = (path: string): string => {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
};

export class RobotsRules {
  private constructor(private readonly groups: Group[]) {}

  /** Everything is allowed (no robots.txt, or an empty one). */
  static allowAll(): RobotsRules {
    return new RobotsRules([]);
  }

  static parse(text: string): RobotsRules {
    const groups: Group[] = [];
    let current: Group | null = null;
    let lastWasAgent = false;

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, '').trim();
      const sep = line.indexOf(':');
      if (sep <= 0) continue;
      const key = line.slice(0, sep).trim().toLowerCase();
      const value = line.slice(sep + 1).trim();

      if (key === 'user-agent') {
        // Consecutive user-agent lines share one group.
        if (!current || !lastWasAgent) {
          current = { agents: [], rules: [] };
          groups.push(current);
        }
        current.agents.push(value.toLowerCase());
        lastWasAgent = true;
        continue;
      }
      lastWasAgent = false;
      if (!current || (key !== 'allow' && key !== 'disallow')) continue;
      // An empty Disallow means "allow everything"; it adds no rule.
      if (value === '') continue;
      const pattern = normalizePath(value);
      current.rules.push({ allow: key === 'allow', pattern, regex: toRegex(pattern) });
    }
    return new RobotsRules(groups);
  }

  /**
   * Whether `userAgent` may fetch `pathAndQuery`. The most specific matching group wins
   * (our product token over `*`); within it, the longest matching rule wins, Allow on ties.
   */
  isAllowed(userAgent: string, pathAndQuery: string): boolean {
    const token = userAgent.split('/')[0]!.trim().toLowerCase();
    const specific = this.groups.filter((g) =>
      g.agents.some((a) => a !== '*' && token.includes(a)),
    );
    const groups =
      specific.length > 0 ? specific : this.groups.filter((g) => g.agents.includes('*'));
    const rules = groups.flatMap((g) => g.rules);
    if (rules.length === 0) return true;

    const path = normalizePath(pathAndQuery || '/');
    let best: Rule | null = null;
    for (const rule of rules) {
      if (!rule.regex.test(path)) continue;
      if (
        !best ||
        rule.pattern.length > best.pattern.length ||
        (rule.pattern.length === best.pattern.length && rule.allow)
      ) {
        best = rule;
      }
    }
    return best ? best.allow : true;
  }
}
