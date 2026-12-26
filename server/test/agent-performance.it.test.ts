import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import { AgentStatsRepository } from '../src/modules/agents/repository/stats.repo.js';

/**
 * SPEC-10 usage stats against a real Postgres. Every run is inserted hours away from the
 * period borders (the borders themselves are covered in agent-stats-domain.test.ts). Each
 * scenario has its own workspace, except the HTTP ones, which use the default workspace the
 * no-auth provider resolves.
 */
const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

d('SPEC-10 agent performance (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;

  beforeAll(async () => {
    pg = await startPg();
    ({ workspaceId } = await seed(pg.handle.db));
  });
  afterAll(async () => {
    await pg?.stop();
  });

  const db = () => pg.handle.db;

  async function addWorkspace(name: string): Promise<string> {
    const [row] = await db().insert(t.workspaces).values({ name }).returning();
    return row!.id;
  }

  async function addAgent(ws: string, name: string, model = 'm-current'): Promise<string> {
    const [row] = await db()
      .insert(t.agents)
      .values({ workspaceId: ws, name, provider: 'openrouter', model, systemPrompt: 'p' })
      .returning();
    return row!.id;
  }

  type RunValues = Partial<typeof t.agentRuns.$inferInsert>;

  async function addRun(ws: string, agentId: string | null, over: RunValues = {}): Promise<string> {
    const [row] = await db()
      .insert(t.agentRuns)
      .values({
        workspaceId: ws,
        agentId,
        status: 'done',
        source: 'local',
        model: 'm1',
        costUsd: 0.1,
        durationMs: 1000,
        tokensIn: 100,
        tokensOut: 20,
        findingsCount: 0,
        ranAt: ago(2 * HOUR),
        ...over,
      })
      .returning();
    return row!.id;
  }

  interface CiValues {
    run?: RunValues;
    prNumber?: number;
    githubUrl?: string | null;
    severity?: { critical: number; warning: number; suggestion: number } | null;
  }

  /** A CI run as the import stores it: no PR id, no tokens, severity counts on `ci_runs`. */
  async function addCiRun(ws: string, agentId: string, over: CiValues = {}): Promise<string> {
    const runId = await addRun(ws, agentId, {
      source: 'ci',
      tokensIn: null,
      tokensOut: null,
      ...over.run,
    });
    await db()
      .insert(t.ciRuns)
      .values({
        agentRunId: runId,
        prNumber: over.prNumber ?? 7,
        githubUrl: over.githubUrl ?? null,
        critical: over.severity?.critical ?? null,
        warning: over.severity?.warning ?? null,
        suggestion: over.severity?.suggestion ?? null,
      });
    return runId;
  }

  async function addPull(ws: string, number: number): Promise<string> {
    const [repo] = await db()
      .insert(t.repos)
      .values({ workspaceId: ws, owner: 'o', name: `r${number}`, fullName: `o/r${number}` })
      .returning();
    const [pr] = await db()
      .insert(t.pullRequests)
      .values({
        workspaceId: ws,
        repoId: repo!.id,
        number,
        title: 'T',
        author: 'a',
        branch: 'b',
        base: 'main',
        headSha: 'sha',
      })
      .returning();
    return pr!.id;
  }

  async function addFindings(
    ws: string,
    prId: string,
    runId: string,
    items: Partial<typeof t.findings.$inferInsert>[],
  ): Promise<void> {
    const [review] = await db()
      .insert(t.reviews)
      .values({ workspaceId: ws, prId, runId, kind: 'review' })
      .returning();
    await db()
      .insert(t.findings)
      .values(
        items.map((item) => ({
          reviewId: review!.id,
          file: 'a.ts',
          startLine: 1,
          endLine: 1,
          severity: 'WARNING',
          category: 'bug',
          title: 'x',
          rationale: 'r',
          confidence: 0.9,
          ...item,
        })),
      );
  }

  describe('queries', () => {
    it('AC-4: counts done local and CI runs of one workspace only', async () => {
      const ws = await addWorkspace('queries');
      const other = await addWorkspace('queries-other');
      const agent = await addAgent(ws, 'Alpha');
      await addRun(ws, agent);
      await addCiRun(ws, agent, { run: { costUsd: 0.2 } });
      await addRun(ws, agent, { status: 'failed' });
      await addRun(ws, agent, { status: 'cancelled' });
      await addRun(other, await addAgent(other, 'Foreign'));

      const rows = await new AgentStatsRepository(db()).runUsage(ws, ago(DAY));
      // a CI run adds to runs and cost; failed, cancelled and foreign runs never appear
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ agentName: 'Alpha', runs: 2, localRuns: 1, knownCostRuns: 2 });
      // cost of the local and the CI run
      expect(rows[0]!.costSum).toBeCloseTo(0.3);
    });
  });

  describe('HTTP', () => {
    let app: Awaited<ReturnType<typeof buildApp>>;
    let prNumber = 1000;

    beforeAll(async () => {
      app = await buildApp({
        config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
        db: db(),
        overrides: {
          git: new MockGitClient({}),
          github: new MockGitHubClient(),
          llm: { openai: new MockLLMProvider('openai', {}) },
        },
      });
    });
    afterAll(async () => {
      await app?.close();
    });
    // The page sums the whole workspace, so each scenario starts without runs.
    beforeEach(async () => {
      await db().delete(t.agentRuns).where(eq(t.agentRuns.workspaceId, workspaceId));
    });

    const get = async (url: string) => (await app.inject({ method: 'GET', url })).json();
    const nextPull = () => addPull(workspaceId, ++prNumber);

    it('AC-1: a run 2 days old counts for 7, not for 1', async () => {
      const agent = await addAgent(workspaceId, 'period');
      await addRun(workspaceId, agent, { ranAt: ago(2 * DAY) });

      for (const [query, runs, days] of [['?period=1', 0, 1], ['?period=7', 1, 7], ['', 1, 30]] as const) {
        const page = await get(`/agents/performance${query}`);
        // AC-1: every number of the page follows the period (30 days without one)
        expect(page).toMatchObject({ period_days: days, summary: { runs } });
        const stats = await get(`/agents/${agent}/stats${query}`);
        // the agent tab counts the same runs
        expect(stats).toMatchObject({ period_days: days, runs });
        const history = await get(`/agents/${agent}/stats/runs${query}`);
        // and so does its run history
        expect(history.items).toHaveLength(runs);
      }
    });

    it('AC-3: period=2, empty, repeated → 422 validation_error', async () => {
      const agent = await addAgent(workspaceId, 'bad-period');
      const [skill] = await db()
        .insert(t.skills)
        .values({ workspaceId, name: 'bad-period', description: 'd', type: 'rubric', source: 'manual', body: 'b' })
        .returning();
      const urls = [
        '/agents/performance',
        `/agents/${agent}/stats`,
        `/agents/${agent}/stats/runs`,
        `/skills/${skill!.id}/stats`,
      ];
      for (const url of urls) {
        for (const query of ['period=2', 'period=', 'period=7&period=30']) {
          const res = await app.inject({ method: 'GET', url: `${url}?${query}` });
          // AC-3: only 1, 7 or 30, on every stats endpoint
          expect(res.statusCode, `${url}?${query}`).toBe(422);
          // the code of the API error shape
          expect(res.json().error.code).toBe('validation_error');
        }
      }
    });

    it('answers 404 for an unknown agent and for one of another workspace', async () => {
      const other = await addWorkspace('http-other');
      const foreign = await addAgent(other, 'Foreign');
      await addRun(other, foreign);
      for (const id of [foreign, '11111111-1111-4111-8111-111111111111']) {
        for (const url of [`/agents/${id}/stats`, `/agents/${id}/stats/runs`]) {
          const res = await app.inject({ method: 'GET', url });
          // an agent outside the workspace does not exist for the caller
          expect(res.statusCode).toBe(404);
        }
      }
      // and its runs are not on the page
      expect((await get('/agents/performance')).summary.runs).toBe(0);
    });

    it('AC-4: CI and local runs count on the page and agent stats; cards stay local-only', async () => {
      const agent = await addAgent(workspaceId, 'sources');
      await addRun(workspaceId, agent, { costUsd: 0.1, durationMs: 1000 });
      await addCiRun(workspaceId, agent, { run: { costUsd: 0.3, durationMs: 3000 } });

      const page = await get('/agents/performance');
      // AC-4: run count, cost and duration include the CI run
      expect(page.agents[0]).toMatchObject({ runs: 2, avg_latency_ms: 2000 });
      // total cost of both
      expect(page.summary.total_cost_usd).toBeCloseTo(0.4);
      const stats = await get(`/agents/${agent}/stats`);
      // the same numbers on the Stats tab
      expect(stats).toMatchObject({ runs: 2, avg_latency_ms: 2000 });
      // average over both runs
      expect(stats.avg_cost_usd).toBeCloseTo(0.2);
      const card = (await get('/agents')).find((a: { id: string }) => a.id === agent);
      // the card numbers (read by the SPEC-08 estimates) stay local-only
      expect(card.stats).toMatchObject({ runs: 1, avg_cost_usd: 0.1, avg_duration_ms: 1000 });
    });

    it('AC-4: a CI run without tokens or duration shows none and stays out of the average', async () => {
      const agent = await addAgent(workspaceId, 'no-duration');
      await addRun(workspaceId, agent, { durationMs: 1000, ranAt: ago(3 * HOUR) });
      await addCiRun(workspaceId, agent, { run: { durationMs: null } });
      // only the run with a duration is averaged
      expect((await get(`/agents/${agent}/stats`)).avg_latency_ms).toBe(1000);
      const [ci] = (await get(`/agents/${agent}/stats/runs`)).items;
      // "—" in the row
      expect(ci).toMatchObject({ source: 'ci', tokens: null });
    });

    it('AC-5: unknown cost left out, counted', async () => {
      const agent = await addAgent(workspaceId, 'unknown-cost');
      await addRun(workspaceId, agent, { costUsd: 0.2 });
      await addRun(workspaceId, agent, { costUsd: null });
      await addCiRun(workspaceId, agent, { run: { costUsd: null } });

      const page = await get('/agents/performance');
      // AC-5: the total is the known cost, the other runs are counted beside it
      expect(page.summary).toMatchObject({ total_cost_usd: 0.2, runs_without_cost: 2 });
      // the same per row
      expect(page.agents[0]).toMatchObject({ avg_cost_usd: 0.2, runs_without_cost: 2 });
      // and on the Stats tab
      expect(await get(`/agents/${agent}/stats`)).toMatchObject({
        total_cost_usd: 0.2,
        avg_cost_usd: 0.2,
        runs_without_cost: 2,
      });
    });

    it('AC-9: signed difference; null without a known previous cost', async () => {
      const agent = await addAgent(workspaceId, 'delta');
      await addRun(workspaceId, agent, { costUsd: 0.5 });
      // no run in the previous period
      expect((await get('/agents/performance?period=7')).summary.cost_delta_usd).toBeNull();
      await addRun(workspaceId, agent, { costUsd: null, ranAt: ago(10 * DAY) });
      // a previous run of unknown cost is not a known cost
      expect((await get('/agents/performance?period=7')).summary.cost_delta_usd).toBeNull();
      await addRun(workspaceId, agent, { costUsd: 0.8, ranAt: ago(10 * DAY) });
      // AC-9: 0.50 now minus 0.80 in the 7 days before
      expect((await get('/agents/performance?period=7')).summary.cost_delta_usd).toBeCloseTo(-0.3);
    });

    it('AC-10: only agents with a counted run', async () => {
      const ran = await addAgent(workspaceId, 'Ran', 'm-now');
      const failedOnly = await addAgent(workspaceId, 'Failed only');
      await addAgent(workspaceId, 'Never ran');
      await addRun(workspaceId, ran, { model: 'm1', costUsd: 0.1 });
      await addRun(workspaceId, ran, { model: 'm2', costUsd: 0.3 });
      await addRun(workspaceId, failedOnly, { status: 'failed' });
      await addRun(workspaceId, failedOnly, { status: 'cancelled' });

      const page = await get('/agents/performance');
      // AC-10: failed, cancelled and idle agents are not listed; two models stay one row
      expect(page.agents).toEqual([
        expect.objectContaining({ agent_name: 'Ran', runs: 2, model: 'm-now', provider: 'openrouter' }),
      ]);
      // AC-13: the split by model uses the model of the run
      expect(page.cost_by_model.map((s: { key: string }) => s.key)).toEqual(['m2', 'm1']);
      // and the split by agent has one part
      expect(page.cost_by_agent).toEqual([{ key: ran, label: 'Ran', value: expect.closeTo(0.4) }]);
    });

    it('AC-10: a renamed agent stays one row under the current name', async () => {
      const agent = await addAgent(workspaceId, 'Old name');
      await addRun(workspaceId, agent, { agentName: 'Old name' });
      await app.inject({ method: 'PUT', url: `/agents/${agent}`, payload: { name: 'New name' } });
      await addRun(workspaceId, agent, { agentName: 'New name' });
      // the name is read from the agent, not from the run
      expect((await get('/agents/performance')).agents).toEqual([
        expect.objectContaining({ agent_name: 'New name', runs: 2 }),
      ]);
    });

    it("AC-14: deleted agent's runs in deleted_agents, rows add up to the total", async () => {
      const kept = await addAgent(workspaceId, 'kept');
      const gone = await addAgent(workspaceId, 'gone');
      await addRun(workspaceId, kept);
      await addRun(workspaceId, gone, { costUsd: 0.2 });
      await addCiRun(workspaceId, gone, { run: { costUsd: 0.3 } });
      await app.inject({ method: 'DELETE', url: `/agents/${gone}` });

      const page = await get('/agents/performance');
      // AC-14: the deleted agent has no row of its own
      expect(page.agents.map((a: { agent_id: string }) => a.agent_id)).toEqual([kept]);
      // its runs are summed apart
      expect(page.deleted_agents).toMatchObject({ runs: 2, total_cost_usd: 0.5 });
      // rows + "Deleted agents" = total
      expect(page.summary.runs).toBe(3);
      // the split names the part by a null key
      expect(page.cost_by_agent[0]).toEqual({ key: null, label: '', value: 0.5 });
    });

    it('AC-27: local, CI and deleted-agent runs counted, points add up to total runs', async () => {
      const agent = await addAgent(workspaceId, 'line');
      await addRun(workspaceId, agent, { ranAt: ago(2 * HOUR) });
      await addCiRun(workspaceId, agent, { run: { ranAt: ago(10 * HOUR) } });
      await addRun(workspaceId, null, { ranAt: ago(22 * HOUR) });

      for (const [period, points] of [['1', 6], ['7', 7], ['30', 30]] as const) {
        const { summary } = await get(`/agents/performance?period=${period}`);
        // AC-27: equal intervals, empty ones included
        expect(summary.runs_over_time).toHaveLength(points);
        // the line and the total count the same runs
        expect(summary.runs_over_time.reduce((n: number, p: { runs: number }) => n + p.runs, 0)).toBe(3);
      }
      const day = (await get('/agents/performance?period=1')).summary.runs_over_time;
      // 22 h ago is in the oldest 4-hour interval, 10 h in the fourth, 2 h in the newest
      expect(day.map((p: { runs: number }) => p.runs)).toEqual([1, 0, 0, 1, 0, 1]);
    });

    it('AC-15: top 5, share of local runs, unlinked skill stays', async () => {
      const agent = await addAgent(workspaceId, 'skills');
      const runs = [
        await addRun(workspaceId, agent),
        await addRun(workspaceId, agent),
        await addRun(workspaceId, agent),
        await addRun(workspaceId, agent),
      ];
      await addCiRun(workspaceId, agent);
      const skill = async (name: string, usedBy: number) => {
        const [row] = await db()
          .insert(t.skills)
          .values({ workspaceId, name, description: 'd', type: 'rubric', source: 'manual', body: 'b' })
          .returning();
        await db()
          .insert(t.runSkills)
          .values(runs.slice(0, usedBy).map((runId) => ({ runId, skillId: row!.id, skillVersion: 1 })));
        return row!.id;
      };
      // none of these skills is linked to the agent: past runs keep them
      await skill('s-all', 4);
      await skill('s-b', 2);
      await skill('s-a', 2);
      await skill('s-three', 3);
      await skill('s-one', 1);
      await skill('s-six', 1);

      const top = (await get(`/agents/${agent}/stats`)).top_skills;
      // AC-15: 5 at most, high to low, share of the 4 local runs (the CI run records no skills)
      expect(top.map((s: { name: string; share: number }) => [s.name, s.share])).toEqual([
        ['s-all', 1],
        ['s-three', 0.75],
        ['s-a', 0.5],
        ['s-b', 0.5],
        ['s-one', 0.25],
      ]);
      await db().delete(t.skills).where(eq(t.skills.id, top[0].skill_id));
      // a deleted skill disappears
      expect((await get(`/agents/${agent}/stats`)).top_skills[0].name).toBe('s-three');
    });

    it('AC-16: severity over time adds the CI severity counts to local findings', async () => {
      const agent = await addAgent(workspaceId, 'severity');
      const run = await addRun(workspaceId, agent, { ranAt: ago(2 * HOUR) });
      await addFindings(workspaceId, await nextPull(), run, [{ severity: 'CRITICAL' }, {}]);
      await addCiRun(workspaceId, agent, {
        run: { ranAt: ago(10 * HOUR) },
        severity: { critical: 1, warning: 2, suggestion: 3 },
      });
      // a CI run without severity counts is a run and adds nothing
      await addCiRun(workspaceId, agent, { severity: null });

      const stats = await get(`/agents/${agent}/stats?period=1`);
      // all three runs are counted
      expect(stats.runs).toBe(3);
      // AC-16: 6 intervals of 4 hours, oldest first
      expect(
        stats.severity_buckets.map((b: Record<string, number>) => [b.CRITICAL, b.WARNING, b.SUGGESTION]),
      ).toEqual([[0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 2, 3], [0, 0, 0], [1, 1, 0]]);
      // the severity counts of CI runs are not findings of the other figures
      expect(stats.findings_total).toBe(2);
    });

    it('AC-17: local findings per category', async () => {
      const agent = await addAgent(workspaceId, 'categories');
      const run = await addRun(workspaceId, agent);
      await addFindings(workspaceId, await nextPull(), run, [
        { category: 'test' },
        { category: 'test', acceptedAt: new Date() },
        { category: 'bug', dismissedAt: new Date() },
      ]);
      await addCiRun(workspaceId, agent, { severity: { critical: 5, warning: 0, suggestion: 0 } });

      const stats = await get(`/agents/${agent}/stats`);
      // AC-17: high to low
      expect(stats.findings_by_category).toEqual([
        { category: 'test', count: 2 },
        { category: 'bug', count: 1 },
      ]);
      // accept rate over decided local findings; findings ÷ the one local run
      expect(stats).toMatchObject({ accept_rate: 0.5, pending: 1, avg_findings_per_run: 3 });
    });

    it('AC-18: 45 runs → 20 / 20 / 5, newest first, no duplicates with equal times', async () => {
      const agent = await addAgent(workspaceId, 'history');
      // groups of 5 runs share one timestamp, so pages split inside a group
      const times = Array.from({ length: 9 }, (_, i) => ago((i + 1) * HOUR));
      for (let i = 0; i < 45; i++) await addRun(workspaceId, agent, { ranAt: times[i % 9]! });
      await addRun(workspaceId, agent, { status: 'failed' });

      const pages: { items: { run_id: string; ran_at: string }[]; next_cursor: string | null }[] = [];
      let cursor = '';
      for (let i = 0; i < 3; i++) {
        pages.push(await get(`/agents/${agent}/stats/runs${cursor}`));
        cursor = `?cursor=${pages[i]!.next_cursor}`;
      }
      // AC-18: 20 at first and 20 more each time; the failed run is not counted
      expect(pages.map((p) => p.items.length)).toEqual([20, 20, 5]);
      // no further page after the last one
      expect(pages[2]!.next_cursor).toBeNull();
      const items = pages.flatMap((p) => p.items);
      // no run twice
      expect(new Set(items.map((r) => r.run_id)).size).toBe(45);
      // newest first
      expect(items.map((r) => r.ran_at)).toEqual(items.map((r) => r.ran_at).sort().reverse());

      const otherAgent = await addAgent(workspaceId, 'history-other');
      const foreign = await get(`/agents/${otherAgent}/stats/runs?cursor=${items[0]!.run_id}`);
      // a cursor of another agent gives an empty page
      expect(foreign).toEqual({ items: [], next_cursor: null });
    });

    it('AC-18: exactly 20 runs give no next page', async () => {
      const agent = await addAgent(workspaceId, 'history-20');
      for (let i = 0; i < 20; i++) await addRun(workspaceId, agent);
      const page = await get(`/agents/${agent}/stats/runs`);
      // one page holds them all
      expect([page.items.length, page.next_cursor]).toEqual([20, null]);
    });

    it('AC-20: history rows carry the PR and the GitHub link of a CI run', async () => {
      const agent = await addAgent(workspaceId, 'links');
      const prId = await nextPull();
      await addRun(workspaceId, agent, { prId, findingsCount: 3, costUsd: 0.1 });
      await addCiRun(workspaceId, agent, {
        run: { ranAt: ago(3 * HOUR) },
        prNumber: 42,
        githubUrl: 'https://github.com/o/r/actions/runs/1',
      });
      await addCiRun(workspaceId, agent, { run: { ranAt: ago(4 * HOUR) }, prNumber: 43 });

      const { items } = await get(`/agents/${agent}/stats/runs`);
      // a local run: PR of the studio, tokens in + out, no link
      expect(items[0]).toMatchObject({
        source: 'local',
        pr_id: prId,
        pr_number: prNumber,
        tokens: 120,
        cost_usd: 0.1,
        findings: 3,
        github_url: null,
      });
      // AC-20: a CI run keeps the link and PR number of the import
      expect(items[1]).toMatchObject({
        source: 'ci',
        pr_id: null,
        pr_number: 42,
        github_url: 'https://github.com/o/r/actions/runs/1',
      });
      // a CI run without a link offers none
      expect(items[2]).toMatchObject({ pr_number: 43, github_url: null });
    });
  });
});
