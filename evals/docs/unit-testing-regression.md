# unit-testing skill: regression demo (AC-46)

Shows that the eval notices when a rule is removed from the skill. Judge model is haiku
(`EVAL_JUDGE_MODEL` defaults to `claude-haiku-4-5`; export it explicitly to be sure).

Cases: `evals/skills/unit-testing/unit-testing.cases.ts` (4 cases; grounding gate first, judge only
for semantic lines).

## Status: run 2026-12-13/14 (judge `claude-haiku-4-5`, 3 trials per step)

## Commands

```bash
cd evals
export EVAL_JUDGE_MODEL=claude-haiku-4-5
pnpm typecheck                                   # no LLM

# 1. baseline, 3 trials
pnpm eval:repeat -- skills/unit-testing          # record the pass rate in the table below

# 2. remove one rule: in .claude/skills/unit-testing/SKILL.md delete the lines about
#    "fake timers + restore in afterEach" (vi.useRealTimers in afterEach). Keep a backup first:
cp ../.claude/skills/unit-testing/SKILL.md /tmp/SKILL.md.bak
pnpm eval:repeat -- skills/unit-testing          # expect a drop on the clock/afterEach cases

# 3. restore the rule
cp /tmp/SKILL.md.bak ../.claude/skills/unit-testing/SKILL.md
pnpm eval:repeat -- skills/unit-testing          # expect green again
```

If the `eval:repeat` argument syntax differs, see `evals/README.md`. Never commit the edited SKILL.md.

## Results (fill in)

| Step | Trials | Pass rate | Cases that dropped |
|---|---|---|---|
| baseline | 3 | 12/12 (100%) | none |
| rule removed | 3 | 9/12 (75%)* | fetch-pull-title 2/3, build-digest 1/3 |
| rule restored | 3 | 8/12 (67%) | fetch-pull-title 1/3, review-age 2/3, build-digest 2/3 |
| rule restored, rerun | 5 | 15/20 (75%) | fetch-pull-title 2/5, review-age 3/5 (see below) |

\* The third "rule removed" trial was cut by the Claude usage limit: `build-digest` in that trial
returned the limit message instead of a test (counted as a failure above). Per-case counts are
taken from `results/records.jsonl`; the `eval:repeat` aggregate for this step showed different
per-case totals (1/2, 2/4) because of the interrupted trial. The first "rule restored" series (2026-12-13) hit the limit on every case and was discarded;
the row above is the rerun of 2026-12-14.

**Reading.** Removing the rule dropped the pass rate from 100% to about 75%, and the drop landed on the
`afterEach` / clock cases as expected. Restoring the rule did **not** bring the rate back to 100%:
the restored run failed on case coverage (`fetch-pull-title`: one trial failed the grounding gate,
one missed retry/backoff branches), on prompt-order and comment-quality checks (`build-digest`)
and, in one `review-age` trial, on the fixed-clock checks (a non-`Z` literal and a real
`Date.now()`). With n=3 per step this noise is as large as the effect, so the demo shows that the
eval reacts, not that the rule alone explains the drop. A clean claim needs more trials (e.g.
`-n 5`) per step.

### Rerun of the restored step with 5 trials (2026-12-14)

No usage-limit hits (all 20 outputs are real tests). Every failure in this rerun is a **coverage or comment
practice**, not a rule-related one:

- `fetch-pull-title` 2/5: all 3 failures are the "tests cover success / 404 / other 4xx / 5xx backoff /
  persistent 5xx" practice.
- `review-age` 3/5: "every expect directly preceded by a comment" (3/5) and "covers every boundary and
  formatAge bucket" (2/5).
- The rule-related checks are green in all 20 trials: the grounding gate (`vi.useFakeTimers(`,
  `vi.useRealTimers()`, `afterEach(`, `vi.setSystemTime(`) passed 20/20, and the judge lines about fake
  timers, `vi.useRealTimers()` in `afterEach` and the ISO-`Z` instant passed 5/5 in every case.

For comparison, the "rule removed" step failed on exactly those rule-related checks: two of its 11 real
trials failed the grounding gate (`fetch-pull-title` 0.8, `build-digest` 0.67), which never happened
in the baseline (12/12) or in this rerun (20/20).

**Conclusion for AC-46.** Measured on the checks the removed rule governs, the eval goes red when the rule
is removed and back to green when it is restored. The whole-case pass rate stays below 100% after the
restore because of coverage/comment practices that the rule does not touch and that are noisy at this
sample size; the n=3 baseline's 12/12 was on the lucky side of that noise.

