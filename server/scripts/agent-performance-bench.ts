/**
 * SPEC-10 performance measurement: `GET /agents/performance?period=30` with 10 000 runs and
 * 50 000 findings.
 *
 *   pnpm exec tsx scripts/agent-performance-bench.ts     (needs Docker)
 *
 * It starts its own Postgres container, writes only there and always stops it. It does not
 * read DATABASE_URL and does not load `.env` (dotenv is pointed at /dev/null before any
 * application module is imported, and the app gets an explicit config and database handle).
 */
import { randomUUID } from 'node:crypto';

process.env.DOTENV_CONFIG_PATH = '/dev/null';

const RUNS = 10_000;
const FINDINGS = 50_000;
const CI_EVERY = 20; // 5 % of the runs
const AGENTS = 6;
const MODELS = ['deepseek/deepseek-v4-flash', 'openai/gpt-4.1', 'anthropic/claude-haiku', 'z-ai/glm'];
const PULLS = 200;
const BATCH = 1000;
const MEASURED_CALLS = 10;
const SPREAD_MS = 29 * 24 * 60 * 60 * 1000;

const RATIONALE =
  'The handler reads the value from the request body and passes it to the query builder without ' +
  'checking its shape, so a caller can send an object where a string is expected. '.repeat(3);
const SUGGESTION =
  'Validate the body with a schema at the edge of the route and pass only the parsed value on. '.repeat(3);

async function main() {
  // Imported here, not at the top: these modules load dotenv when first imported.
  const { startPg } = await import('../test/helpers/pg.js');
  const { buildApp } = await import('../src/app.js');
  const { loadConfig } = await import('../src/platform/config.js');
  const { seed } = await import('../src/db/seed.js');
  const t = await import('../src/db/schema.js');
  const mocks = await import('../src/adapters/mocks.js');

  const pg = await startPg();
  try {
    const { db, sql } = pg.handle;
    const { workspaceId } = await seed(db);

    const inBatches = async <T>(rows: T[], insert: (batch: T[]) => Promise<unknown>) => {
      for (let i = 0; i < rows.length; i += BATCH) await insert(rows.slice(i, i + BATCH));
    };

    const agents = await db
      .insert(t.agents)
      .values(
        Array.from({ length: AGENTS }, (_, i) => ({
          workspaceId,
          name: `Bench agent ${i + 1}`,
          provider: 'openrouter' as const,
          model: MODELS[i % MODELS.length]!,
          systemPrompt: 'p',
        })),
      )
      .returning();
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'bench', name: 'bench', fullName: 'bench/bench' })
      .returning();
    const pulls = await db
      .insert(t.pullRequests)
      .values(
        Array.from({ length: PULLS }, (_, i) => ({
          workspaceId,
          repoId: repo!.id,
          number: i + 1,
          title: `Bench pull request ${i + 1}`,
          author: 'bench',
          branch: `b${i}`,
          base: 'main',
          headSha: 'sha',
        })),
      )
      .returning();

    const now = Date.now();
    const runs = Array.from({ length: RUNS }, (_, i) => {
      const ci = i % CI_EVERY === 0;
      return {
        id: randomUUID(),
        workspaceId,
        agentId: agents[i % agents.length]!.id,
        prId: ci ? null : pulls[i % pulls.length]!.id,
        source: ci ? ('ci' as const) : ('local' as const),
        status: 'done',
        provider: 'openrouter',
        model: MODELS[i % 7 === 0 ? (i + 1) % MODELS.length : i % MODELS.length]!,
        costUsd: i % 11 === 0 ? null : 0.002,
        durationMs: 20_000 + (i % 1000),
        tokensIn: ci ? null : 6000,
        tokensOut: ci ? null : 800,
        findingsCount: 5,
        score: 80,
        ranAt: new Date(now - Math.floor((i / RUNS) * SPREAD_MS) - 60_000),
      };
    });
    await inBatches(runs, (batch) => db.insert(t.agentRuns).values(batch));
    await inBatches(
      runs.filter((r) => r.source === 'ci'),
      (batch) =>
        db.insert(t.ciRuns).values(
          batch.map((r) => ({ agentRunId: r.id, prNumber: 1, critical: 1, warning: 2, suggestion: 3 })),
        ),
    );

    const reviews = runs
      .filter((r) => r.source === 'local')
      .map((r) => ({
        id: randomUUID(),
        workspaceId,
        prId: r.prId!,
        agentId: r.agentId,
        runId: r.id,
        kind: 'review' as const,
      }));
    await inBatches(reviews, (batch) => db.insert(t.reviews).values(batch));

    const findings = Array.from({ length: FINDINGS }, (_, i) => ({
      reviewId: reviews[i % reviews.length]!.id,
      file: `src/modules/feature-${i % 40}/service.ts`,
      startLine: 1 + (i % 300),
      endLine: 3 + (i % 300),
      severity: ['CRITICAL', 'WARNING', 'SUGGESTION'][i % 3]!,
      category: ['bug', 'security', 'perf', 'style', 'test'][i % 5]!,
      title: `Unvalidated input reaches the query builder (${i})`,
      rationale: RATIONALE,
      suggestion: SUGGESTION,
      confidence: 0.8,
      acceptedAt: i % 4 === 0 ? new Date(now) : null,
      dismissedAt: i % 4 === 1 ? new Date(now) : null,
    }));
    await inBatches(findings, (batch) => db.insert(t.findings).values(batch));
    await sql`ANALYZE`;

    const app = await buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      overrides: {
        secrets: new mocks.MockSecretsProvider(),
        git: new mocks.MockGitClient({}),
        github: new mocks.MockGitHubClient(),
      },
    });
    try {
      const call = async () => {
        const started = performance.now();
        const res = await app.inject({ method: 'GET', url: '/agents/performance?period=30' });
        const ms = performance.now() - started;
        if (res.statusCode !== 200) throw new Error(`HTTP ${res.statusCode}: ${res.body}`);
        return { ms, body: res.json() };
      };

      const warmUp = await call();
      const times: number[] = [];
      for (let i = 0; i < MEASURED_CALLS; i++) times.push((await call()).ms);
      const sorted = [...times].sort((a, b) => a - b);
      const middle = sorted.length / 2;
      const median = (sorted[middle - 1]! + sorted[middle]!) / 2;

      console.log(
        `data: ${warmUp.body.summary.runs} runs counted, ${findings.length} findings, ` +
          `${warmUp.body.agents.length} agents`,
      );
      console.log(`warm-up: ${warmUp.ms.toFixed(1)} ms`);
      console.log(`calls (ms): ${times.map((ms) => ms.toFixed(1)).join(', ')}`);
      console.log(`median: ${median.toFixed(1)} ms · maximum: ${sorted[sorted.length - 1]!.toFixed(1)} ms`);
    } finally {
      await app.close();
    }
  } finally {
    await pg.stop();
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
