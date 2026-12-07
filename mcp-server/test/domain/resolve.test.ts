import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/domain/errors.js';
import { parseRepoArg, pickAgent, pickPr, pickRepo, selectRuns } from '../../src/domain/resolve.js';
import { ids, makeAgent, makePr, makeRepo, makeRun } from '../support.js';

function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof ToolError) {
      expect(e.nextStep.length).toBeGreaterThan(0);
      return e.code;
    }
    throw e;
  }
  return 'no-error';
}

describe('parseRepoArg', () => {
  it('accepts owner/name', () => expect(parseRepoArg(' acme/api.js ')).toBe('acme/api.js'));
  it('accepts a DevDigest repo id', () => expect(parseRepoArg(` ${ids.repo} `)).toBe(ids.repo));
  it.each(['acme', 'a/b/c', '', 'acme/ api', 'https://github.com/a/b', '4444-not-a-uuid'])('rejects %j', (v) => {
    expect(code(() => parseRepoArg(v))).toBe('invalid_repo');
  });
});

describe('pickRepo', () => {
  const repos = [makeRepo(), makeRepo({ id: 'r2', full_name: 'acme/web' })];
  it('matches full_name case-insensitively', () => expect(pickRepo(repos, 'ACME/Web').id).toBe('r2'));
  it('matches the repo id', () => expect(pickRepo(repos, ids.repo.toUpperCase()).full_name).toBe('acme/api'));
  it('no substring match', () => expect(code(() => pickRepo(repos, 'acme/a'))).toBe('repo_not_imported'));
  it('lists at most 20 imported repos', () => {
    const many = Array.from({ length: 30 }, (_, i) => makeRepo({ id: `r${i}`, full_name: `o/n${i}` }));
    try {
      pickRepo(many, 'x/y');
    } catch (e) {
      const next = (e as ToolError).nextStep;
      expect(next).toContain('o/n19');
      expect(next).not.toContain('o/n20');
    }
  });
});

describe('pickAgent', () => {
  const agents = [makeAgent(), makeAgent({ id: ids.agent2, name: 'Perf', enabled: false })];
  const on = { requireEnabled: true };
  it('id first', () => expect(pickAgent(agents, ids.agent, on).name).toBe('Security Reviewer'));
  it('exact name fallback, case-insensitive', () =>
    expect(pickAgent(agents, 'security reviewer', on).id).toBe(ids.agent));
  it('no substring', () => expect(code(() => pickAgent(agents, 'Security', on))).toBe('agent_not_found'));
  it('disabled is refused only when required', () => {
    expect(code(() => pickAgent(agents, ids.agent2, on))).toBe('agent_disabled');
    expect(pickAgent(agents, ids.agent2, { requireEnabled: false }).id).toBe(ids.agent2);
  });
  it('ambiguous names ask for the id', () => {
    const dup = [makeAgent(), makeAgent({ id: ids.agent2 })];
    expect(code(() => pickAgent(dup, 'Security Reviewer', on))).toBe('agent_ambiguous');
  });
  it('unknown agent points at list_agents', () => {
    try {
      pickAgent(agents, 'zzz', on);
    } catch (e) {
      expect((e as ToolError).nextStep).toContain('list_agents');
    }
  });
});

describe('pickPr', () => {
  it('finds by number', () => expect(pickPr([makePr()], 3).id).toBe(ids.pr));
  it('missing number or null id is pr_not_found', () => {
    expect(code(() => pickPr([makePr()], 9))).toBe('pr_not_found');
    expect(code(() => pickPr([makePr({ id: null })], 3))).toBe('pr_not_found');
    expect(code(() => pickPr([makePr({ id: undefined })], 3))).toBe('pr_not_found');
  });
});

describe('selectRuns', () => {
  const done1 = makeRun({ run_id: 'a', ran_at: '2026-12-06T09:00:00Z' });
  const done2 = makeRun({ run_id: 'b', ran_at: '2026-12-06T10:00:00Z', agent_id: ids.agent2 });
  const running = makeRun({ run_id: 'c', status: 'running', ran_at: '2026-12-06T11:00:00Z' });
  const failed = makeRun({ run_id: 'd', status: 'failed', ran_at: '2026-12-06T12:00:00Z' });
  const old1 = makeRun({ run_id: 'e', ran_at: '2026-12-06T08:00:00Z' });
  const ids_ = (runs: { run_id: string }[]) => runs.map((r) => r.run_id);

  it('run_id picks exactly that run, even failed', () => {
    expect(ids_(selectRuns([done1, failed], { run_id: 'd' }))).toEqual(['d']);
  });
  it('foreign run_id is run_not_found', () => {
    expect(code(() => selectRuns([done1], { run_id: 'zzz' }))).toBe('run_not_found');
  });
  it('default: latest done of each agent, newest first; a newer running/failed run does not replace it', () => {
    expect(ids_(selectRuns([old1, done1, done2, running, failed], {}))).toEqual(['b', 'a']);
  });
  it('all_runs: every done or running run, newest first, failed skipped', () => {
    expect(ids_(selectRuns([old1, done1, done2, running, failed], { allRuns: true }))).toEqual(['c', 'b', 'a', 'e']);
  });
  it('agent narrows to that agent', () => {
    expect(ids_(selectRuns([done1, done2], { agentId: ids.agent }))).toEqual(['a']);
    expect(ids_(selectRuns([old1, done1, done2], { agentId: ids.agent, allRuns: true }))).toEqual(['a', 'e']);
  });
  it('an agent with only a running run reports it; nothing live is no_finished_run', () => {
    expect(ids_(selectRuns([failed, running], {}))).toEqual(['c']);
    expect(code(() => selectRuns([failed], {}))).toBe('no_finished_run');
    expect(code(() => selectRuns([], {}))).toBe('no_finished_run');
    expect(code(() => selectRuns([done2], { agentId: ids.agent }))).toBe('no_finished_run');
  });
});
