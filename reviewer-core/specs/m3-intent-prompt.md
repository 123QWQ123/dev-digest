# M3 — Intent prompt & scope filter (reviewer-core)

## Goal
Pure building blocks for the intent classifier and an intent-aware review: no I/O, the only side effect stays
the injected LLMProvider.

## Behaviour
- `src/intent/`: `IntentResult` (summary, in_scope[], out_of_scope[], confidence, confidence_note; no length
  constraints in the JSON schema), `clampIntent` (summary ≤300, ≤7 items × ≤200 chars), `buildIntentPrompt`
  (trusted system constant + existing `INJECTION_GUARD`; every source in `<untrusted>`), `diffOutline` (paths,
  +/-, hunk headers only), `computeConfidence` / `finalConfidence` (model can only lower).
- `assemblePrompt`: optional `intent` → `## PR intent (derived, untrusted)` right after `## PR description`,
  with a trusted line asking for `scope` per finding (scope never changes severity). Absent → prompt unchanged.
  `PromptAssembly.intent` and slot `intent` for token accounting.
- `Finding.scope`: `z.enum(['in','out']).nullable().catch(null)` — required in the JSON schema, tolerant in Zod.
- `reviewPullRequest`: optional `intent` (every chunk); after grounding: no intent → all scope null; confidence
  `low` → no filter; else `applyScopeFilter`. Score from final survivors; `dropped` includes `out_of_scope`;
  `outOfScopeDropped` count.
- `OpenRouterProvider`: `StructuredRequest.requireParameters` → `provider.require_parameters = true`.

## Decisions (discussed per AGENTS.md "do not touch without discussion")
- `INJECTION_GUARD` text unchanged (pinned by test).
- Grounding unchanged; scope filtering is a separate post-step; score recompute rule extended to "after
  grounding and scope filter".
- Low-confidence intent never drops findings.

## Acceptance criteria
- Tests: intent prompt wrapping, outline without bodies, confidence table, clamp, schema print/assert for
  `scope`, prompt identity without intent, guard pinned, filter table (CRITICAL / security / bug kept, single
  signal kept, low skip, no-intent null), map-reduce keeps scope, `require_parameters` body.

## Open questions
- Intent in the CI runner (later milestone).
