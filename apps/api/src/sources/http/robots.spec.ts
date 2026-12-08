import { RobotsRules } from './robots';

const UA = 'JobRadarBot/0.1 (+https://github.com/ShakedN/job_finder)';

describe('RobotsRules', () => {
  it('allows everything when empty', () => {
    expect(RobotsRules.parse('').isAllowed(UA, '/careers')).toBe(true);
    expect(RobotsRules.allowAll().isAllowed(UA, '/anything')).toBe(true);
  });

  it('applies the * group', () => {
    const r = RobotsRules.parse('User-agent: *\nDisallow: /private/\n');
    expect(r.isAllowed(UA, '/private/x')).toBe(false);
    expect(r.isAllowed(UA, '/careers')).toBe(true);
  });

  it('prefers a group naming our bot over *', () => {
    const r = RobotsRules.parse(
      'User-agent: *\nDisallow: /\n\nUser-agent: JobRadarBot\nDisallow: /admin\n',
    );
    expect(r.isAllowed(UA, '/careers')).toBe(true);
    expect(r.isAllowed(UA, '/admin/x')).toBe(false);
    expect(r.isAllowed('OtherBot/1.0', '/careers')).toBe(false);
  });

  it('ignores groups for other bots', () => {
    const r = RobotsRules.parse('User-agent: GPTBot\nDisallow: /\n');
    expect(r.isAllowed(UA, '/careers')).toBe(true);
  });

  it('merges consecutive user-agent lines into one group', () => {
    const r = RobotsRules.parse('User-agent: GPTBot\nUser-agent: *\nDisallow: /jobs\n');
    expect(r.isAllowed(UA, '/jobs')).toBe(false);
  });

  it('uses the longest match, Allow winning ties', () => {
    const r = RobotsRules.parse(
      'User-agent: *\nDisallow: /careers\nAllow: /careers/open\nAllow: /x\nDisallow: /x\n',
    );
    expect(r.isAllowed(UA, '/careers/team')).toBe(false);
    expect(r.isAllowed(UA, '/careers/open/1')).toBe(true);
    expect(r.isAllowed(UA, '/x')).toBe(true);
  });

  it('supports * wildcards and $ anchors', () => {
    const r = RobotsRules.parse(
      'User-agent: *\nDisallow: /*?*sessionid=\nDisallow: /*.pdf$\nDisallow: */search/*\n',
    );
    expect(r.isAllowed(UA, '/jobs?a=1&sessionid=2')).toBe(false);
    expect(r.isAllowed(UA, '/jobs?a=1')).toBe(true);
    expect(r.isAllowed(UA, '/doc.pdf')).toBe(false);
    expect(r.isAllowed(UA, '/doc.pdf?x=1')).toBe(true);
    expect(r.isAllowed(UA, '/en/search/jobs')).toBe(false);
  });

  it('treats an empty Disallow as allow-all and ignores comments', () => {
    const r = RobotsRules.parse('# hi\nUser-agent: * # everyone\nDisallow:\n');
    expect(r.isAllowed(UA, '/')).toBe(true);
  });

  it('handles CRLF and case-insensitive keys', () => {
    const r = RobotsRules.parse('USER-AGENT: *\r\nDISALLOW: /a\r\n');
    expect(r.isAllowed(UA, '/a')).toBe(false);
  });
});
