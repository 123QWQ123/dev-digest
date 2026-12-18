import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { waitForPrRuns } from './helpers/runs.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockLLMProvider, MockEmbedder, MockGitClient, MockGitHubClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';
import { eq } from 'drizzle-orm';
import type { Review } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

/**
 * A unified diff touching src/config.ts (line 11 added) so grounding can keep a
 * finding on line 11 and drop one on line 999 / a non-existent file.
 */
const DIFF = `diff --git a/src/config.ts b/src/config.ts
--- a/src/config.ts
+++ b/src/config.ts
@@ -10,3 +10,4 @@
   port: 3000,
+  stripeKey: "sk_live_xxx",
   redisUrl: x,`;

/** A Review fixture: one valid finding (line 11), one hallucinated (line 999). */
const REVIEW_FIXTURE: Review = {
  verdict: 'request_changes',
  summary: 'Hardcoded Stripe secret introduced.',
  score: 42,
  findings: [
    {
      id: 'f-valid',
      severity: 'CRITICAL',
      category: 'security',
      title: 'Hardcoded Stripe secret key',
      file: 'src/config.ts',
      start_line: 11,
      end_line: 11,
      rationale: 'A live Stripe key is committed in source.',
      suggestion: 'Move the key to an environment variable.',
      confidence: 0.95,
      kind: 'finding',
      scope: null,
    },
    {
      id: 'f-halluc',
      severity: 'WARNING',
      category: 'bug',
      title: 'Phantom finding on a line not in the diff',
      file: 'src/config.ts',
      start_line: 999,
      end_line: 999,
      rationale: 'This line does not exist in the diff.',
      confidence: 0.5,
      kind: 'finding',
      scope: null,
    },
  ],
};

let repoSeq = 0;
async function setupRepoAndPr(db: PgFixture['handle']['db'], workspaceId: string) {
  const name = `payments-api-${repoSeq++}`;
  const [repo] = await db
    .insert(t.repos)
    .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}` })
    .returning();
  const [pr] = await db
    .insert(t.pullRequests)
    .values({
      workspaceId,
      repoId: repo!.id,
      number: 482,
      title: 'Add rate limiting',
      author: 'marisa.koch',
      branch: 'feat/rl',
      base: 'main',
      headSha: 'a1b2c3d4',
      additions: 1,
      deletions: 0,
      filesCount: 1,
      status: 'needs_review',
      body: 'Add rate limiting to the public API endpoints. Closes #471.',
    })
    .returning();
  // persist the patch so the reviewer can reconstruct a diff (MockGit also returns one)
  await db.insert(t.prFiles).values({
    prId: pr!.id,
    path: 'src/config.ts',
    additions: 1,
    deletions: 0,
    patch: '@@ -10,3 +10,4 @@\n   port: 3000,\n+  stripeKey: "sk_live_xxx",\n   redisUrl: x,',
  });
  return { repo: repo!, pr: pr! };
}

d('A2 reviews + agents (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  // review_intent defaults to openrouter: always override it (and GitHub) so a run never
  // reaches a real provider with a key from the developer's secrets file.
  const INTENT = {
    summary: 'Adds rate limiting',
    in_scope: ['rate limiter'],
    out_of_scope: ['logging cleanup'],
    confidence: 'high',
    confidence_note: 'ok',
  };

  function appWith(
    structured: unknown,
    provider: 'openai' | 'anthropic' = 'openai',
    intentLlm: MockLLMProvider = new MockLLMProvider('openai', { structuredBySchema: { Intent: INTENT } }),
  ) {
    return buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: {
        embedder: new MockEmbedder(),
        git: new MockGitClient({ diff: DIFF }),
        github: new MockGitHubClient(),
        llm: {
          [provider]: new MockLLMProvider(provider, { structured }),
          openrouter: intentLlm,
        },
      },
    });
  }

  it('agents CRUD', async () => {
    const app = await appWith(REVIEW_FIXTURE);

    const created = await app.inject({
      method: 'POST',
      url: '/agents',
      payload: {
        name: 'Test Reviewer',
        provider: 'openai',
        model: 'gpt-4.1',
        system_prompt: 'You are a reviewer.',
      },
    });
    expect(created.statusCode).toBe(201);
    const agent = created.json();
    expect(agent.version).toBe(1);

    const list = (await app.inject({ method: 'GET', url: '/agents' })).json();
    expect(list.some((a: { id: string }) => a.id === agent.id)).toBe(true);

    // a config change bumps version
    const updated = (
      await app.inject({
        method: 'PUT',
        url: `/agents/${agent.id}`,
        payload: { system_prompt: 'Updated prompt.' },
      })
    ).json();
    expect(updated.version).toBe(2);

    await app.close();
  });

  it('POST /pulls/:id/review: empty body → 400 invalid_run_request, wrong types → 422', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);

    const empty = await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review` });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe('invalid_run_request');

    const bad = await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { all: 'yes' } });
    expect(bad.statusCode).toBe(422);
    await app.close();
  });

  it('runs a review: map-reduce + grounding drops the hallucinated finding, keeps the valid one', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);

    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Sec', provider: 'openai', model: 'gpt-4.1', system_prompt: 'sec' },
      })
    ).json();

    const res = await app.inject({
      method: 'POST',
      url: `/pulls/${pr.id}/review`,
      payload: { agentId: agent.id },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.runs).toHaveLength(1);

    // runReview is fire-and-forget: wait for the background run, then read the
    // persisted reviews (the POST returns runIds, not the reviews themselves).
    await waitForPrRuns(pg.handle.db, pr.id, { expected: 1 });
    const reviews = (
      await app.inject({ method: 'GET', url: `/pulls/${pr.id}/reviews` })
    ).json();
    expect(reviews).toHaveLength(1);

    const review = reviews[0];
    expect(review.verdict).toBe('request_changes');
    // Score is derived from the GROUNDED findings, not the model's self-reported
    // 42: grounding keeps one CRITICAL (line 11) ⇒ 100 − 35 = 65.
    expect(review.score).toBe(65);
    // grounding kept only the valid finding (line 11), dropped the line-999 one
    expect(review.findings).toHaveLength(1);
    expect(review.findings[0].file).toBe('src/config.ts');
    expect(review.findings[0].start_line).toBe(11);

    // a run_traces document was written (single doc)
    const runId = body.runs[0].run_id;
    const trace = (await app.inject({ method: 'GET', url: `/runs/${runId}/trace` })).json();
    expect(trace.config.model).toBe('gpt-4.1');
    expect(trace.stats.grounding).toBe('1/2 passed');
    expect(trace.log.length).toBeGreaterThan(0);

    // agent_runs row populated for A5 to aggregate
    const [run] = await pg.handle.db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(run!.status).toBe('done');
    expect(run!.findingsCount).toBe(1);
    expect(run!.grounding).toBe('1/2 passed');

    // M1 — run cost: MockLLMProvider reports costUsd per call → persisted on the
    // run row, in the trace stats, and on the /runs summary.
    expect(run!.costUsd).toBeGreaterThan(0);
    expect(trace.stats.cost_usd).toBeCloseTo(run!.costUsd!);
    const runs = (await app.inject({ method: 'GET', url: `/pulls/${pr.id}/runs` })).json();
    expect(runs[0].cost_usd).toBeCloseTo(run!.costUsd!);

    await app.close();
  });

  it('dual-provider structured output: anthropic provider returns the same Review shape', async () => {
    const app = await appWith(REVIEW_FIXTURE, 'anthropic');
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Claude Rev', provider: 'anthropic', model: 'claude-x', system_prompt: 'rev' },
      })
    ).json();
    await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { agentId: agent.id } });
    await waitForPrRuns(pg.handle.db, pr.id, { expected: 1 });
    const reviews = (
      await app.inject({ method: 'GET', url: `/pulls/${pr.id}/reviews` })
    ).json();
    expect(reviews[0].findings).toHaveLength(1);
    expect(reviews[0].model).toBe('claude-x');
    await app.close();
  });

  it('finding actions: accept, dismiss', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'ActAgent', provider: 'openai', model: 'gpt-4.1', system_prompt: 's' },
      })
    ).json();
    await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { agentId: agent.id } });
    await waitForPrRuns(pg.handle.db, pr.id, { expected: 1 });
    const reviews = (
      await app.inject({ method: 'GET', url: `/pulls/${pr.id}/reviews` })
    ).json();
    const findingId = reviews[0].findings[0].id;

    const accepted = (
      await app.inject({ method: 'POST', url: `/findings/${findingId}/accept` })
    ).json();
    expect(accepted.finding.accepted_at).not.toBeNull();

    const dismissed = (
      await app.inject({ method: 'POST', url: `/findings/${findingId}/dismiss` })
    ).json();
    expect(dismissed.finding.dismissed_at).not.toBeNull();
    expect(dismissed.finding.accepted_at).toBeNull();

    await app.close();
  });

  it('Learn: records a draft memory once per finding, shows it on the multi-run and in the CI memory (SPEC-08 AC-35–38, SPEC-09 AC-8)', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { repo, pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'LearnAgent', provider: 'openai', model: 'gpt-4.1', system_prompt: 's' },
      })
    ).json();
    const started = (
      await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { agentIds: [agent.id] } })
    ).json();
    await waitForPrRuns(pg.handle.db, pr.id, { expected: 1 });
    const multiUrl = `/multi-agent-runs/${started.multi_run_id}`;
    const before = (await app.inject({ method: 'GET', url: multiUrl })).json();
    const finding = before.columns[0].findings[0];
    // Expected: a finding nobody learned yet carries no memory id.
    expect(finding.learned_memory_id ?? null).toBeNull();

    const first = await app.inject({ method: 'POST', url: `/findings/${finding.id}/learn` });
    const [user] = await pg.handle.db.select().from(t.users);
    // Expected (AC-35): 201 with a draft repo-scoped learning that points back at the finding.
    expect(first.statusCode).toBe(201);
    const mem = first.json().memory;
    expect(mem).toMatchObject({
      content: 'Hardcoded Stripe secret key\n\nA live Stripe key is committed in source.',
      scope: 'repo',
      repo_id: repo.id,
      kind: 'learning',
      status: 'draft',
      author: user!.name,
      origin: 'finding',
      origin_ref: finding.id,
    });
    const [row] = await pg.handle.db.select().from(t.memory).where(eq(t.memory.id, mem.id));
    // Expected: sources keep the run, agent, PR number and file:line.
    expect(row!.sources).toMatchObject({
      run_id: finding.run_id,
      agent_id: agent.id,
      pr_number: 482,
      location: 'src/config.ts:11',
    });

    const again = await app.inject({ method: 'POST', url: `/findings/${finding.id}/learn` });
    // Expected (AC-36): the same record with 200, no second row.
    expect(again.statusCode).toBe(200);
    expect(again.json().memory.id).toBe(mem.id);
    const rows = await pg.handle.db.select().from(t.memory).where(eq(t.memory.originRef, finding.id));
    expect(rows).toHaveLength(1);

    const missing = await app.inject({
      method: 'POST',
      url: '/findings/00000000-0000-0000-0000-000000000000/learn',
    });
    // Expected (AC-37): unknown finding → 404.
    expect(missing.statusCode).toBe(404);

    const after = (await app.inject({ method: 'GET', url: multiUrl })).json();
    // Expected (AC-38): the multi-run now reports the record on that finding.
    expect(after.columns[0].findings[0].learned_memory_id).toBe(mem.id);

    const { CiRepository } = await import('../src/modules/ci/repository.js');
    const ciRepo = new CiRepository(pg.handle.db);
    // Expected (SPEC-09 AC-8): the repo's draft record is exported; a revoked one is not.
    await pg.handle.db.insert(t.memory).values({
      workspaceId,
      repoId: repo.id,
      scope: 'repo',
      kind: 'learning',
      content: 'old',
      status: 'revoked',
    });
    const exported = await ciRepo.memoryForExport(workspaceId, repo.id);
    expect(exported.map((r) => r.id)).toEqual([mem.id]);

    await app.close();
  });

  it('SSE: /runs/:id/events streams events and completes', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'SseAgent', provider: 'openai', model: 'gpt-4.1', system_prompt: 's' },
      })
    ).json();
    // The run is synchronous; events are buffered on the bus. Subscribing after
    // the run still replays the buffer (replay-first semantics), then completes.
    const body = (
      await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { agentId: agent.id } })
    ).json();
    const runId = body.runs[0].run_id;

    const sse = await app.inject({ method: 'GET', url: `/runs/${runId}/events` });
    expect(sse.statusCode).toBe(200);
    expect(sse.headers['content-type']).toContain('text/event-stream');
    // The replay buffer should contain our log lines as SSE `data:` frames.
    expect(sse.payload).toContain('Starting review');
    expect(sse.payload).toContain('Citation grounding');
    // A finished run ends with an `end` frame, so the browser closes instead of reconnecting.
    expect(sse.payload).toContain('event: end');

    // Reconnect with the id of the 2nd event: the replay starts at seq 3 (missed events only).
    const resumed = await app.inject({
      method: 'GET',
      url: `/runs/${runId}/events`,
      headers: { 'last-event-id': '2' },
    });
    const ids = [...resumed.payload.matchAll(/^id: ?(\d+)$/gm)].map((m) => Number(m[1]));
    expect(ids.length).toBeGreaterThan(0);
    expect(Math.min(...ids)).toBe(3);
    expect(resumed.payload).toContain('event: end');
    await app.close();
  });

  it('run all enabled agents reviews with each enabled agent', async () => {
    const app = await appWith(REVIEW_FIXTURE);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const body = (
      await app.inject({ method: 'POST', url: `/pulls/${pr.id}/review`, payload: { all: true } })
    ).json();
    // seed has 2 enabled agents; we may have created more above in this PR's ws.
    expect(body.runs.length).toBeGreaterThanOrEqual(2);
    await app.close();
  });

  // ---- M3 intent layer ------------------------------------------------------

  const f = (id: string, over: Record<string, unknown>) => ({
    id,
    severity: 'WARNING',
    category: 'style',
    title: `T-${id}`,
    file: 'src/config.ts',
    start_line: 11,
    end_line: 11,
    rationale: 'r',
    confidence: 0.6,
    kind: 'finding',
    scope: 'in',
    ...over,
  });
  const SCOPED_REVIEW = {
    verdict: 'comment',
    summary: 's',
    score: 50,
    findings: [
      f('in', { scope: 'in', severity: 'SUGGESTION' }),
      f('out-w', { scope: 'out', severity: 'WARNING' }),
      f('out-c', { scope: 'out', severity: 'CRITICAL', category: 'perf' }),
    ],
  };

  async function runReviewOnce(app: Awaited<ReturnType<typeof appWith>>, prId: string, agentId: string) {
    const res = await app.inject({ method: 'POST', url: `/pulls/${prId}/review`, payload: { agentId } });
    const runId = res.json().runs[0].run_id as string;
    await waitForPrRuns(pg.handle.db, prId);
    return runId;
  }
  async function newAgent(app: Awaited<ReturnType<typeof appWith>>, name: string) {
    return (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name, provider: 'openai', model: 'gpt-4.1', system_prompt: 'sec' },
      })
    ).json() as { id: string };
  }

  it('intent: out-of-scope WARNING is dropped and counted, CRITICAL kept, scope + trace persisted', async () => {
    const app = await appWith(SCOPED_REVIEW);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = await newAgent(app, 'Scoped');
    const runId = await runReviewOnce(app, pr.id, agent.id);

    const [review] = (await app.inject({ method: 'GET', url: `/pulls/${pr.id}/reviews` })).json();
    expect(review.out_of_scope_dropped).toBe(1);
    expect(review.findings.map((x: { title: string }) => x.title).sort()).toEqual(['T-in', 'T-out-c']);
    expect(review.findings.find((x: { title: string }) => x.title === 'T-out-c').scope).toBe('out');

    const trace = (await app.inject({ method: 'GET', url: `/runs/${runId}/trace` })).json();
    expect(trace.dropped.filter((d: { reason: string }) => d.reason === 'out_of_scope')).toHaveLength(1);
    expect(trace.prompt_assembly.intent).toContain('PR intent (derived, untrusted)');
    expect(trace.prompt_tokens.intent).toBeGreaterThan(0);
    expect(trace.intent).toMatchObject({ cache: 'derived', confidence: 'high', head_sha: 'a1b2c3d4' });
    // refs/counts only: the PR body never reaches the trace log or the intent block
    expect(JSON.stringify([trace.log, trace.intent])).not.toContain('to the public API endpoints');
    await app.close();
  });

  it('intent: classifier failure → review still done, warning in the log, no intent in the trace', async () => {
    const failing = new MockLLMProvider('openai', {});
    failing.completeStructured = async () => {
      throw new Error('classifier down');
    };
    const app = await appWith(SCOPED_REVIEW, 'openai', failing);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = await newAgent(app, 'NoIntent');
    const runId = await runReviewOnce(app, pr.id, agent.id);

    const [run] = await pg.handle.db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(run!.status).toBe('done');
    const trace = (await app.inject({ method: 'GET', url: `/runs/${runId}/trace` })).json();
    expect(trace.intent ?? null).toBeNull();
    expect(trace.log.some((l: { msg: string }) => l.msg.includes('reviewing without intent'))).toBe(true);
    // no intent → nothing filtered, all three findings kept
    const [review] = (await app.inject({ method: 'GET', url: `/pulls/${pr.id}/reviews` })).json();
    expect(review.findings).toHaveLength(3);
    expect(review.out_of_scope_dropped).toBe(0);
    await app.close();
  });

  it('intent: a second review of the same head reuses it; a new head re-derives', async () => {
    const intentLlm = new MockLLMProvider('openai', { structuredBySchema: { Intent: INTENT } });
    const app = await appWith(SCOPED_REVIEW, 'openai', intentLlm);
    const { pr } = await setupRepoAndPr(pg.handle.db, workspaceId);
    const agent = await newAgent(app, 'Cache');
    const intentCalls = () => intentLlm.calls.filter((c) => c.method === 'completeStructured').length;

    await runReviewOnce(app, pr.id, agent.id);
    expect(intentCalls()).toBe(1);
    const second = await runReviewOnce(app, pr.id, agent.id);
    expect(intentCalls()).toBe(1);
    const trace = (await app.inject({ method: 'GET', url: `/runs/${second}/trace` })).json();
    expect(trace.intent.cache).toBe('hit');

    await pg.handle.db.update(t.pullRequests).set({ headSha: 'newhead99' }).where(eq(t.pullRequests.id, pr.id));
    await runReviewOnce(app, pr.id, agent.id);
    expect(intentCalls()).toBe(2);
    await app.close();
  });
});
