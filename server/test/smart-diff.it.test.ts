import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SmartDiff, SmartDiffResponse } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

/** GET /pulls/:id/smart-diff against a real Postgres. */
d('M3 smart-diff (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let repoId: string;
  let prId: string;
  const llm = new MockLLMProvider('openai');

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'sd-repo', fullName: 'acme/sd-repo', clonePath: '/tmp/c' })
      .returning();
    repoId = repo!.id;
    prId = await insertPr(workspaceId, 1);
    await pg.handle.db.insert(t.prFiles).values(
      ['src/a.ts', 'src/a.test.ts', 'pnpm-lock.yaml', 'docs/x.md'].map((path) => ({
        prId,
        path,
        additions: 2,
        deletions: 1,
      })),
    );
  });
  afterAll(async () => {
    await pg?.stop();
  });

  async function insertPr(ws: string, number: number): Promise<string> {
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId: ws,
        repoId,
        number,
        title: 'T',
        author: 'a',
        branch: 'f',
        base: 'main',
        headSha: 'sha-1',
      })
      .returning();
    return pr!.id;
  }

  async function insertReview(kind: 'review' | 'summary', createdAt: Date, lines: Array<[number, boolean?]>) {
    const [rev] = await pg.handle.db
      .insert(t.reviews)
      .values({ workspaceId, prId, agentId: null, kind, createdAt })
      .returning();
    if (lines.length === 0) return rev!.id;
    await pg.handle.db.insert(t.findings).values(
      lines.map(([line, dismissed]) => ({
        reviewId: rev!.id,
        file: 'src/a.ts',
        startLine: line,
        endLine: line,
        severity: 'WARNING',
        category: 'bug',
        title: 'x',
        rationale: 'y',
        confidence: 0.9,
        dismissedAt: dismissed ? new Date() : null,
      })),
    );
    return rev!.id;
  }

  async function makeApp() {
    return buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient(),
        github: new MockGitHubClient(),
        llm: { openai: llm, openrouter: llm, anthropic: llm },
      },
    });
  }
  const get = async (id: string) => (await makeApp()).inject({ method: 'GET', url: `/pulls/${id}/smart-diff` });
  const linesOf = (body: SmartDiff) => body.groups.flatMap((g) => g.files).find((f) => f.path === 'src/a.ts')!.finding_lines;

  it('before any review: 5 ordered groups, lock file in boilerplate, no finding lines', async () => {
    const res = await get(prId);
    expect(res.statusCode).toBe(200);
    const body = SmartDiff.parse(res.json());
    expect(body.groups.map((g) => g.role)).toEqual(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
    expect(body.groups[4]!.files.map((f) => f.path)).toEqual(['pnpm-lock.yaml']);
    expect(body.groups.flatMap((g) => g.files).every((f) => f.finding_lines.length === 0)).toBe(true);
    expect(body.split_suggestion.total_lines).toBe(12);
    expect(SmartDiffResponse.parse(res.json()).round_review_ids).toEqual([]);
  });

  it('uses only the newest review, ignores dismissed findings and summary reviews', async () => {
    await insertReview('review', new Date('2026-01-01T00:00:00Z'), [[1], [2]]);
    const newest = await insertReview('review', new Date('2026-01-02T00:00:00Z'), [[20], [10], [30, true]]);
    await insertReview('summary', new Date('2026-01-03T00:00:00Z'), [[99]]);
    const json = (await get(prId)).json();
    const body = SmartDiff.parse(json);
    expect(linesOf(body)).toEqual([10, 20]);
    // The round the client picks finding cards by — the same rule as finding_lines.
    expect(SmartDiffResponse.parse(json).round_review_ids).toEqual([newest]);
  });

  it('404 for unknown uuid and for another workspace; 422 for a non-uuid', async () => {
    expect((await get('00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other-sd' }).returning();
    const foreign = await insertPr(other!.id, 2);
    expect((await get(foreign)).statusCode).toBe(404);
    expect((await get('not-a-uuid')).statusCode).toBe(422);
  });

  it('never calls a model', () => {
    expect(llm.calls).toEqual([]);
  });
});
