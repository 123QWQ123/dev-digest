import { describe, it, expect } from 'vitest';
import { classifyDocPath, parseDocRefs, parseIssueRefs } from '../src/modules/intent/domain/refs.js';

const repo = { owner: 'acme', name: 'widgets' };

describe('parseIssueRefs', () => {
  it('strong keywords win over a leading bare ref', () => {
    expect(parseIssueRefs('See #12. closes #34')).toEqual({ strong: [34], weak: null });
  });
  it('collects up to 3 distinct strong refs', () => {
    const r = parseIssueRefs('Fixes #1, resolves #2, closed #3, fixed #4, closes #1');
    expect(r.strong).toEqual([1, 2, 3]);
  });
  it('falls back to the first bare ref', () => {
    expect(parseIssueRefs('Related to #7 and #8')).toEqual({ strong: [], weak: 7 });
  });
  it('ignores anchors, urls and none', () => {
    expect(parseIssueRefs('see https://x.io/a#12 and nothing')).toEqual({ strong: [], weak: null });
    expect(parseIssueRefs('')).toEqual({ strong: [], weak: null });
  });
});

describe('classifyDocPath', () => {
  it.each([
    ['docs/plans/m3.md', 'plan'],
    ['server/specs/m3-intent.md', 'spec'],
    ['e2e/docs/specs/flow.md', 'spec'],
  ])('accepts %s', (p, kind) => expect(classifyDocPath(p)).toBe(kind));

  it.each([
    '../../etc/passwd.md',
    'docs/plans/../x.md',
    '-flag.md',
    '/docs/plans/x.md',
    'docs\\plans\\x.md',
    'docs/plans/x.md\0',
    'docs/plans/x.txt',
    'docs/plans/a:b.md',
    'docs/plans/sp ace.md',
    'src/index.md',
    'docs/plans/sub/deep.md',
    `docs/plans/${'a'.repeat(200)}.md`,
    '',
  ])('rejects %j', (p) => expect(classifyDocPath(p)).toBeNull());
});

describe('parseDocRefs', () => {
  it('finds relative plan/spec paths', () => {
    const r = parseDocRefs('Implements `docs/plans/x.md` and (server/specs/y.md).', repo);
    expect(r.docs).toEqual([
      { kind: 'plan', path: 'docs/plans/x.md' },
      { kind: 'spec', path: 'server/specs/y.md' },
    ]);
  });
  it('accepts same-repo blob URLs, rejects other repos (host only)', () => {
    const r = parseDocRefs(
      'https://github.com/acme/widgets/blob/main/docs/plans/a.md and https://github.com/evil/widgets/blob/main/docs/plans/b.md',
      repo,
    );
    expect(r.docs).toEqual([{ kind: 'plan', path: 'docs/plans/a.md' }]);
    expect(r.external).toEqual(['github.com']);
  });
  it('reduces other URLs to the host, never keeping query tokens', () => {
    const r = parseDocRefs('https://notion.so/page?token=SECRET123 and https://jira.acme.io/browse/X-1', repo);
    expect(r.external).toEqual(['notion.so', 'jira.acme.io']);
    expect(JSON.stringify(r)).not.toContain('SECRET123');
  });
  it('rejects traversal in text and blob URLs', () => {
    const r = parseDocRefs('../../etc/passwd.md docs/plans/../x.md https://github.com/acme/widgets/blob/main/docs/plans/%2e%2e/x.md', repo);
    expect(r.docs).toEqual([]);
  });
  it('caps at 3 docs', () => {
    const r = parseDocRefs('docs/plans/1.md docs/plans/2.md docs/plans/3.md docs/plans/4.md', repo);
    expect(r.docs).toHaveLength(3);
  });
});
