# unit-testing skill: regression demo (AC-46)

Shows that the eval notices when a rule is removed from the skill. Judge model is haiku
(`EVAL_JUDGE_MODEL` defaults to `claude-haiku-4-5`; export it explicitly to be sure).

Cases: `evals/skills/unit-testing/unit-testing.cases.ts` (4 cases; grounding gate first, judge only
for semantic lines).

## Status: PENDING, to be run by the user (paid LLM calls were not run by the implementer)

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
| baseline | 3 | | |
| rule removed | 3 | | |
| rule restored | 3 | | |
