# Review rounds — state in the run file

`/run-plan` keeps its state in the **run file** `docs/plans/<plan-name>.run.md`, next to the plan, so
the plan stays the size the planner wrote and agents that read it do not re-read a growing log.
The main session creates it at R0 and edits `## Run state`, `## Review round N`, `## Follow-ups` and
`## Run summary`; implementers append only their `## Implementation log …` entries. The plan's own
`## Implementation log` stays empty in a `/run-plan` run (it is used when an implementer runs without
`/run-plan`).

## Run file template

```markdown
# Run: <plan title>
Plan: docs/plans/<plan-name>.md · Spec: specs/<file>.md

## Run state
(see below)

## Implementation log
<!-- group implementers append T<n> lines here -->

## Implementation log — fix round 1
<!-- added per fix round -->

## Review round 1
(see below)

## Follow-ups

## Run summary
```

## Run state

```markdown
## Run state
- Commit policy: per group and fix round | none (user commits)
- Base: <sha>
- Run start: <sha>   (HEAD at R0; round-1 /code-review scope = <run start>..HEAD)
- Phase: implement | review | fix | tests | verify | done
- Round: <N> (max <M>)
- Round <N> start: <sha>
- Groups: G1 ✅ <sha> · G2 ⏳
```

## Review round N

```markdown
## Review round N
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R1-1 | architecture-reviewer | major | server/src/modules/brief/routes.ts:42 | new | SQL in route, bypasses repository | fix | closed (F1, <sha>) |
| R1-2 | /code-review | critical | client/src/…/BriefCard.tsx:31 | new | retry fires twice on double click | fix | open |
| R1-3 | architecture-reviewer | minor | … | new | … | defer (user) | follow-up |
| R1-5 | architecture-reviewer | major | … | pre-existing | … | defer | follow-up |
```

IDs are `R<round>-<n>`, never reused. A finding that reopens keeps its ID and gets `reopened` in
Status (second reopen → stop, see SKILL.md R5).

## Triage rules

| Finding | Decision |
|---|---|
| new, critical or major, confidence high/medium | **fix** (automatic) |
| new, minor | **ask** the user (multiSelect: fix all / defer all / pick) |
| new, minor, security-tagged (symlink / TOCTOU, unbounded I/O, injection, path traversal, secrets) | **ask** separately, *fix* recommended — never auto-deferred and never part of "defer all" |
| pre-existing (any severity) | **defer** → Follow-ups (never fixed in this run unless the user says so) |
| concurrency / consistency fix (race, ordering, stale read, idempotency) that no plan AC requires | **defer** → Follow-ups or its own spec — never a fix round, even if critical/major |
| caused by a fix from an earlier round (regression) | mark `regression of R<n>` in Finding; the first one → **fix**; a second one in the same area (file / function) → **stop the run** (SKILL.md R5) |
| low confidence / "Unverified" | **dispute** → show the user, fix only on their yes |
| implementer "suspected bug" / red AC test | verify it is not a test mistake (read the AC); then **fix** with the AC as "expected" |
| changes WHAT the feature does (AC wrong or missing) | **spec** → pause; the user updates the spec (spec-creator, update mode) and re-plans (implementation-planner revision), then `/run-plan --resume` |
| duplicates across sources (same file:line, same problem) | one row; list both sources |
| implementer declined with a reason | show the user: accept the decline (→ closed as won't fix) / insist (→ next round with the user's decision) |
| closed as won't fix, but about data consistency (two sources of truth, race, stale state) | also → Follow-ups as a follow-up spec candidate; never fixed inside another feature's later run |

Severity follows `.claude/skills/pr-self-review/references/severity-rubric.md` for every source;
map `/code-review` levels onto it (correctness bug that breaks an AC → critical; otherwise major
or minor by impact).

## Follow-ups

```markdown
## Follow-ups
- R1-3 minor — <what> (deferred by the user)
- R1-5 pre-existing — <what>
```

They go into the PR body and, if the user wants, into a new spec or issue.

## Run summary

```markdown
## Run summary
| Item | Value |
|---|---|
| Execution mode | multi-agent (3 groups) |
| Agent runs | implementer ×5 (3 groups + 2 fix rounds), architecture-reviewer ×3, plan-verifier ×1, /code-review ×3 |
| Review rounds | 2 of 3 |
| Findings | 9: fixed 6 · deferred 2 · disputed/declined 1 |
| AC coverage | 12/12 met |
| Checks | agent-check server ✅ · client ✅ |
| Commits | <sha list> |
| Tokens / time | <from agent results, if reported> |
```
