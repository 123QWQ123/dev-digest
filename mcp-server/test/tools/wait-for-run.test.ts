import { describe, expect, it } from 'vitest';
import { ToolError, apiUnreachable } from '../../src/domain/errors.js';
import { waitForRun } from '../../src/tools/wait-for-run.js';
import { FakeApi, FakeClock, ids, makeRun } from '../support.js';

function setup() {
  const api = new FakeApi();
  const clock = new FakeClock();
  const updates: { progress: number; total: number; message: string }[] = [];
  const opts = { waitMs: 120_000, pollMs: 2_000, clock, notify: (u: (typeof updates)[number]) => void updates.push(u) };
  return { api, clock, updates, opts };
}

describe('waitForRun', () => {
  it('returns done after polling every 2s and emits progress', async () => {
    const { api, clock, updates, opts } = setup();
    api.runs = [makeRun({ status: 'running' })];
    api.onListRuns = (n) => {
      if (n === 4) api.runs = [makeRun({ status: 'done' })];
    };
    const res = await waitForRun(api, ids.pr, ids.run, opts);
    expect(res.kind).toBe('done');
    expect(api.runsCalls).toBe(4);
    expect(clock.sleeps).toEqual([2000, 2000, 2000]);
    expect(updates.map((u) => u.progress)).toEqual([0, 2, 4]);
    expect(updates[0]?.total).toBe(120);
  });

  it('times out after waitMs with the running run (not an error)', async () => {
    const { api, clock, opts } = setup();
    api.runs = [makeRun({ status: 'running' })];
    const res = await waitForRun(api, ids.pr, ids.run, opts);
    expect(res.kind).toBe('timeout');
    expect(clock.t - 1_000_000).toBe(120_000);
    expect(api.runsCalls).toBe(61);
  });

  it('does not notify without a progress sink', async () => {
    const { api, clock } = setup();
    api.runs = [makeRun({ status: 'running' })];
    const res = await waitForRun(api, ids.pr, ids.run, { waitMs: 4000, pollMs: 2000, clock });
    expect(res.kind).toBe('timeout');
  });

  it('failed -> isError text with the run error; key problems point at Settings', async () => {
    const { api, opts } = setup();
    api.runs = [makeRun({ status: 'failed', error: 'OpenRouter API key is missing' })];
    const err = await waitForRun(api, ids.pr, ids.run, opts).catch((e: unknown) => e as ToolError);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as ToolError).message).toContain('API key is missing');
    expect((err as ToolError).nextStep).toContain('DevDigest Settings');

    api.runs = [makeRun({ status: 'failed', error: 'boom' })];
    const err2 = (await waitForRun(api, ids.pr, ids.run, opts).catch((e: unknown) => e)) as ToolError;
    expect(err2.nextStep).toContain('run_agent_on_pr again');
  });

  it('cancelled -> error', async () => {
    const { api, opts } = setup();
    api.runs = [makeRun({ status: 'cancelled' })];
    await expect(waitForRun(api, ids.pr, ids.run, opts)).rejects.toMatchObject({ code: 'run_cancelled' });
  });

  it('run missing from the list -> run_vanished with run_agent_on_pr', async () => {
    const { api, opts } = setup();
    api.runs = [makeRun({ run_id: ids.run2 })];
    const err = (await waitForRun(api, ids.pr, ids.run, opts).catch((e: unknown) => e)) as ToolError;
    expect(err.code).toBe('run_vanished');
    expect(err.nextStep).toContain('run_agent_on_pr');
  });

  it('abort stops waiting without error', async () => {
    const { api, clock, opts } = setup();
    api.runs = [makeRun({ status: 'running' })];
    const ac = new AbortController();
    clock.onSleep = () => ac.abort();
    const res = await waitForRun(api, ids.pr, ids.run, { ...opts, signal: ac.signal });
    expect(res.kind).toBe('aborted');
    expect(api.runsCalls).toBe(1);
  });

  it('retries transient API errors up to 3 attempts with backoff', async () => {
    const { api, clock, opts } = setup();
    api.runs = [makeRun({ status: 'done' })];
    api.failListRuns = () => (api.runsCalls < 3 ? apiUnreachable() : undefined);
    const res = await waitForRun(api, ids.pr, ids.run, opts);
    expect(res.kind).toBe('done');
    expect(clock.sleeps).toEqual([500, 1000]);
  });

  it('gives up after 3 attempts with a get_findings next step', async () => {
    const { api, opts } = setup();
    api.failListRuns = () => apiUnreachable();
    const err = (await waitForRun(api, ids.pr, ids.run, opts).catch((e: unknown) => e)) as ToolError;
    expect(err.code).toBe('api_unreachable');
    expect(err.nextStep).toContain('get_findings');
    expect(api.runsCalls).toBe(3);
  });

  it('does not retry non-transient errors', async () => {
    const { api, opts } = setup();
    api.failListRuns = () => new ToolError('api_not_found', 'gone', 'check');
    await expect(waitForRun(api, ids.pr, ids.run, opts)).rejects.toMatchObject({ code: 'api_not_found' });
    expect(api.runsCalls).toBe(1);
  });
});
