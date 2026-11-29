# Skills — control experiment (M2)

Goal: show that skills change what an agent finds. We run the same agent on the same PR twice:
once **without** skills and once **with** them. Then we check the prompt assembly in the run trace.

- **Part A** — Test Quality Reviewer on a test that covers only the happy path (manual, in the UI).
- **Part B** — API Contract Reviewer on a contract change (scripted, results recorded below).

# Part A — Test Quality Reviewer

Agent: **Test Quality Reviewer** (seeded). Its skills are `branch-coverage-gate`,
`corner-case-checklist`, `mock-discipline` (seeded) and `flaky-test-patterns` (added via import,
see `docs/skill-samples/README.md`).

## 1. The PR: a test that covers only the happy path

In any sandbox GitHub repo you can add to DevDigest, open a PR with these two files:

`src/discount.ts`
```ts
export function applyDiscount(total: number, code: string | undefined): number {
  if (total <= 0) throw new Error('total must be positive');
  if (!code) return total;
  if (code === 'VIP') return Math.round(total * 0.8 * 100) / 100;
  if (code.startsWith('PROMO-')) {
    const pct = Number(code.slice(6));
    if (!Number.isInteger(pct) || pct < 1 || pct > 50) return total;
    return Math.round(total * (1 - pct / 100) * 100) / 100;
  }
  return total;
}
```

`src/discount.test.ts`
```ts
import { describe, it, expect } from 'vitest';
import { applyDiscount } from './discount';

describe('applyDiscount', () => {
  it('applies the VIP discount', () => {
    expect(applyDiscount(100, 'VIP')).toBe(80);
  });
});
```

What the test misses:
- **Uncovered branches:** `total <= 0` throws; there is no code; there is a `PROMO-` code; there is an unknown code.
- **Edge cases:** `PROMO-0`, `PROMO-50` vs `PROMO-51` (off-by-one at the limit), `PROMO-abc`, `total = 0`.

## 2. Run without skills (baseline)

1. Go to **Agents → Test Quality Reviewer → Skills** and untick every skill.
   The header shows `0 of N enabled`.
2. Import the PR, open it and run **Test Quality Reviewer** only.
3. Expected: generic findings at best ("add more tests"). The specific uncovered branches and
   the `PROMO-50/51` boundary are usually **missed**.

## 3. Run with skills

1. Tick the skills again. Order: `branch-coverage-gate`, `corner-case-checklist`, `mock-discipline`,
   then `flaky-test-patterns`.
2. Re-run the agent on the same PR.
3. Expected:
   - WARNING findings that name the **uncovered branches**: the `total <= 0` throw, the no-code path,
     and the `PROMO-` path.
   - A **boundary** finding (`PROMO-50` / `PROMO-51` / non-integer percent), each citing `src/discount.ts`.

## 4. Check the trace

Open the run → **Trace → Prompt assembly**:
- **Skills / rules (dynamic)** is a separate block. It shows `### <skill-name>` sections in link order,
  the line `Skills: branch-coverage-gate v1, …` and its token count (`N tok`).
- The baseline run has **no** Skills block. Its `User / diff` token count is smaller by about the size
  of the Skills block.
- Untick one skill and re-run: that skill is gone from both the block and the `Skills:` line.

The same rule is covered by the automated test `server/test/skills.it.test.ts`
("a review renders only effective skills…"), which uses a stubbed LLM.

# Part B — API Contract Reviewer

Agent: **API Contract Reviewer** (seeded). Its skills, in link order: `breaking-change`,
`response-schema`, `semver-discipline`, `deprecation-policy`. Each pairs its rule with a ❌ bad / ✅ good
example (`src/db/seed-skills.ts`). The base prompt (`docs/agent-prompts/api-contract-reviewer.md`) names
the same four areas in one line each. The skills add the checklist, the severities and the house conventions.

## B1. The fixtures

`docs/experiments/api-contract/` holds two PR diffs for an `@acme/billing-api` package.

- **`breaking.diff`** is called a "small cleanup, patch release". It hides 9 contract breaks:
  1. enum value `void` removed from `InvoiceStatus` (and `overdue` added);
  2. response field `total_cents` → `totalCents` renamed in place;
  3. `due_date` made nullable;
  4. new **required** query param `customer_id` on `GET /invoices`;
  5. `limit` default changed **50 → 20** (silent behaviour change);
  6. `GET /invoices/:id` lost its response schema and now returns a raw DB row;
  7. `GET /invoices/:id/pdf` → `/document` with no deprecation window;
  8. released as **2.4.1 → 2.4.2** (patch);
  9. the CHANGELOG lists all of it under `Fixed`.
- **`safe.diff`** is the control. It makes the same kind of change done right:
  - `totalCents` is added next to a `@deprecated` `total_cents`;
  - optional `notes` and an optional `customer_id` filter are added;
  - it ships as 2.5.0 with `Added` / `Deprecated` changelog headings.

  The correct answer is **approve** with zero findings.

## B2. Run it

```sh
cd server
pnpm exec tsx scripts/skills-experiment.ts breaking 3   # 3 runs without skills, then 3 with
pnpm exec tsx scripts/skills-experiment.ts safe 2
```

The script runs the seeded prompt through the real engine (`reviewPullRequest`: prompt assembly,
grounding, score) against OpenRouter. It needs no DB and no GitHub. The model is the seeded
`deepseek/deepseek-v4-flash`; set `MODEL=` to try another. One run costs about $0.0002–0.0008.

To do it in the UI instead, push `breaking.diff` as a PR to a sandbox repo. Then follow the steps of
Part A with **Agents → API Contract Reviewer → Skills** (untick all, run, tick all, re-run).

## B3. Results (2026-11-29, deepseek/deepseek-v4-flash)

`breaking.diff`: 4 complete runs without skills, 5 with. Cells show how many runs caught each break.

| # | Break | Without skills | With skills |
|---|---|---|---|
| 1 | enum value removed | 4/4 | 4/5 |
| 2 | field renamed in place | 4/4 | 5/5 |
| 3 | field made nullable | 4/4 (1× only WARNING) | 5/5 CRITICAL |
| 4 | new required query param | 4/4 | 5/5 |
| 5 | **default `limit` 50 → 20** | **1/4** (WARNING) | **5/5** CRITICAL |
| 6 | response schema removed | 4/4 | 5/5 |
| 6a | …**and it leaks a raw DB row** | **0/4** | **5/5** |
| 7 | route renamed, no deprecation | 3/4 | 5/5 |
| 8 | breaking change shipped as patch | 4/4, but 3× only WARNING | 5/5 CRITICAL |
| 9 | **CHANGELOG says `Fixed`** | **0/4** | **3/5** |

- **What the skills changed:**
  - Three breaks the base prompt does not spell out were caught almost only with skills. These are the
    silent default change, the raw-row leak and the changelog heading, all taken from the skills' tables
    and ❌ examples.
  - Severity became consistent. Without skills, the model put the same semver violation at CRITICAL once
    and at WARNING 3 times; one partial run even said "should be minor, not patch". With skills, every
    unversioned break is CRITICAL, as `breaking-change` and `semver-discipline` say.
  - Findings name the rule they apply, e.g. "…without deprecation window", "silent behaviour change".
- **What they did not change:**
  - The obvious breaks (rename, removal, new required input) are found either way. A contract reviewer
    prompt alone already covers them.
  - Run-to-run variance remains: one run with skills missed the enum, and 2 of 5 missed the changelog.
- **Precision (`safe.diff`):** both arms approved with **0 findings** in 2/2 runs. The skills did not
  make the agent flag a correctly deprecated, minor-versioned change.
- **Cost:**
  - The Skills block adds about 1,760 input tokens (3,164 → 4,922).
  - The cost per run stays about $0.0002.

To see the same in the app's trace, open a run → **Trace → Prompt assembly** (see Part A, step 4). With
skills there is a `Skills / rules` block with `breaking-change v1, response-schema v1, …`. The baseline has none.

