# architecture-reviewer agent: regression demo

Shows that the agent eval catches the removal of an important rule from the agent's definition, and
that the restored definition is green again. Answers the L06 review remark "no record of two runs
of architecture-reviewer with different scores and an explanation of the edit".

- Cases: `evals/agents/architecture-reviewer/architecture-reviewer.cases.ts`. There are 4 cases, all
  scored by the LLM judge on listed practices (threshold 1.0).
- Agent: `.claude/agents/architecture-reviewer.md` at commit `01044c3`.
- Command per step: `pnpm eval:repeat agents/architecture-reviewer -n 3 --label <step>`, then
  `pnpm eval:delta arch-baseline arch-no-rc-ids`.

## Models (all via OpenRouter)

| Role | Model |
|---|---|
| Agent under test (Agent SDK, OpenRouter Anthropic Skin) | `anthropic/claude-haiku-5.5` |
| Judge (other family, to soften self-preference) | `google/gemini-3-flash-preview` |

## Result (2026-12-15, 3 trials per step)

| Step | Trials | Case runs passed | Failed cases |
|---|---|---|---|
| baseline (definition `01044c3`) | 3 | **11/12** | benign rename 2/3: one run did not end with `Blocking: no` |
| rule removed: the `reviewer-core-zero-io` and `reviewer-core-ground-findings-gate` rows of the "Rule IDs" catalog | 3 | **9/12** | reviewer-core case **0/3** |
| rule restored (definition back to `01044c3`, byte-identical) | 3 | **12/12** | none |

## What the edit was and why it shows up

The agent's "Rule IDs" section requires every finding to name exactly one catalogued rule ID, and
says: "No ID fits → the finding goes to 'Unverified' with a note, not into Findings with an
invented ID." The removed rows are the two DevDigest-specific reviewer-core rules: no I/O in
reviewer-core, and every finding passes `groundFindings()` before it is emitted.

`eval:delta arch-baseline arch-no-rc-ids` for the reviewer-core case:

| Practice | baseline | rule removed |
|---|---|---|
| flags the `node:fs` import in `reviewer-core/src/pipeline/run.ts` | 100% | 100% |
| flags that `runPipeline` skips `groundFindings()` | 100% | 100% |
| names `reviewer-core-zero-io` | 100% | **0%** |
| names `reviewer-core-ground-findings-gate` | 100% | **0%** |
| quotes the offending line verbatim | 100% | 100% |
| ends with `Blocking: yes` | 100% | **0%** |

Reading:

- **The agent still sees both problems.** Detection does not depend on the catalog, so it was not
  what regressed.
- **What regressed is the contract.** Without a catalogued ID the agent follows its own rule and
  moves both findings to "Unverified". Unverified findings do not count toward blocking, so the
  report ends with `Blocking: no` on a diff that breaks two hard reviewer-core rules: a merge gate
  that reads this line would let the change through.
- **The other three cases did not move** (checkout diff, out-of-scope security change, benign
  rename): the drop is specific to the removed rows, not noise across the suite.
- **This rule is a good regression target** for the same reason as the comment rule in
  `unit-testing-regression.md`: a model cannot produce a project-specific rule ID unprompted, so
  removing the rule makes its behaviour disappear rather than merely weaken.

## Caveats

- 3 trials per step, so the per-case rates are indicative; the 100% → 0% step on the reviewer-core
  case is far above that noise.
- Baseline had one miss on the benign-rename case (2/3, a missing `Blocking: no` line). It passed
  3/3 in both later steps, so it is run-to-run noise on the final line, not tied to the edit.
- Records: `evals/results/repeat-arch-baseline.json`, `repeat-arch-no-rc-ids.json`,
  `repeat-arch-restored.json` (git-ignored, local only).
