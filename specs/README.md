# specs — feature specs (SDD)

Feature specifications for spec-driven development: WHAT a feature does and WHY, written by the
`spec-creator` agent and approved by a human before planning. One file per feature,
`<YYYY-MM-DD>-<feature-slug>.md` (creation date + feature name, like `docs/plans/`), with `Spec ID: SPEC-NN` (numbered across the repo) and
`Status: draft | approved | implemented` in the header. Specs are written in English, EARS
keywords included (WHEN / WHILE / IF…THEN / WHERE + `shall`). Designs a spec is based on live in
`docs/designs/<YYYY-MM-DD>-<feature>/`. The standard — when a spec is needed, the template, EARS rules,
verification methods, update rules and the review checklist — is the
[`sdd-spec`](../.claude/skills/sdd-spec/SKILL.md) skill; the agent is
[`.claude/agents/spec-creator.md`](../.claude/agents/spec-creator.md). Longer research for a spec may
sit next to it as `<same-name>.research.md`.

Long-lived architecture and contracts live in `docs/` and `<pkg>/docs/`; plans in `docs/plans/`.
The older per-package specs in `<pkg>/specs/` stay as context for features built before SDD.

## Specs

<!-- spec-creator adds one line per spec: - [SPEC-NN <title>](./<file>.md) — <status> -->
- [SPEC-01 Project Context](./2026-12-09-project-context.md) — implemented
- [SPEC-02 Onboarding Generator — generator + API](./2026-12-09-onboarding-generator.md) — draft
- [SPEC-03 Onboarding Tour page](./2026-12-09-onboarding-tour-page.md) — draft
- [SPEC-04 PR Brief (PR Why + Risk Brief)](./2026-12-09-pr-brief.md) — implemented
- [SPEC-05 Project Context reader + docs resync](./2026-12-10-project-context-reader.md) — approved
- [SPEC-06 Eval Pipeline (L06)](./eval-pipeline.md) — implemented (rev 2: single-case run, 2026-12-15)
- [SPEC-07 Skill Evals (Evals tab on the Skills page)](./2026-12-15-skill-evals.md) — implemented
- [SPEC-08 Multi-Agent Review (L07, worktree A)](./2026-12-16-multi-agent-review.md) — approved
- [SPEC-09 Export to CI (L07 feature B)](./2026-12-16-export-to-ci.md) — approved
- [SPEC-10 Agent Performance and usage stats (L08 bonus)](./2026-12-24-agent-performance.md) — approved
