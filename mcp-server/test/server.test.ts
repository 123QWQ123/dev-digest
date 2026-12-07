import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer, INSTRUCTIONS } from '../src/server.js';
import { FakeApi, ids, makeDeps, makeFinding, makeReview, makeRun } from './support.js';

const open: Client[] = [];

async function connect(api = new FakeApi()) {
  const { deps } = makeDeps(api);
  const server = createServer(deps);
  const client = new Client({ name: 'test', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(client);
  return { client, api };
}

afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close()));
});

const SCALARS = new Set(['string', 'number', 'integer', 'boolean']);

describe('tools/list', () => {
  it('exposes exactly the 5 tools (none is a stub)', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'get_blast_radius',
      'get_conventions',
      'get_findings',
      'list_agents',
      'run_agent_on_pr',
    ]);
  });

  it('input schemas are flat scalars', async () => {
    const { client } = await connect();
    for (const tool of (await client.listTools()).tools) {
      const props = (tool.inputSchema.properties ?? {}) as Record<string, { type?: string }>;
      for (const [name, p] of Object.entries(props)) {
        expect(SCALARS.has(String(p.type)), `${tool.name}.${name}`).toBe(true);
      }
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('readOnlyHint is true for read tools and false for run_agent_on_pr', async () => {
    const { client } = await connect();
    const byName = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t]));
    for (const n of ['list_agents', 'get_findings', 'get_conventions', 'get_blast_radius']) {
      expect(byName[n]?.annotations?.readOnlyHint, n).toBe(true);
    }
    expect(byName['run_agent_on_pr']?.annotations?.readOnlyHint).toBe(false);
    expect(byName['run_agent_on_pr']?.annotations?.destructiveHint).toBe(false);
  });

  it('descriptions point at list_agents; every tool has an output schema', async () => {
    const { client } = await connect();
    const byName = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t]));
    expect(byName['list_agents']?.description).toMatch(/agent id/);
    expect(byName['run_agent_on_pr']?.description).toContain('list_agents');
    const agentProp = (byName['run_agent_on_pr']?.inputSchema.properties as Record<string, { description?: string }>)['agent'];
    expect(agentProp?.description).toContain('list_agents');
    for (const t of Object.values(byName)) expect(t.outputSchema, t.name).toBeDefined();
  });

  it('instructions are at most two sentences', async () => {
    const { client } = await connect();
    const text = client.getInstructions();
    expect(text).toBe(INSTRUCTIONS);
    const sentences = (text ?? '').split(/[.!?](?:\s|$)/).filter((s) => s.trim().length > 0);
    expect(sentences.length).toBeGreaterThanOrEqual(1);
    expect(sentences.length).toBeLessThanOrEqual(2);
  });
});

describe('tools/call', () => {
  it('list_agents returns structuredContent and a JSON text copy', async () => {
    const { client } = await connect();
    const res = await client.callTool({ name: 'list_agents', arguments: {} });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ agents: [{ id: ids.agent }] });
    const text = (res.content as { text: string }[])[0]!.text;
    expect(JSON.parse(text)).toEqual(res.structuredContent);
    expect(text).not.toContain('SECRET');
  });

  it('run_agent_on_pr end to end with progress notifications', async () => {
    const api = new FakeApi();
    api.runs = [makeRun({ status: 'running' })];
    api.reviews = [makeReview({ findings: [makeFinding({ severity: 'CRITICAL' })] })];
    api.onListRuns = (n) => {
      if (n === 3) api.runs = [makeRun()];
    };
    const { client } = await connect(api);
    const progress: number[] = [];
    const res = await client.callTool(
      { name: 'run_agent_on_pr', arguments: { repo: 'acme/api', pr: 3, agent: ids.agent } },
      undefined,
      { onprogress: (p) => void progress.push(p.progress) },
    );
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ status: 'done', counts: { critical: 1 } });
    expect(progress.length).toBe(2);
  });

  it('errors are isError with "Next step:" and no structuredContent', async () => {
    const { client } = await connect();
    const res = await client.callTool({
      name: 'run_agent_on_pr',
      arguments: { repo: 'acme/api', pr: 3, agent: 'nope' },
    });
    expect(res.isError).toBe(true);
    expect(res).not.toHaveProperty('structuredContent');
    const text = (res.content as { text: string }[])[0]!.text;
    expect(text).toContain('Next step:');
    expect(text).toContain('list_agents');
  });

  it('API outage becomes an isError with the dev.sh next step', async () => {
    const api = new FakeApi();
    api.listAgents = async () => {
      const { apiUnreachable } = await import('../src/domain/errors.js');
      throw apiUnreachable();
    };
    const { client } = await connect(api);
    const res = await client.callTool({ name: 'list_agents', arguments: {} });
    expect(res.isError).toBe(true);
    expect((res.content as { text: string }[])[0]!.text).toContain('./scripts/dev.sh --no-client');
  });

  it('unexpected exceptions do not leak details', async () => {
    const api = new FakeApi();
    api.listAgents = async () => {
      throw new Error('secret internals');
    };
    const { client } = await connect(api);
    const res = await client.callTool({ name: 'list_agents', arguments: {} });
    expect(res.isError).toBe(true);
    const text = (res.content as { text: string }[])[0]!.text;
    expect(text).toContain('Next step:');
    expect(text).not.toContain('secret internals');
  });

  it('an invalid pr is an isError that still names the next step', async () => {
    const { client } = await connect();
    const res = await client.callTool({ name: 'get_findings', arguments: { repo: 'acme/api', pr: 0 } });
    expect(res.isError).toBe(true);
    expect(res.structuredContent).toBeUndefined();
    const text = (res.content as { text: string }[])[0]?.text ?? '';
    expect(text).toContain('Next step:');
    expect(text).toContain('gh pr list');
  });

  it('out-of-range numeric options are clamped, not rejected', async () => {
    const { client, api } = await connect();
    api.reviews = [makeReview({ findings: Array.from({ length: 80 }, () => makeFinding()) })];
    const res = await client.callTool({
      name: 'get_findings',
      arguments: { repo: 'acme/api', pr: 3, limit: 999 },
    });
    expect(res.isError).toBeFalsy();
    expect((res.structuredContent as { reviews: { findings: unknown[] }[] }).reviews[0]?.findings).toHaveLength(50);

    const low = await client.callTool({
      name: 'get_findings',
      arguments: { repo: 'acme/api', pr: 3, limit: -5 },
    });
    expect(low.isError).toBeFalsy();
    expect((low.structuredContent as { reviews: { findings: unknown[] }[] }).reviews[0]?.findings).toHaveLength(1);
  });

  it('string arguments are trimmed; a blank optional one counts as not given', async () => {
    const { client } = await connect();
    const padded = await client.callTool({
      name: 'get_findings',
      arguments: { repo: '  acme/api ', pr: 3, run_id: ` ${ids.run}\t`, agent: ` ${ids.agent} ` },
    });
    expect(padded.isError).toBeFalsy();
    expect((padded.structuredContent as { reviews: { run_id: string }[] }).reviews[0]?.run_id).toBe(ids.run);

    const blank = await client.callTool({
      name: 'get_findings',
      arguments: { repo: 'acme/api', pr: 3, run_id: '   ', agent: '' },
    });
    expect(blank.isError).toBeFalsy();
    expect((blank.structuredContent as { reviews: { run_id: string }[] }).reviews[0]?.run_id).toBe(ids.run);

    const tools = (await client.listTools()).tools;
    const props = tools.find((t) => t.name === 'get_findings')?.inputSchema.properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(props.run_id).toMatchObject({ type: 'string' });
    expect(props.repo).toMatchObject({ type: 'string' });
  });

  it('clamped options still advertise type, default and range to the model', async () => {
    const { client } = await connect();
    const tool = (await client.listTools()).tools.find((t) => t.name === 'run_agent_on_pr');
    const props = tool?.inputSchema.properties as Record<string, Record<string, unknown>>;
    expect(props.wait_seconds).toMatchObject({ type: 'number', default: 120 });
    expect(String(props.wait_seconds?.description)).toContain('10-300');
    expect(props.limit).toMatchObject({ type: 'number', default: 20 });
  });

  it('get_blast_radius returns the route map, and advertises no stub', async () => {
    const { client, api } = await connect();
    const res = await client.callTool({ name: 'get_blast_radius', arguments: { repo: 'acme/api', pr: 3 } });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ repo: 'acme/api', pr: 3, stats: api.blast.stats, truncated: false });
    const tool = (await client.listTools()).tools.find((t) => t.name === 'get_blast_radius');
    expect(JSON.stringify(tool)).not.toContain('not_implemented');
    expect(tool?.annotations?.readOnlyHint).toBe(true);
  });

});
