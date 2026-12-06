import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/domain/errors.js';
import { GetBlastRadiusOutput, GetConventionsArgs, ListAgentsArgs, ListAgentsOutput } from '../../src/domain/schemas.js';
import { getBlastRadius } from '../../src/tools/get-blast-radius.js';
import { getConventions } from '../../src/tools/get-conventions.js';
import { listAgents } from '../../src/tools/list-agents.js';
import { ids, makeAgent, makeDeps } from '../support.js';

describe('list_agents', () => {
  it('lists enabled agents only by default and never exposes system_prompt', async () => {
    const { deps } = makeDeps();
    const out = await listAgents(deps, ListAgentsArgs.parse({}));
    expect(out.agents.map((a) => a.id)).toEqual([ids.agent]);
    expect(JSON.stringify(out)).not.toContain('SECRET');
    expect(Object.keys(out.agents[0]!).sort()).toEqual(['description', 'enabled', 'id', 'model', 'name']);
    expect(ListAgentsOutput.safeParse(out).success).toBe(true);
  });

  it('include_disabled shows all', async () => {
    const { deps } = makeDeps();
    expect((await listAgents(deps, ListAgentsArgs.parse({ include_disabled: true }))).agents).toHaveLength(2);
  });

  it('empty list gives a next step', async () => {
    const { deps, api } = makeDeps();
    api.agents = [makeAgent({ enabled: false })];
    const out = await listAgents(deps, ListAgentsArgs.parse({}));
    expect(out.agents).toEqual([]);
    expect(out.next_step).toContain('studio');
  });
});

const cand = (rule: string, accepted: boolean) => ({
  id: rule,
  rule,
  evidence_path: 'src/a.ts',
  evidence_snippet: 'const secret = 1;',
  confidence: 0.9,
  accepted,
  evidence_lines: { start: 1, end: 2 },
});

describe('get_conventions', () => {
  const args = (o: object) => GetConventionsArgs.parse({ repo: 'acme/api', ...o });

  it('returns accepted only, without snippets', async () => {
    const { deps, api } = makeDeps();
    api.conventions = { items: [cand('use zod', true), cand('maybe', false)], last_scan_at: '2026-12-01' };
    const out = await getConventions(deps, args({}));
    expect(out.conventions.map((c) => c.rule)).toEqual(['use zod']);
    expect(JSON.stringify(out)).not.toContain('secret');
    expect(out.total).toBe(1);
    expect(out.next_step).toBeUndefined();
  });

  it('include_candidates adds the rest; limit truncates', async () => {
    const { deps, api } = makeDeps();
    api.conventions = { items: [cand('a', true), cand('b', false), cand('c', false)], last_scan_at: 'x' };
    const out = await getConventions(deps, args({ include_candidates: true, limit: 2 }));
    expect(out).toMatchObject({ total: 3, truncated: true });
    expect(out.conventions).toHaveLength(2);
  });

  it('never scanned -> run the scan', async () => {
    const { deps } = makeDeps();
    expect((await getConventions(deps, args({}))).next_step).toContain('Conventions scan');
  });

  it('only candidates -> include_candidates hint', async () => {
    const { deps, api } = makeDeps();
    api.conventions = { items: [cand('a', false)], last_scan_at: 'x' };
    expect((await getConventions(deps, args({}))).next_step).toContain('include_candidates:true');
  });

  it('unknown or malformed repo gives errors with next steps', async () => {
    const { deps } = makeDeps();
    await expect(getConventions(deps, args({ repo: 'nope/none' }))).rejects.toMatchObject({ code: 'repo_not_imported' });
    await expect(getConventions(deps, args({ repo: 'bad' }))).rejects.toBeInstanceOf(ToolError);
  });
});

describe('get_blast_radius', () => {
  it('is an honest stub and never calls the API', () => {
    const out = getBlastRadius({ repo: 'acme/api', pr: 3 });
    expect(out).toMatchObject({ status: 'not_implemented', blast_radius: null });
    expect(GetBlastRadiusOutput.safeParse(out).success).toBe(true);
  });
  it('still validates the repo format', () => {
    expect(() => getBlastRadius({ repo: 'bad', pr: 3 })).toThrow(ToolError);
  });
});
