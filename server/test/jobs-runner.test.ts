/**
 * JobRunner (platform/jobs.ts) against an in-memory JobStore — the queue/state
 * machine is testable without Postgres now that persistence sits behind a port.
 */
import { describe, it, expect, vi } from 'vitest';
import { JobRunner, type JobStore } from '../src/platform/jobs.js';

function memoryStore() {
  const events: string[] = [];
  const store: JobStore = {
    async create(_ws, kind) {
      events.push(`create:${kind}`);
      return 'job-1';
    },
    async markRunning(id) {
      events.push(`running:${id}`);
    },
    async setAttempts(id, n) {
      events.push(`attempts:${id}:${n}`);
    },
    async markDone(id) {
      events.push(`done:${id}`);
    },
    async markFailed(id, error) {
      events.push(`failed:${id}:${error}`);
    },
    async failOrphaned() {
      events.push('failOrphaned');
      return 2;
    },
  };
  return { store, events };
}

describe('JobRunner', () => {
  it('persists queued → running → done for a successful handler', async () => {
    const { store, events } = memoryStore();
    const runner = new JobRunner(store, { retries: 0 });
    let got: unknown;
    runner.register('clone', async (payload, ctx) => {
      got = { payload, jobId: ctx.jobId };
    });
    const job = await runner.enqueue('ws', 'clone', { repo: 'x' });
    await job.done;
    expect(job.id).toBe('job-1');
    expect(got).toEqual({ payload: { repo: 'x' }, jobId: 'job-1' });
    expect(events).toEqual(['create:clone', 'running:job-1', 'attempts:job-1:1', 'done:job-1']);
  });

  it('persists the failure, rejects `done`, and never crashes on fire-and-forget', async () => {
    const { store, events } = memoryStore();
    const runner = new JobRunner(store, { retries: 0 });
    runner.register('clone', async () => {
      throw new Error('repository not found');
    });
    const job = await runner.enqueue('ws', 'clone', {});
    await expect(job.done).rejects.toThrow('repository not found');
    await runner.onIdle();
    expect(events.at(-1)).toBe('failed:job-1:repository not found');
  });

  it('rejects an unknown job kind before touching the store', async () => {
    const { store, events } = memoryStore();
    const runner = new JobRunner(store);
    await expect(runner.enqueue('ws', 'nope', {})).rejects.toThrow("No job handler registered for kind 'nope'");
    expect(events).toEqual([]);
  });

  it('fails orphaned queued/running jobs through the store and reports how many', async () => {
    const { store, events } = memoryStore();
    const runner = new JobRunner(store, { retries: 0 });
    await expect(runner.failOrphaned()).resolves.toBe(2);
    expect(events).toEqual(['failOrphaned']);
  });
});

describe('JobRunner.enqueueOnce', () => {
  it('R2-2: concurrent calls with one key start a single job; the others join it', async () => {
    let created = 0;
    const { store } = memoryStore();
    store.create = async () => `job-${++created}`;
    const runner = new JobRunner(store, { retries: 0 });
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    runner.register('resync', async () => {
      runs++;
      await gate;
    });
    const [a, b, c] = await Promise.all([
      runner.enqueueOnce('ws', 'resync', { repoId: 'r1' }, 'r1'),
      runner.enqueueOnce('ws', 'resync', { repoId: 'r1' }, 'r1'),
      runner.enqueueOnce('ws', 'resync', { repoId: 'r1' }, 'r1'),
    ]);
    expect([a.id, b.id, c.id]).toEqual(['job-1', 'job-1', 'job-1']);
    expect([a.joined, b.joined, c.joined]).toEqual([false, true, true]);
    release();
    await a.done;
    expect(runs).toBe(1);
    expect(created).toBe(1);
  });

  it('R2-2: a different key, and the same key after the job finished, enqueue again', async () => {
    let created = 0;
    const { store } = memoryStore();
    store.create = async () => `job-${++created}`;
    const runner = new JobRunner(store, { retries: 0 });
    runner.register('resync', async () => undefined);
    const first = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
    const other = await runner.enqueueOnce('ws', 'resync', {}, 'r2');
    expect(other.joined).toBe(false);
    await first.done;
    await other.done;
    await vi.waitFor(async () => {
      const again = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
      expect(again).toMatchObject({ id: 'job-3', joined: false });
    });
  });

  it('R2-2: a failed job releases the slot', async () => {
    let created = 0;
    const { store } = memoryStore();
    store.create = async () => `job-${++created}`;
    const runner = new JobRunner(store, { retries: 0 });
    runner.register('resync', async () => {
      throw new Error('boom');
    });
    const first = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
    await first.done.catch(() => undefined);
    await vi.waitFor(async () => {
      expect((await runner.enqueueOnce('ws', 'resync', {}, 'r1')).joined).toBe(false);
    });
  });

  it('R3-4: a handler that outlives the timeout keeps the slot: a second call joins, none starts until it settles', async () => {
    let created = 0;
    const { store } = memoryStore();
    store.create = async () => `job-${++created}`;
    const runner = new JobRunner(store, { retries: 0, timeoutMs: 20 });
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    runner.register('resync', async () => {
      runs++;
      await gate;
    });
    const first = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
    await expect(first.done).rejects.toThrow(/timed out/);
    // The row is failed, the handler still runs: the joiner gets the running job's id.
    const during = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
    expect(during).toMatchObject({ id: 'job-1', joined: true });
    expect(runs).toBe(1);
    release();
    await vi.waitFor(async () => {
      const after = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
      expect(after.joined).toBe(false);
    });
    expect(runs).toBe(2);
  });

  it('R4-1: a handler that never settles releases the slot after timeout × 2; before that it is still held', async () => {
    vi.useFakeTimers();
    try {
      let created = 0;
      const { store } = memoryStore();
      store.create = async () => `job-${++created}`;
      const runner = new JobRunner(store, { retries: 0, timeoutMs: 100 });
      let runs = 0;
      runner.register('resync', async () => {
        runs++;
        await new Promise<void>(() => undefined);
      });
      const first = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
      first.done.catch(() => undefined);
      await vi.advanceTimersByTimeAsync(150);
      expect((await runner.enqueueOnce('ws', 'resync', {}, 'r1')).joined).toBe(true);
      await vi.advanceTimersByTimeAsync(100);
      const after = await runner.enqueueOnce('ws', 'resync', {}, 'r1');
      expect(after.joined).toBe(false);
      expect(runs).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('R4-2: a handler returning undefined completes the job as done', async () => {
    const { store, events } = memoryStore();
    const runner = new JobRunner(store, { retries: 0 });
    runner.register('sync', vi.fn() as never);
    const job = await runner.enqueue('ws', 'sync', {});
    await expect(job.done).resolves.toBeUndefined();
    expect(events.at(-1)).toBe('done:job-1');
  });
});
