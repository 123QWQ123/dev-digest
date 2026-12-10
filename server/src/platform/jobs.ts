import PQueue from 'p-queue';
import { withTimeout, withRetry } from './resilience.js';

/**
 * JobRunner — async work (clone, PR import, indexing, polling) on a
 * concurrency-limited p-queue, mirrored into the `jobs` table with
 * timeouts + retry/backoff.
 *
 * Handlers are registered by kind. enqueue() inserts a `jobs` row, schedules
 * the handler on the queue, and updates status/attempts/error as it runs.
 */

export type JobHandler = (payload: unknown, ctx: { jobId: string }) => Promise<void>;

export interface JobRunnerOptions {
  concurrency?: number;
  timeoutMs?: number;
  retries?: number;
}

/** Persistence port for job state (implemented by `db/job-store.ts`). */
export interface JobStore {
  /** Insert a `queued` job row; returns its id. */
  create(workspaceId: string, kind: string, payload: unknown): Promise<string>;
  markRunning(jobId: string): Promise<void>;
  setAttempts(jobId: string, attempts: number): Promise<void>;
  markDone(jobId: string): Promise<void>;
  markFailed(jobId: string, error: string): Promise<void>;
  /** Mark every `queued`/`running` job `failed` (error `orphaned_on_boot`); returns how many. */
  failOrphaned(): Promise<number>;
}

export interface EnqueuedJob {
  id: string;
  /** Resolves when the job finishes (or rejects if it ultimately fails). */
  done: Promise<void>;
}

const noop = () => undefined;

/** `enqueueOnce` holds a slot at most `timeoutMs × this` after the job started, even if its handler never settles. */
export const HANDLER_GRACE_FACTOR = 2;

export class JobRunner {
  private queue: PQueue;
  private handlers = new Map<string, JobHandler>();
  private timeoutMs: number;
  private retries: number;
  /** Queued/running jobs started through `enqueueOnce`, by dedupe key (this process only). */
  private inflight = new Map<string, Promise<EnqueuedJob>>();
  /** Per job: resolves once the job AND every handler attempt it started have settled; see `enqueueOnce`. */
  private handlerRuns = new Map<string, Promise<void>>();

  constructor(
    private store: JobStore,
    opts: JobRunnerOptions = {},
  ) {
    this.queue = new PQueue({ concurrency: opts.concurrency ?? 3 });
    this.timeoutMs = opts.timeoutMs ?? 120_000;
    this.retries = opts.retries ?? 2;
  }

  register(kind: string, handler: JobHandler): void {
    this.handlers.set(kind, handler);
  }

  async enqueue(workspaceId: string, kind: string, payload: unknown): Promise<EnqueuedJob> {
    const handler = this.handlers.get(kind);
    if (!handler) throw new Error(`No job handler registered for kind '${kind}'`);

    const jobId = await this.store.create(workspaceId, kind, payload);

    const runs: Promise<void>[] = [];
    let markStarted: () => void = noop;
    const started = new Promise<void>((resolve) => (markStarted = resolve));
    const done = this.queue.add(async () => {
      markStarted();
      await this.store.markRunning(jobId);
      try {
        await withRetry(
          () => {
            // `Promise.resolve().then` also turns a synchronous throw or a non-Promise return into a settled promise.
            const running = Promise.resolve().then(() => handler(payload, { jobId }));
            // A timeout only rejects the race below; the handler keeps running. Track it so
            // `enqueueOnce` can hold its slot until the handler itself settles.
            runs.push(running.then(noop, noop));
            return withTimeout(running, this.timeoutMs).then(async () => {
              await this.store.setAttempts(jobId, 1);
            });
          },
          {
            retries: this.retries,
            onRetry: async (attempt) => {
              await this.store.setAttempts(jobId, attempt);
            },
          },
        );
        await this.store.markDone(jobId);
      } catch (err) {
        await this.store.markFailed(jobId, (err as Error).message);
        throw err;
      }
    }) as Promise<void>;

    // Most callers fire-and-forget (the failure is already persisted on the
    // `jobs` row above). Without a handler, a failed job — e.g. a clone of a
    // repo that doesn't exist — is an unhandled rejection and kills the API.
    // Callers that await `done` still see the rejection.
    done.catch(() => {});
    // The hold ends when the job and its handler attempts settle, or `HANDLER_GRACE_FACTOR × timeoutMs`
    // after the job started, whichever is first (a hung handler must not block the key forever).
    let graceTimer: NodeJS.Timeout | undefined;
    const graceExpired = started.then(
      () =>
        new Promise<void>((resolve) => {
          graceTimer = setTimeout(resolve, this.timeoutMs * HANDLER_GRACE_FACTOR);
          graceTimer.unref();
        }),
    );
    const natural = done.then(noop, noop).then(() => Promise.all(runs)).then(noop);
    const settled = Promise.race([natural, graceExpired]).then(() => {
      clearTimeout(graceTimer);
      this.handlerRuns.delete(jobId);
    });
    this.handlerRuns.set(jobId, settled);

    return { id: jobId, done };
  }

  /**
   * `enqueue`, unless a job with the same (workspace, kind, key) enqueued through here is still
   * queued/running: then that job is returned (`joined`). The check and the claim are synchronous, so
   * concurrent callers can never both enqueue. Single process only (the API is one instance per DB).
   * The slot is held until the handler's own promise settles, not just the job: a timeout marks the
   * row `failed` but the handler keeps running, so a joiner then gets that (failed-row) job id —
   * the work it joined is still running in the background. The hold is bounded: at the latest
   * `HANDLER_GRACE_FACTOR × timeoutMs` after the job started the slot is released.
   */
  async enqueueOnce(
    workspaceId: string,
    kind: string,
    payload: unknown,
    key: string,
  ): Promise<EnqueuedJob & { joined: boolean }> {
    const slot = `${workspaceId}\u0000${kind}\u0000${key}`;
    const existing = this.inflight.get(slot);
    if (existing) return { ...(await existing), joined: true };
    const started = this.enqueue(workspaceId, kind, payload);
    this.inflight.set(slot, started);
    const release = () => {
      if (this.inflight.get(slot) === started) this.inflight.delete(slot);
    };
    started.then(
      (job) => (this.handlerRuns.get(job.id) ?? job.done.then(noop, noop)).then(release),
      release,
    );
    return { ...(await started), joined: false };
  }

  /**
   * Boot reaper: no runner survives a restart, so a job row still `queued`/`running` belongs to a
   * dead process. Must run before the server accepts requests (single instance per DB).
   */
  async failOrphaned(): Promise<number> {
    return this.store.failOrphaned();
  }

  /** Wait for the queue to drain (useful in tests). */
  async onIdle(): Promise<void> {
    await this.queue.onIdle();
  }
}
