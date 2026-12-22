# Insights — evals (harness eval lab)
<!-- Maintained by the engineering-insights skill. Append-only: add bullets to the
     matching section, never edit or delete. Entry format:
     - YYYY-MM-DD · <specific lesson> — <why / fix> (`path:line`)
     Human review monthly: delete entries made stale by upgrades or deleted code,
     resolve contradictions. Versioned in git — revert a bad wrap-up there. -->

## What Works
- 2026-12-15 · Cheap, stable eval runs without the Claude quota: `EVAL_BACKEND=openrouter EVAL_MODEL=anthropic/claude-haiku-5.5 EVAL_JUDGE_MODEL=google/gemini-3-flash-preview`, key read from `~/.devdigest/secrets.json` (`OPENROUTER_API_KEY`). Gave the AC-46 series 20/20 → 4/20 → 20/20 at 5 trials per step (`docs/unit-testing-regression.md:10`)

## What Doesn't Work
- 2026-12-15 · Judges on OpenRouter: `google/gemini-2.5-flash` now 404s, and a failed judge call records every case as failed (no verdict) — looks like a regression, is not. `gemini-3.1-flash-lite` gave false negatives (failed a file where all 14 `expect`s had their comment); `deepseek` v4 flash as model under test was too noisy (15–16/19). Check a few judge verdicts by hand before trusting a drop (`docs/unit-testing-regression.md:50`)
- 2026-12-15 · A regression demo needs a rule the model does NOT follow unprompted: removing the fixed-clock rule from `unit-testing` still scored 20/20 on Haiku 5.5. Pick a rule whose behaviour disappears without it (here: a comment above every assertion) (`docs/unit-testing-regression.md:83`)

## Tool & Library Notes
- 2026-12-15 · Claude Agent SDK `result` holds only the LAST assistant text block; a skill answer split across blocks was judged on its tail. Judge the joined text blocks, fall back to `result` only when they are blank — `assembleText` (`src/runtime/assemble-text.ts:7`, used at `src/runtime/run-claude.ts:163`)

## Recurring Errors & Fixes
- 2026-12-15 · `pnpm exec vitest run` (= `pnpm eval`) with no path runs the REAL skill/agent evals and spends the Claude quota; the lab's own unit tests are `pnpm exec vitest run src` (21 tests, <1 s). Usage-limit failures show up as outputs containing "You've hit your weekly limit" / "5-hour limit" — grep for both before reading a drop as a regression (`package.json:8`)
- 2026-12-22 · Every "ends with the line `Blocking: …`" practice failed in CI with evidence quoting "Return the JSON now." — the judge read its own trailing instruction as the last line of the output. Fence the judged text in tags and put no instruction after it inside the fence; when all cases of a suite fail at once, read the judge's evidence before blaming the artifact (`src/scoring/llm-judge.ts:50`)

## Session Notes
- 2026-12-15 · L06 AC-46 finished on OpenRouter (green 20/20, comment rule removed 4/20, restored 20/20); lab defaults moved to `claude-haiku-5-5`; judge reads every text block (`docs/unit-testing-regression.md`)
