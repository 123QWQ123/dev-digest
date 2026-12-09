---
name: sdd-spec
description: DevDigest feature-spec standard for spec-driven development (SDD) — when a feature needs a spec at all (Plan-First vs full SDD scorecard), the spec template, EARS acceptance criteria with stable AC-IDs and a verification method, input provenance tags, size limits, how and when to update an existing spec, and the review checklist a spec must pass before planning. Use whenever you write, review, update, plan from, test from or verify against a spec in specs/ — even if the user only says "spec", "acceptance criteria", "AC", "EARS" or "requirements". Not for implementation plans (docs/plans/) or code.
---

# SDD feature spec

One source of truth for the four SDD roles: `spec-creator` writes a spec to this standard,
`implementation-planner` gates on it, `test-writer` derives tests from its ACs, `plan-verifier`
checks every AC. The spec answers WHAT and WHY; the plan answers HOW.

| Need | Read |
|---|---|
| The template to fill in | [template.md](template.md) |
| EARS patterns, AC rules, verification method | [ears.md](ears.md) |
| Bad → good AC rewrites from DevDigest | [examples.md](examples.md) |
| Features that call an LLM (most DevDigest features) | [llm-feature.md](llm-feature.md) |
| Pre-planning / cross-model review checklist | [review-checklist.md](review-checklist.md) |

## 1. Does this need a spec? (scorecard)

There is no universal threshold ("2 hours", "4 files"). Ask:

1. Will this behaviour live longer than one sprint?
2. Can the requirements be read in more than one way?
3. Will several people or agents work on it?
4. Is a mistake expensive to roll back?
5. Does correctness need more than one obvious test?
6. Will someone later need to know where a decision came from?

0–1 "yes" → no spec: a one-off spike or an obvious small change goes straight to implementation or
Plan mode (Claude Code `/plan`). 2–3 → a short spec (only the mandatory sections). 4–6 → full spec.
It is a heuristic, not a standard; say which answers you gave. Plan mode does not replace a spec:
a plan has no AC-IDs to verify against.

## 2. File, ID, status

- Path `specs/<YYYY-MM-DD>-<feature-slug>.md` (creation date, kebab-case). A revision keeps the file
  name. Index: `specs/README.md`.
- Header `Spec ID: SPEC-NN` — next free number from the index.
- Status `draft` → `approved` (user, only when no `[NEEDS CLARIFICATION]` is left) → `implemented`
  (main session, after `plan-verifier` reports every AC met, with the user's confirmation).
- Whole spec in English; EARS keywords WHEN / WHILE / IF…THEN / WHERE in capitals + `shall`.

## 3. Size

One spec = one feature or one coherent behaviour change. More than ~15 ACs, or two groups of ACs
that could ship independently → propose a split (two specs, the second may `Supersedes:` nothing
and link the first under "Related"). Keep "Verified facts" to the 3–7 facts the ACs depend on;
the full research goes to the final message or a `specs/<same-name>.research.md` companion.

## 4. When to change a spec

A spec changes when the **contract or observable behaviour** changes — never for HOW.

| Situation | Action |
|---|---|
| Code does not match a correct spec | fix the code; spec unchanged |
| The requirement itself is wrong | fix the spec first (Status → `draft`, re-approve), then the code |
| New behaviour appears | add ACs to the spec (new IDs), re-approve |
| A blocker during implementation forces a different decision | record the decision in the spec, add a `## Revisions` line, Status → `draft`, re-plan |
| A new spec replaces part of an older decision | new spec with `Supersedes: <link#section>`; the old one gets a note pointing to it |
| Only file layout / library / algorithm changes | plan only; spec unchanged |

AC-IDs are stable: never renumber; a removed AC stays struck through (`~~AC-4~~ removed in rev 2:
<why>`) and its number is never reused. A changed AC keeps its ID and gets a revision note.
No `spec-v2.md` copies — git keeps the history.

## 5. Provenance

Every input of the feature is tagged: `[reused: L0X <what>]` (an earlier feature already produces it),
`[deterministic: <source>]` (code computes it without an LLM), `[new: N LLM call(s)]` (a model call
this feature pays for). Untrusted text the feature reads is listed separately (template section
"Untrusted inputs").

## 6. Hand-offs

- `implementation-planner` refuses a spec that is not `approved`, has `[NEEDS CLARIFICATION]` or
  lacks AC-IDs, and maps every task to AC-IDs (traceability AC → task → test → commit).
- `test-writer` lists test cases per AC **before** reading the implementation; test names start
  with the AC-ID; the AC's verification method says whether a test is expected at all.
- `plan-verifier` marks an AC `met` only with implementation `path:line` + its verification.
