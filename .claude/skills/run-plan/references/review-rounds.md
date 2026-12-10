# Review rounds — state in the plan file

`/run-plan` keeps its state in the plan, under the Implementation log. Only the main session edits
these sections.

## Run state

```markdown
## Run state
- Commit policy: per group and fix round | none (user commits)
- Base: <sha>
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
| pre-existing (any severity) | **defer** → Follow-ups (never fixed in this run unless the user says so) |
| low confidence / "Unverified" | **dispute** → show the user, fix only on their yes |
| implementer "suspected bug" / red AC test | verify it is not a test mistake (read the AC); then **fix** with the AC as "expected" |
| changes WHAT the feature does (AC wrong or missing) | **spec** → pause; the user updates the spec (spec-creator, update mode) and re-plans (implementation-planner revision), then `/run-plan --resume` |
| duplicates across sources (same file:line, same problem) | one row; list both sources |
| implementer declined with a reason | show the user: accept the decline (→ closed as won't fix) / insist (→ next round with the user's decision) |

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
