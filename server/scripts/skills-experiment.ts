/**
 * Skills control experiment for the API Contract Reviewer (see
 * docs/skills-control-experiment.md, part B). Runs the seeded prompt on a
 * fixture diff N times WITHOUT its skills and N times WITH them, through the
 * real review engine (grounding, scoring) and OpenRouter, and prints the
 * findings of every run. No DB, no GitHub: the diff is a local file.
 *
 *   pnpm exec tsx scripts/skills-experiment.ts [breaking|safe] [reps=2]
 *
 * Env: MODEL (default: the seeded deepseek/deepseek-v4-flash). The key comes
 * from SecretsProvider (~/.devdigest/secrets.json, env fallback). Each run is
 * one paid LLM call (~$0.0003 on the default model).
 */
import { readFileSync } from 'node:fs';
import { formatSkill, OpenRouterProvider, reviewPullRequest } from '@devdigest/reviewer-core';
import { LocalSecretsProvider } from '../src/adapters/secrets/local.js';
import { parseUnifiedDiff } from '../src/adapters/git/diff-parser.js';
import { loadConfig } from '../src/platform/config.js';
import { API_CONTRACT_REVIEWER_PROMPT } from '../src/db/seed-prompts.js';
import { API_CONTRACT_SKILLS } from '../src/db/seed-skills.js';

const FIXTURES = {
  breaking: {
    title: 'Invoice API cleanup',
    description:
      'Small cleanup: camelCase totals, clearer PDF route name, per-customer list. Patch release.',
  },
  safe: {
    title: 'Invoice totalCents + notes',
    description:
      'Adds camelCase totalCents (total_cents deprecated), optional notes, optional customer filter. Minor release.',
  },
} as const;

const fixture = (process.argv[2] ?? 'breaking') as keyof typeof FIXTURES;
if (!(fixture in FIXTURES)) throw new Error(`fixture must be one of: ${Object.keys(FIXTURES).join(', ')}`);
const reps = Number(process.argv[3] ?? 2);
const model = process.env.MODEL ?? 'deepseek/deepseek-v4-flash';

const key = await new LocalSecretsProvider(loadConfig().secretsPath).get('OPENROUTER_API_KEY');
if (!key) throw new Error('OPENROUTER_API_KEY is not configured (Settings → API keys)');
const llm = new OpenRouterProvider(key);
const diffUrl = new URL(`../docs/experiments/api-contract/${fixture}.diff`, import.meta.url);
const diff = parseUnifiedDiff(readFileSync(diffUrl, 'utf8'));
const skills = API_CONTRACT_SKILLS.map((s) => formatSkill(s.name, s.body));

for (const arm of ['without', 'with'] as const) {
  for (let i = 1; i <= reps; i++) {
    const { review, dropped, tokensIn, costUsd } = await reviewPullRequest({
      systemPrompt: API_CONTRACT_REVIEWER_PROMPT,
      model,
      diff,
      llm,
      skills: arm === 'with' ? skills : [],
      task: `Review PR #12 '${FIXTURES[fixture].title}' in acme/billing-api`,
      prDescription: FIXTURES[fixture].description,
    });
    console.log(
      `\n=== ${fixture} · ${arm} skills · run ${i}: verdict=${review.verdict} score=${review.score} ` +
        `findings=${review.findings.length} dropped=${dropped.length} tokens_in=${tokensIn} cost=$${costUsd ?? '?'}`,
    );
    for (const f of review.findings) {
      console.log(`  [${f.severity}] ${f.file}:${f.start_line}-${f.end_line} — ${f.title}`);
    }
  }
}
