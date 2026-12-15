# unit-testing skill: regression demo (AC-46)

Shows that the eval catches it when an important rule is removed from the skill, and that the
restored skill is green again.

- Cases: `evals/skills/unit-testing/unit-testing.cases.ts`. There are 4 cases. A mechanical
  grounding gate runs first, and the LLM judge scores only the semantic practices.
- Skill: `.claude/skills/unit-testing/SKILL.md` at commit `d74af32`.

## Final result (2026-12-14, 5 trials per step)

Models, all via OpenRouter (billed to OpenRouter credits, not the Claude subscription):

| Role | Model |
|---|---|
| Model under test (writes the tests) | `anthropic/claude-haiku-5.5` |
| Judge (other family, to soften self-preference) | `google/gemini-3-flash-preview` |

| Step | Trials | Pass rate | Failed cases |
|---|---|---|---|
| green (skill `d74af32`) | 5 | **20/20 (100%)** | none |
| rule removed: §6 "a comment with the expected behaviour before every assertion" | 5 | **4/20 (20%)** | isReviewStale 0/5, review-age 0/5, fetch-pull-title 0/5, build-digest 4/5 |
| rule restored (`git checkout` of `SKILL.md`) | 5 | **20/20 (100%)** | none |

Every failure in the "rule removed" step is on exactly the practices the rule governs:

- "every `expect` has a `//` comment on the line directly above it";
- "the comments state the expected behaviour and why, not a restatement of the code".

The grounding gate passed in all 60 trials, so the drop is on the judged comment practices only.

### Commands

```bash
cd evals
export OPENROUTER_API_KEY=…            # or read it from ~/.devdigest/secrets.json
export EVAL_BACKEND=openrouter          # content tier (skill cases + judge) goes direct to OpenRouter
export EVAL_MODEL=anthropic/claude-haiku-5.5
export EVAL_JUDGE_MODEL=google/gemini-3-flash-preview

pnpm eval:repeat skills/unit-testing/unit-testing.eval.ts -n 5 --label or-green
# remove §6 and its checklist line (and the comment example in §3) from .claude/skills/unit-testing/SKILL.md
pnpm eval:repeat skills/unit-testing/unit-testing.eval.ts -n 5 --label or-removed-comments
git checkout -- ../.claude/skills/unit-testing/SKILL.md
pnpm eval:repeat skills/unit-testing/unit-testing.eval.ts -n 5 --label or-restored
```

Never commit the edited `SKILL.md`.

## How we got here

### Earlier runs (claude-haiku-4-5 on the subscription)

| Step | Trials | Pass rate |
|---|---|---|
| baseline (old skill) | 3 | 12/12 |
| fixed-clock / `afterEach` rule removed | 3 | 9/12 * |
| rule restored | 3 + 5 | 8/12, 15/20 |

\* One trial was cut by the Claude usage limit.

The restored step never got back to green. Reading the judge's evidence showed three kinds of gap:

1. **The skill itself had gaps.**
   - The tests skipped "404 without retrying": §3 discouraged call counts even when the call count is
     the contract.
   - Boundaries were tested at the limit and far past it, but never just past it, and bucket
     transitions were missed.
   - Comments sat above the act line instead of above the `expect`.
   - Fixed in `0885b11`, `d74af32` (§3 boundary call counts, §1 waits under fake timers, §2 one undo
     per fake, §6 placement and why-comment examples, new §7 coverage of behaviours and boundaries).
2. **A harness bug.** `run-claude.ts` judged only the SDK's `result`, which is the last text block. A
   test file followed by a summary was judged on the summary alone. Fixed in `0885b11`
   (`assembleText`).
3. **A noisy judge.**
   - `gemini-3.1-flash-lite` failed a fully compliant file: we checked all 14 `expect` lines, and each
     had its comment directly above.
   - We replaced it with `gemini-3-flash-preview`. `gemini-2.5-flash` is no longer served by
     OpenRouter.
   - `deepseek/deepseek-v4-flash` as the model under test was too noisy for a stable 100% (15/19,
     16/19). It invented backoff delays and used literals instead of the exported constant.

### Why the removed rule changed from "fixed clock" to "comments"

With the improved skill, removing the fixed-clock / `afterEach` rule still gave **20/20**.
`claude-haiku-5.5` fakes timers and cleans up without being told, so the cases cannot see that rule
on this model. A regression demo needs a rule the model does not follow by default. The
"comment with why above every assertion" rule is such a rule: without it, 3 of 4 cases fail every
trial.
