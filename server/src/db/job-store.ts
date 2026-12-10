import { eq, inArray } from 'drizzle-orm';
import type { Db } from './client.js';
import * as t from './schema.js';
import type { JobStore } from '../platform/jobs.js';

/** Drizzle implementation of the JobRunner's persistence port (the `jobs` table). */
export class DrizzleJobStore implements JobStore {
  constructor(private db: Db) {}

  async create(workspaceId: string, kind: string, payload: unknown): Promise<string> {
    const [row] = await this.db
      .insert(t.jobs)
      .values({ workspaceId, kind, payload: payload as object, status: 'queued' })
      .returning({ id: t.jobs.id });
    return row!.id;
  }

  async markRunning(jobId: string): Promise<void> {
    await this.db.update(t.jobs).set({ status: 'running', startedAt: new Date() }).where(eq(t.jobs.id, jobId));
  }

  async setAttempts(jobId: string, attempts: number): Promise<void> {
    await this.db.update(t.jobs).set({ attempts }).where(eq(t.jobs.id, jobId));
  }

  async markDone(jobId: string): Promise<void> {
    await this.db.update(t.jobs).set({ status: 'done', finishedAt: new Date() }).where(eq(t.jobs.id, jobId));
  }

  async markFailed(jobId: string, error: string): Promise<void> {
    await this.db
      .update(t.jobs)
      .set({ status: 'failed', finishedAt: new Date(), error })
      .where(eq(t.jobs.id, jobId));
  }

  async failOrphaned(): Promise<number> {
    const rows = await this.db
      .update(t.jobs)
      .set({ status: 'failed', finishedAt: new Date(), error: 'orphaned_on_boot' })
      .where(inArray(t.jobs.status, ['queued', 'running']))
      .returning({ id: t.jobs.id });
    return rows.length;
  }
}
