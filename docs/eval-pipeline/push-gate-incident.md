# Push gate: caught-failure record (AC-45)

Status: reproduced locally (scratch state, no real `git push`). Replace with a real catch when one happens.

## Gate
`.claude/hooks/push-gate.sh` (PreToolUse/Bash): on a `git push` command runs the fixed
`cd server && pnpm verify:l06` and exits 2 when it fails. Self-test: `bash .claude/hooks/tests/push-gate.test.sh`.
Registration in `.claude/settings.json` (second Bash entry, timeout 600) is added by the main session.

## Reproduction (2026-12-13)
1. In `server/test/evals-scoring.test.ts` the AC-27 assertion `expect(llm.calls.length).toBe(0)` was changed to `toBe(1)` (scratch edit).
2. Hook input: `{"tool_input":{"command":"git push origin feat/eval-pipeline"}}`.
3. Hook output (exit 2):
```
verify:l06 failed - push blocked. Fix the failing tests, then push again.
   × AC-27: scoring is deterministic and makes no LLM call > ... the LLM spy sees 0 calls
     → expected +0 to be 1 // Object.is equality
 FAIL  test/evals-scoring.test.ts > AC-27: ...
AssertionError: expected +0 to be 1 // Object.is equality
```
4. Fix: assertion restored to `toBe(0)`; `pnpm verify:l06` green (67 tests); working tree clean for that file.

## TODO (user)
When the real gate (after settings.json registration) first blocks a real push, add the command, output and fix here.
