# Spec review checklist

Used three times: by `spec-creator` as its self-check, by the user (or `implementation-planner`)
before planning, and as the brief for a cross-model review. Answer every line `yes` / `no` + where.

## A. Pre-planning gate (from L05)

1. Every AC describes **one** checkable thing.
2. The condition and the expected reaction of every AC are clear.
3. No two ACs contradict each other, the non-goals, an approved spec or a verified fact.
4. ACs describe behaviour, not implementation details.
5. Non-goals are explicit (at least one).
6. No `[NEEDS CLARIFICATION]` is left (required for `approved`).

## B. Completeness

7. All six categories were walked (Data & loading, Display & sorting, Interactions, State &
   persistence, Feedback, Edge cases); each is covered by an AC, a non-goal or an open question.
8. Every async action has an in-progress AC and a failure AC.
9. Every list / collection has empty, many (with a limit) and order.
10. Every input has a provenance tag; every `[new: LLM call]` has budget + failure ACs
    ([llm-feature.md](llm-feature.md)).
11. Every untrusted text source is listed under "Untrusted inputs".
12. UI features: loading / empty / error / partial states, keyboard and screen-reader access and
    message keys are covered (`ux-states-a11y` skill).
13. Every AC has a verification method; non-`test` methods have a reason.
14. Size: ≤ ~15 ACs and one shippable unit; otherwise a split was proposed.

## C. Traceability

15. AC-IDs are unique, never renumbered; removed ones struck through.
16. `Supersedes:` / `Related:` are filled where an older decision is touched.
17. Verified facts carry evidence (`path:line`, MCP call, researcher report).

## Cross-model review

For expensive or risky features, give the spec to a model of a different family as a staff
engineer. Give it **only** the spec file, `CLAUDE.md` and this checklist — not the conversation that
produced the spec. Ask for: failed checklist lines with the AC-ID, contradictions, missing failure
modes, and ACs that cannot be tested as written. Another model is not independent proof; it finds
different weak spots. For a small feature this gate is usually not worth its cost.
