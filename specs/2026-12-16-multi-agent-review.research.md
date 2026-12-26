# Research notes — SPEC-08 Multi-Agent Review (2026-12-16)

Companion to `2026-12-16-multi-agent-review.md`. Material, not requirements.

## Sources read
- L07 PDF (text layer via PDFKit): pp.15–18 (infrastructure "ready" list, spec requirements, worktree A requirements),
  pp.23–24 (expected results, "1 vs 3"), p.33 (final checklist). Pages 19–22 are images only — not readable here
  (likely the Configure run / results screenshots) → spec Q4.
- Design HTML (bundled, gzip+base64 resources): `screen_multiagent.jsx` (N4), `data.jsx` (`PERSONAS`,
  `PERSONA_CONFLICTS`), `chrome.jsx` (nav: GLOBAL → Memory, Multi-Agent Review, Agent Performance, CI Runs). No
  "Configure run" or "Pick agents" frame exists in the HTML; `ComposeReviewDrawer` is in `screen_pr_detail.jsx`
  (out of scope).
- L07 plan (`~/.claude/plans/cryptic-plotting-quiche-…md`): code gaps table, Worktree A list, mentor prompts.

## Design N4 — element map
| Element | Spec |
|---|---|
| h1 "Multi-Agent Review" + subtitle "this PR through every enabled agent in parallel" | AC-27 |
| Columns / Tabs segmented switch | AC-27 |
| Meta row `#482 · title · N agents · fan-out via worktrees · 7.3s total · $0.18` | AC-27 (wording → "parallel fan-out") |
| Column header: icon+colour, name, `8.2s · $0.06`, CircularScore | AC-21 (colour/icon → non-goal) |
| Finding mini card: severity icon, title, `file:start_line` | AC-21 |
| Column footer: "View trace", "N findings" | AC-21, AC-24 |
| Tabs: name + score per tab; summary card with score, summary, View trace, `s · $` | AC-25 |
| FindingCard list in tab | AC-25 |
| "Where agents disagree" + "Show only conflicts" toggle (off) | AC-26 |
| Take: persona, verdict (severity uppercase / "did not flag"), note | AC-11, AC-26; note for did-not-flag → P2 |
| Empty state "Enable agents to run reviews" / body / "Go to Agents" | AC-19 |
| >5 columns → horizontal scroll | AC-21 |

## Reference branch `upstream/lesson-7-lab/multiagents-finish` (looked, not copied)
- Grouping (`server/src/modules/reviews/multi-agent-conflicts.ts:5-8,40-148`): same file + overlapping inclusive
  ranges, union-find (transitive), NO gist/title similarity; takes per roster agent (most severe finding or "Did not
  flag" + finding title as note); all groups returned, "only conflicts" filtered client-side; sorted file, line.
- Data: migration adds `agent_runs.multi_run_id` (FK, ON DELETE SET NULL); no parent status; totals at read time
  (duration = max, cost = sum or null).
- Routes: separate `POST /pulls/:id/multi-agent-run`, `GET /pulls/:id/multi-agent?multiRunId=`,
  `GET /multi-agent/latest`, `GET /pulls/:id/multi-agent/latest`; no list route. Our spec instead extends
  `POST /pulls/:id/review` with `agentIds[]` (mentor + PDF p.18 "UI only passes the chosen set").
- Estimate: avg duration/cost over all `done` runs per agent on the `Agent` DTO (`est_*`, `has_history`); client total
  = max time, sum cost, agents without history skipped. Our spec reuses the existing 30-day aggregates.
- Executor: sequential loop replaced by `Promise.allSettled`.
- Client: `/multi-agent-review` (redirect to latest or Configure), `/multi-agent-review/[prId]?multiRunId=&trace=`,
  PR-page `AgentPicker` replacing the dropdown, nav `g m`; CI Runs at `/ci` in an AUTOMATION section (feature B).

## Current code (main, 2026-12-16)
- Run request `{agentId?, all?}` (`server/src/vendor/shared/contracts/platform.ts:352`); executor sequential
  (`server/src/modules/reviews/run-executor.ts:124-151`); SSE per run with in-memory replay (`platform/sse.ts:62-96`),
  events `info|tool|result|error`, no typed done event.
- `multi_agent_runs` table unused; `AgentColumn.status` lacks `cancelled` (`observability.ts:35-50`).
- Findings attribution only through `reviews.agent_id/run_id`.
- `learn`/`reply` in `FindingActionKind` but rejected (400) by `findings.ts:31-32`; no Learn button; message key
  `prReview.json:8 "learn"` exists unused.
- `RunTraceDrawer` route-local (PR page); `LiveLogStream` shared in `@devdigest/ui`.
- client `components/app-shell/helpers.ts:28` already maps `/multi-agent` pathname to a nav key.

## Insights used
- server/INSIGHTS.md:19 — poll `GET /pulls/:id/runs`, not the trace, to learn completion (status source for AC-22).
- server/INSIGHTS.md:27 — `cost_usd` NULL ≠ 0 (AC-7).
- server/INSIGHTS.md:72 — terminal status written after the trace (keep order for concurrent runs).
- client/INSIGHTS.md:25 — `useInvalidateOnRunsSettled` refresh on settle (AC-22).
- client/INSIGHTS.md:23 — FindingCard is shared (AC-25 reuse).
