# Feature spec template

Copy into `specs/<YYYY-MM-DD>-<feature-slug>.md`. Sections marked *optional* are dropped when they
add nothing; the rest are mandatory (a short spec keeps exactly those).

```markdown
# Spec: <feature name>   |   Spec ID: SPEC-NN   |   Status: draft
Supersedes: <link to the spec/section whose decision this replaces, or "—">
Related: <other specs, ADRs, docs/designs/<date>-<feature>/, or "—">

## Problem & why
<who has the problem, what goes away for them — 2–5 sentences>

## Goals / Non-goals
- Goal: ...
- Non-goal: ...            <!-- explicit limits: what we do NOT do, at least one -->

## User stories             <!-- optional: only if they clarify behaviour -->
- As a <user>, I can ...

## Acceptance criteria (EARS)
<!-- one pattern, one `shall`, one verification method per AC; IDs never renumbered -->
- **AC-1** (verify: test) WHEN <trigger>, the <observable part> shall <response>.
- **AC-2** (verify: inspection) The <system> shall <response>.
- ~~**AC-3**~~ removed in rev 2: <why>

## Edge cases
- <case> → <expected behaviour, or "covered by AC-n">

## Module interaction
<modules involved (client page → API route → server module → repo-intel / reviewer-core / LLM / DB),
existing vs new contracts, what happens when each dependency is slow or down>

```mermaid
flowchart LR
  ...
```

## Non-functional           <!-- only what is relevant, always with units -->
- Performance / cost: <e.g. model input ≤ 8 000 tokens, 1 LLM call per PR, p95 ≤ 3 s for the deterministic part>
- Security: ...
- Accessibility: ...
- Observability: ...

## Inputs (provenance)
- <input> — [reused: L03 intent] | [deterministic: repo-intel] | [new: 1 LLM call]

## Untrusted inputs
- <foreign text the feature reads (PR description, repo files, attached specs)> → passed as data in
  explicit delimiters, behind the injection guard, never able to override review policy

## Design review           <!-- optional: only when designs were given -->
- Source: ...
- <gap / corner case / UX proposal> → AC-n | non-goal | open question Qn | rejected (why)

## Verified facts
<!-- 3–7 facts the ACs depend on; full research goes elsewhere -->
| Fact | Evidence (`path:line` / MCP call / researcher report) |
|---|---|

## [NEEDS CLARIFICATION]
| # | Category | Question | Blocks |
|---|---|---|---|

## Revisions               <!-- optional: from the first change after approval -->
- rev 2 (<YYYY-MM-DD>): <what changed and why; ACs touched>
```

Verification methods: `test` (automated test, the default), `inspection` (read the code/config —
e.g. "no new dependency"), `demonstration` (run the app and observe, e.g. an e2e flow or a manual
screen check), `analysis` (measure — token budget, cost, timing). Prefer `test`; anything else needs
a reason the AC cannot be tested automatically.

Categories for the clarification table: Data & loading · Display & sorting · Interactions ·
State & persistence · Feedback · Edge cases (see the spec-creator agent).
