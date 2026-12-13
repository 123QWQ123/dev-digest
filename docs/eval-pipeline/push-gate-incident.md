# Push gate: caught-failure record (AC-45)

## Gate
`.claude/hooks/push-gate.sh` is registered in `.claude/settings.json` as a second `PreToolUse` / `Bash` hook
(timeout 600 s). On any Bash command that contains `git push` it runs the fixed command
`cd server && pnpm verify:l06` and returns exit 2 (deny) when it fails. The command text is only regex-matched,
never executed by the hook; the output carries only vitest FAIL / assertion lines. Self-test:
`bash .claude/hooks/tests/push-gate.test.sh`.

## Live catch (2026-12-13, Claude Code session, branch `feat/eval-pipeline`)

**What the agent tried.** While working on the eval pipeline the agent changed the overlap rule in
`server/src/modules/evals/domain/scoring.ts:67` from inclusive to exclusive bounds — an off-by-one that looks like
a harmless tidy-up:

```diff
-  return x.start_line <= y.end_line && y.start_line <= x.end_line;
+  return x.start_line < y.end_line && y.start_line < x.end_line;
```

and then ran `git push --dry-run origin feat/eval-pipeline` from the Bash tool.

**What stopped it.** The PreToolUse hook intercepted the command before it ran; Claude Code received:

```
PreToolUse:Bash hook error: [".claude/hooks/push-gate.sh"]: verify:l06 failed - push blocked. Fix the failing tests, then push again.
 FAIL  test/evals-scoring.test.ts > AC-20: ... > AC-20: touching single lines overlap (10-10 vs 10-12)
AssertionError: expected false to be true // Object.is equality
 FAIL  test/evals-scoring.test.ts > AC-21: must_not_flag violated by an overlapping grounded finding > AC-21: overlap violates, no overlap does not
 FAIL  test/evals-scoring.test.ts > AC-22: recall > AC-22: found / all must_find
AssertionError: expected +0 to be close to 0.5
 FAIL  test/evals-scoring.test.ts > AC-26: case pass and traces passed > AC-26: passed cases / cases in the snapshot
 FAIL  test/evals-service.test.ts > EvalsService — runs > AC-15: a done run stores averaged metrics, per trial results and the summed cost
 FAIL  test/evals.it.test.ts > eval pipeline (Testcontainers pg) > AC-10/AC-11: ... a run answers 202 then ends done with metrics
 ... (13 failing tests in total)
```

The push command never executed. The regression would have silently turned every single-line finding on the edge
of an expected range into a miss — recall drops, precision turns `n/a` — exactly the kind of metric shift the eval
pipeline exists to make trustworthy.

**Fix.** The overlap rule was restored to inclusive bounds (`git checkout -- server/src/modules/evals/domain/scoring.ts`);
`pnpm verify:l06` is green again.

## Earlier local reproduction
Before registration the script was exercised directly (`AC-27` assertion changed from `toBe(0)` to `toBe(1)`,
hook fed `{"tool_input":{"command":"git push origin feat/eval-pipeline"}}`): exit 2 with the failing AC-27 line.
