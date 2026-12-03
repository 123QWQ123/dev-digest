# `@devdigest/reviewer-core` — the review engine

Pure review logic: **diff → prompt → LLM → grounded findings**. No database,
GitHub, or filesystem; the only side effect is an LLM call through an **injected**
`LLMProvider`, which is what makes it mock-testable.

In the starter the **server** (`@devdigest/api`) is its only consumer — for local
reviews in the studio. (The CI runner that runs the same engine in GitHub Actions
is added back in the Export-to-CI milestone, M6.) The server wires it via a tsconfig
path alias (`@devdigest/reviewer-core` → `../reviewer-core/src`) and consumes the
TypeScript **source** directly (tsx in dev, vitest in tests). The package never
emits JS — its `build` is a type-check.

## Pipeline

```mermaid
flowchart LR
  IN["inputs<br/>diff · system prompt · repo map"] --> PROMPT["assemblePrompt()<br/>prompt.ts"]
  PROMPT --> WRAP["wrapUntrusted() + INJECTION_GUARD<br/>fence untrusted content vs prompt injection"]
  WRAP --> LLM["LLMProvider (injected)<br/>llm/openrouter.ts"]
  LLM --> STRUCT["structured output<br/>llm/structured.ts<br/>Zod → JSON Schema · parse-with-repair"]
  STRUCT --> GROUND["groundFindings()<br/>grounding.ts<br/>mechanical citation gate vs the diff"]
  GROUND --> OUT["Review<br/>verdict · score · grounded findings"]
```

The grounding step is the mandatory gate: a finding that doesn't cite a real line
in the diff is dropped, so the engine can't hallucinate locations. The score is
recomputed deterministically from the **surviving** findings, not trusted from the
model. `review/run.ts` orchestrates the run (single-pass by default).

The engine also accepts optional prompt slots the **later milestones** start
feeding it — `skills` (M2), `memory` (M7), `specs` (M5), `callers` — plus a
`reduce()`/map-reduce path and a `toReview()` CI payload helper used from M6.
In the starter the server passes only the diff, system prompt, and repo map; the
extra slots are omitted, so `assemblePrompt` simply leaves those sections out.

## Intent (M3)

The engine accepts an optional derived `intent` (`ReviewIntent`: summary,
in/out-of-scope lists, confidence). Behaviour is specified in
[`specs/m3-intent-prompt.md`](./specs/m3-intent-prompt.md).

- **Prompt slot.** `assemblePrompt` renders `## PR intent (derived, untrusted)`
  right after the PR description: a trusted instruction to set `scope` per
  finding, then the intent wrapped in `<untrusted>`. No `intent` → no section and
  the prompt is unchanged. `INJECTION_GUARD` is unchanged.
- **`src/intent/` building blocks** (pure, no I/O): `buildIntentPrompt` /
  `INTENT_SYSTEM_PROMPT` (classifier messages), `IntentResult` schema and
  `clampIntent` (length limits applied after the call), `diffOutline` (file
  paths, +/- counts and hunk headers, never hunk bodies), `computeConfidence` /
  `finalConfidence` (deterministic confidence; the model can only lower it).
- **`Finding.scope`** is `in` / `out` / `null`.
- **`applyScopeFilter`** (`review/scope.ts`) runs after grounding. It drops only
  `out` findings that are WARNING or SUGGESTION and not category `security` or
  `bug`; CRITICAL and security/bug are always kept. If every `out` finding would
  vanish, the single most serious one is kept as a signal. Intent with `low`
  confidence → labels kept, nothing dropped; no intent → every `scope` is forced
  to `null`. Dropped findings are added to `dropped` (reason `out_of_scope`) and
  counted in `outOfScopeDropped`.
- **Score** is recomputed from the findings that survive grounding **and** the
  scope filter.
- **`requireParameters`** (on the structured request): `OpenRouterProvider` then
  sends `provider.require_parameters: true`, so only endpoints that honour strict
  `json_schema` are used. The intent call opts in.

## Public API

Exported from `src/index.ts`: `assemblePrompt` / `wrapUntrusted` (prompt),
`parseUnifiedDiff` (raw `git diff` → `UnifiedDiff`; used by the server's git adapter, mocks and diff
loader), `groundFindings` / `groundingSummary` (grounding), `toJsonSchema` / `extractJson`
/ `parseWithRepair` (structured output), plus the `run` entrypoint and
`reduce`. Contracts (`Review`, `Finding`, `Verdict`, …) come from
`@devdigest/shared`.

## Testing

`npm test` (vitest) — hermetic units with a stubbed `LLMProvider`: prompt
assembly, the grounding gate, `toReview` selection, and a full `run`. No keys,
no network. `npm run typecheck` doubles as the build. See
[`../TESTING.md`](../TESTING.md).
