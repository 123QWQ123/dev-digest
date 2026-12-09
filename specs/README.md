# specs — feature specs (SDD)

Feature specifications for spec-driven development: WHAT a feature does and WHY, written by the
`spec-creator` agent and approved by a human before planning. One file per feature,
`<YYYY-MM-DD>-<feature-slug>.md` (creation date + feature name, like `docs/plans/`), with `Spec ID: SPEC-NN` (numbered across the repo) and
`Status: draft | approved | implemented` in the header. Specs are written in English, EARS
keywords included (WHEN / WHILE / IF…THEN / WHERE + `shall`). Designs a spec is based on live in
`docs/designs/<YYYY-MM-DD>-<feature>/`. The template and the EARS rules live in
[`.claude/agents/spec-creator.md`](../.claude/agents/spec-creator.md).

Long-lived architecture and contracts live in `docs/` and `<pkg>/docs/`; plans in `docs/plans/`.
The older per-package specs in `<pkg>/specs/` stay as context for features built before SDD.

## Specs

<!-- spec-creator adds one line per spec: - [SPEC-NN <title>](./<file>.md) — <status> -->
