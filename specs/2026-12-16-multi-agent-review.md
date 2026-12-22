# Spec: Multi-Agent Review   |   Spec ID: SPEC-08   |   Status: approved (rev 3)
Supersedes: — (the PR-page "Run review" one-or-all dropdown is replaced by AC-13; no earlier spec covers it)
Related: L07 assignment PDF (`~/Downloads/L07 — Multi-agent + Observability + Memory _ Notion.pdf`, pp. 15–18, 23–24, 33);
design `~/Downloads/DevDigest Design (standalone) (3).html` → section "Multi-Agent Review — N4" (`screen_multiagent.jsx`,
artboards "Columns" and "Tabs + detail") and the app-shell nav (`chrome.jsx`); L07 plan
`~/.claude/plans/cryptic-plotting-quiche-…md` (Worktree A, mentor prompts); parallel feature B "Export to CI"
(separate spec, merged after this one); reference only: `upstream/lesson-7-lab/multiagents-finish` (see
`2026-12-16-multi-agent-review.research.md`). Research and design notes: `./2026-12-16-multi-agent-review.research.md`.

> **L07 verification note.** By the agreed L07 plan the implementer writes no tests in this lab. Each AC still names
> the method that proves it; for L07 the acceptance is the manual run of 3 agents on the demo PR (`demonstration`),
> and `test` ACs are the follow-up tests. `plan-verifier` reports a missing test as deferred, not as a failure.

## Traceability — source requirement → AC → owning module
| # | Source requirement (PDF page / mentor prompt) | AC | Owning module (worktree A) |
|---|---|---|---|
| R1 | PDF p.17: agent picker on the PR page | AC-13, AC-15, AC-16 | client PR page header |
| R2 | PDF p.17: Configure run screen — PR choice, agent checkboxes, time + cost estimate from past runs, button `Run multi-agent review (N)` | AC-14, AC-17 | client Multi-Agent Review page; server agents stats (read) |
| R3 | PDF p.18: ready parallel execution via `POST /pulls/:id/review` + run executor; UI only passes the chosen set | AC-1, AC-3, AC-4 | server reviews module (route + run executor) |
| R4 | PDF p.18: `multi_agent_runs` groups the `agent_runs` of one launch under one parent | AC-1, AC-6, AC-7, AC-8, AC-9 | server reviews module (multi-run service + routes) |
| R5 | PDF p.18: finding grouping by the heuristic without losing originals and attribution | AC-10, AC-12, AC-32 | server reviews module (pure grouping rule) |
| R6 | PDF p.18: "Where agents disagree" — each agent's verdict per code location, incl. `did not flag`, toggle `Show only conflicts` | AC-11, AC-12, AC-26 | server grouping rule + client results page |
| R7 | PDF p.18: results page in two modes — Columns with live statuses; Tabs + detail with confidence, suggested fix, Accept, Dismiss, Learn, Turn into eval case | AC-21, AC-22, AC-23, AC-25 | client results page |
| R8 | PDF p.18: reuse `LiveLogStream` and `RunTraceDrawer`; each column has its own status and `View trace` | AC-22, AC-24 | client results page (trace drawer reused, moved to shared if needed) |
| R9 | PDF p.18: worktree A boundary — PR page, Multi-Agent Review, multi-run service + its new files; `ci/` and `agent-runner/` untouched | AC-30, "Worktree boundary" | — |
| R10 | PDF p.23–24: one failure does not cancel the others; statuses update during the run; trace explains tokens, cost, grounding decision | AC-5, AC-22, AC-24 | server run executor; client results page |
| R11 | PDF p.23–24: "1 vs 3 agents" measured with real numbers | — **cut from the spec**: a process deliverable (retro / ledger), not product behaviour; AC-27 makes the numbers visible | — |
| R12 | PDF p.33: Multi-Agent Review shows live statuses, grouped findings and disagreements; both features work after the joint merge | AC-22, AC-10, AC-11, AC-31 | — |
| M1 | Mentor: "Pick agents to run" dropdown REPLACES `RunReviewDropdown` (one-or-all) | AC-13 | client PR page header |
| M2 | Mentor: pre-run estimate per agent and total (`≈ 8.2s · $0.20 · parallel fan-out`) from past runs; Compose Review drawer out of scope | AC-14, Non-goals | client + server agents stats (read) |
| M3 | Mentor: `multi_agent_runs` service + routes + link `agent_runs` → multi-run | AC-1, AC-6, AC-7 | server reviews module, DB link column |
| M4 | Mentor: `agentIds[]` → existing run executor fans out in parallel; one failure never cancels the others | AC-1, AC-4, AC-5 | server |
| M5 | Mentor: grouping = same file + overlapping lines + similar gist; originals and per-agent attribution kept (raw material for Per-Agent Stats) | AC-10, AC-12, AC-29 | server grouping rule |
| M6 | Mentor: `View trace` opens the SAME trace sidebar as on the PR page | AC-24 | client |
| M7 | Mentor: Multi-Agent Review nav page shows the latest multi-run (or a recent list) + "Start new review"; from a PR you reach the multi-run view; A adds the nav item | AC-18, AC-19, AC-20 | client nav + page |
| M8 | Mentor: maximally simple implementation | Non-goals, NFR | — |
| M9 | Mentor: models Haiku 5.5 only | **overruled by the user (D10)**: agents keep their configured models; NFR "Cost" | — |
| M10 | Mentor: after the run show each agent's actual tokens, duration and cost; before the run an estimate | AC-14, AC-21, AC-25, AC-27 | client results page |

Cut / deferred (flagged): R11 (process deliverable, not a spec AC); "Learn" action (R7) — ~~shown disabled only (D2)~~ implemented in rev 4 (AC-35 – AC-38);
per-agent "note" on `did not flag` takes in the design (needs a model call) — non-goal (D9); Compose Review drawer
(mentor: out of scope); M9 Haiku-only — overruled (D10).

## Problem & why
One PR can hold a security hole, a performance problem and a broken domain rule at once. DevDigest already has
specialised reviewer agents, but the PR page runs either one of them or "all enabled" one after another, and shows the
results as separate reviews: the user cannot pick a set of agents, does not know in advance what the set will cost,
sees duplicates where agents agree and cannot see where they disagree. Multi-Agent Review runs a chosen set of agents
on one PR in parallel under one parent run, shows each agent's live status, groups findings that point at the same
place without hiding who found what, and shows the price before and after the run.

## Goals / Non-goals
- Goal: run a chosen set of agents (≥ 1) on one PR as one multi-run, all agents in parallel, failures isolated.
- Goal: a time / cost estimate per agent and for the set before the run, from past runs.
- Goal: a results view (Columns with live statuses; Tabs + detail with the finding actions that exist today), grouped
  findings with per-agent attribution, and a "Where agents disagree" block.
- Goal: a "Multi-Agent Review" page in the nav (latest multi-run + "Start new review" → Configure run).
- Goal: a stable shared contract for feature B: `agentIds[]` in the run request, agent attribution on findings and
  groups, the multi-run read API.
- Non-goal: **any abstraction beyond what these ACs need** (mentor: maximally simple, iterate later) — no plugin
  system for grouping rules, no generic "orchestrator", no new job queue, no stored parent status.
- Non-goal: an LLM call for grouping, deduplication or disagreement notes; grouping is deterministic.
- Non-goal: a merged / deduplicated "consensus" review, or posting a review to GitHub (Compose Review drawer).
- Non-goal: cancelling a whole multi-run at once (per-run cancel stays as it is), re-running one column, retries.
- Non-goal: a per-agent colour or icon (the `Agent` contract has none); columns use one neutral icon.
- Non-goal: remembering Columns / Tabs choice across reloads; default is Columns.
- Non-goal: Per-Agent Stats / Agent Performance page, Memory, CI Runs, Export to CI (feature B), `agent_runs.source='ci'`.
- Non-goal: changing `ci/`, `agent-runner/`, `mcp-server` behaviour (its `agentId` call keeps working, AC-3).
- Non-goal: a filter, search or pagination inside one multi-run; a list of all multi-runs (D5).
- Non-goal: a per-agent note under "did not flag" (design shows one; it would need a model call) — only the text
  "did not flag" is shown (D9).
- Non-goal: estimates per PR size or per model; the estimate is a plain average of past runs.

## User stories
- As a reviewer on a PR page, I pick 3 agents, see `≈ 8.2s · $0.20 · parallel fan-out`, start them, and land on a page
  where each agent's column turns from Running to Done on its own.
- As a reviewer, I see that Security and Performance flagged the same lines (one group, both authors visible), and that
  Architecture did not flag them.
- As feature B (Export to CI), I read which agent produced each finding without guessing.

## Acceptance criteria (EARS)

### A. Starting a multi-run (server)
- **AC-1** (verify: test) WHEN `POST /pulls/:id/review` receives a body `{ agentIds: string[] }` with one or more
  distinct agent ids of the workspace, the API shall create one multi-agent run for the PR and one agent run per id linked to it,
  and respond with `multi_run_id` plus `runs[]` (`run_id`, `agent_id`, `agent_name`) for every id.
- **AC-2** (verify: test) IF `agentIds` is empty, contains a duplicate, or contains an id that is not an agent of the
  workspace, THEN the API shall respond 400 `invalid_run_request` and create no multi-run and no agent run.
- **AC-3** (verify: test) WHEN `POST /pulls/:id/review` receives the existing `{ agentId }` or `{ all: true }` body, the
  API shall keep today's response shape and create no multi-run (backward compatibility for `mcp-server` and scripts).
- **AC-4** (verify: test) WHEN a multi-run starts, the run executor shall start every agent run of it without waiting
  for another agent run of the same multi-run to finish (each run emits its first live-log event before any sibling
  reaches a terminal status, given each agent call takes ≥ 1 s).
- **AC-5** (verify: test) IF one agent run of a multi-run fails or is cancelled, THEN its sibling runs shall still reach
  their own terminal status, and the failed run shall keep status `failed` (or `cancelled`) with its error text.

### B. Reading a multi-run (server)
- **AC-6** (verify: test) WHEN the client requests a multi-run by id, the API shall return the PR id, PR number and
  title, start time, and one column per agent run with agent name, model, status (`running | done | failed | cancelled`),
  error, score, summary, duration, cost, tokens and its findings (id, file, start and end line, severity, category,
  title, confidence, rationale, suggestion, accepted / dismissed state).
- **AC-7** (verify: test) The multi-run response shall carry totals: `total_duration_ms` = the longest agent duration
  and `total_cost_usd` = the sum of the known agent costs, `null` when no cost is known (a `null` cost is never counted
  as 0).
- **AC-8** (verify: test) WHEN the client asks for the latest multi-run of the workspace or of one PR, the API shall
  return the newest one by start time, or `null` with status 200 when there is none.
- **AC-9** (verify: test) IF a multi-run id is unknown or belongs to another workspace, THEN the API shall respond 404.

### C. Grouping and disagreement (server, deterministic)
- **AC-10** (verify: test) The multi-run response shall group findings of different agent runs into one group WHEN they
  are in the same file, their inclusive line ranges overlap, and their titles pass a deterministic word-overlap similarity check
  (shared words; the threshold is fixed in the plan; no LLM) (D1); each group lists every member finding unchanged with its `agent_id`, `agent_name` and `run_id`.
- **AC-11** (verify: test) Each group shall carry one take per agent run of the multi-run: the severity of that agent's
  most severe finding in the group, `did not flag` when the agent run finished (`done`) with no finding in it, or
  `run failed` when the agent run ended `failed` or `cancelled`; a `run failed` take shall not make a group a conflict.
- **AC-12** (verify: test) The groups shall be ordered by file path, then by the smallest start line, and grouping
  shall not change, merge or delete any persisted finding.

### D. Picking agents and the estimate (client)
- **AC-13** (verify: demonstration) The PR page header shall show a "Pick agents to run" control in place of the
  one-or-all run dropdown, listing every enabled agent with a checkbox, its estimate and a "Configure agents…" link.
- **AC-14** (verify: test) The picker and the Configure run screen shall show per agent `≈ <avg duration>s · $<avg
  cost>` from that agent's `done` runs of the last 30 days, and for the selection `≈ <longest avg>s · $<sum of avgs> ·
  parallel fan-out`; an agent with no such run shows "no history" and is left out of the total, and with no history at
  all the total line reads "No estimate yet — run these agents once".
- **AC-15** (verify: demonstration) WHEN the user presses "Run multi-agent review (N)" with N ≥ 1 agents selected, the
  client shall send their ids as `agentIds` and, on success, open the multi-run view of the new run; this holds
  for N = 1 too, so every picker run is a multi-run (D3).
- **AC-16** (verify: demonstration) WHILE the start request is pending, the run button shall be disabled and show its
  loading state; IF the request fails, THEN the picker shall show the error text from the API in a `role="alert"` line
  and keep the selection.
- **AC-17** (verify: demonstration) The Configure run screen shall offer a repository + PR choice, the agent checkboxes
  with estimates (disabled until a PR is chosen), the total line and a "Run multi-agent review (N)" button disabled at
  N = 0; the layout follows this text and is adjusted in the screenshot fix round (D4).

### E. Multi-Agent Review page and navigation (client)
- **AC-18** (verify: demonstration) The app navigation shall have a "Multi-Agent Review" item (GLOBAL section, per the
  design) that opens the Multi-Agent Review page; the page shows the latest multi-run of the workspace and a "Start new
  review" button that opens Configure run, and shows Configure run when no multi-run exists
  (latest only, no list of multi-runs — D5).
- **AC-19** (verify: demonstration) IF the workspace has no enabled agent, THEN the Multi-Agent Review page and the PR
  picker shall show the empty state "Enable agents to run reviews" with the action "Go to Agents" (design N4).
- **AC-20** (verify: demonstration) WHEN a PR has at least one multi-run, the PR page shall show a link "Open
  multi-agent review" to its latest multi-run.

### F. Results view (client)
- **AC-21** (verify: demonstration) The Columns view shall show one column per agent run with agent name, `<duration>s ·
  <tokens> tok · $<cost>` (tokens = input + output; each `—` when unknown), score, a status badge with text (Running / Done / Failed / Cancelled), its findings
  (severity, title, `file:line`), a "View trace" link and "N findings"; more than 5 columns scroll horizontally.
- **AC-22** (verify: demonstration) WHILE an agent run of the shown multi-run is running, its column shall show
  "Running" with its live log, and shall switch to its terminal status and findings without a page reload.
- **AC-23** (verify: demonstration) IF an agent run failed or was cancelled, THEN its column shall show the status text
  and the run's error, while the other columns keep their own results.
- **AC-24** (verify: demonstration) WHEN the user activates "View trace" in a column or a tab, the page shall open the
  same run trace drawer as the PR page for that run (configuration, stats with tokens and cost, grounding, prompt
  assembly, copy raw output, live log); Esc closes it and focus returns to the link.
- **AC-25** (verify: demonstration) The Tabs + detail view shall show one tab per agent run (name + score); the selected
  tab shows the agent's summary, `<duration>s · <tokens> tok · $<cost>`, "View trace" and its finding cards with confidence, suggested
  fix, Accept, Dismiss and Turn into eval case, which behave as on the PR page, plus an enabled "Learn"
  button (AC-35 – AC-38; D2 revised 2026-12-18).
- **AC-26** (verify: demonstration) The "Where agents disagree" block shall list each group as `file:line` + title with
  one take per agent (severity text or "did not flag"), and WHEN "Show only conflicts" is on (off by default), shall list
  only groups whose takes are not all the same.
- **AC-27** (verify: demonstration) The results header shall show `#<PR number> <PR title>` and `<N> agents · parallel
  fan-out · <total duration>s total · $<total cost>` from AC-7, and a Columns / Tabs switch (Columns by default).
- **AC-28** (verify: demonstration) WHILE the multi-run loads, the page shall show a skeleton in the shape of the
  columns; IF loading fails, THEN it shall show an error state with "Retry"; IF the id is unknown (404), THEN it shall
  show the not-found state with a link back to Multi-Agent Review.

### G. Shared contracts and boundary
- **AC-29** (verify: inspection) Every finding returned by the multi-run API and by `GET /pulls/:id/reviews` shall be
  attributable to exactly one agent (`agent_id`, `run_id`), and the attribution fields are documented as a shared
  contract read by feature B.
- **AC-30** (verify: inspection) The change shall not modify files under `ci/` or `agent-runner/`.
- **AC-31** (verify: demonstration) After feature B is merged on top, the AC-15 → AC-26 flow shall still work on the
  demo PR (joint-merge check, PDF p.33).

### H. Added in rev 2
- **AC-32** (verify: test) IF a finding has no line range, THEN the grouping shall never merge it with another finding;
  it forms a group of its own (D6).
- **AC-33** (verify: demonstration) IF the agent of a run was deleted after the run, THEN its column and tab shall still
  show the run with the agent name stored for that run (D7).
- **AC-34** (verify: demonstration) WHEN a finding title or file path does not fit its column, card or group row, the
  results page shall truncate it with an ellipsis and show the full text on hover and on keyboard focus (D8).

### I. Learn → memory (rev 4, 2026-12-18, PDF p.18 + p.12)
- **AC-35** (verify: test) WHEN the user activates "Learn" on a finding, the system (`POST /findings/:id/learn`) shall
  create one memory record with `content` = the finding title and rationale (trimmed, known credential formats and
  values of credential-named keys, quoted or in `.env` / YAML form, replaced by `[REDACTED]`, as in run traces), `scope='repo'`, `repo_id` of the
  finding's PR, `kind='learning'`, `status='draft'`, `author` = the workspace user's name, `origin='finding'`,
  `origin_ref` = the finding id, and `sources` holding the run, agent, PR number and `file:start-end`; it responds 201
  with the record.
- **AC-36** (verify: test) WHEN Learn is requested again for a finding that already has a record, the system shall
  create no second record and respond 200 with the existing one.
- **AC-37** (verify: test) IF the finding does not exist or belongs to another workspace, THEN Learn shall respond 404
  and create nothing.
- **AC-38** (verify: test) The multi-run API shall return `learned_memory_id` for each finding (null when not learned);
  the finding card shall show "Learned" (button disabled) for a learned finding, and after a successful Learn without
  a page reload; IF Learn fails, THEN the card shall show an error message and keep the button enabled.

## Edge cases
- The same agent id twice in `agentIds` → 400 (AC-2: "distinct").
- A disabled agent id sent by a client → accepted, as `{agentId}` accepts it today; the UI lists only enabled agents.
- PR diff cannot be loaded → every agent run of the multi-run ends `failed` with the same error (existing executor
  behaviour; AC-5 / AC-23 show it).
- An agent with no findings → its column says "0 findings"; it appears as `did not flag` in every group.
- An agent deleted after the run → covered by AC-33 (stored name). Planner note: `agent_runs.agent_id` is set null
  on delete and the run row has no name column today, so the name must be kept with the run (HOW is the plan's).
- API restarted mid-run → boot sweep marks running runs `failed` (existing); the columns show Failed (AC-23).
- Two tabs open on the same multi-run → both read the same server state; no client-only state.
- Repeated click on Run → button disabled while pending (AC-16); a second multi-run after success is allowed.
- A finding with no line range (file-level) → never grouped, AC-32.
- Very long finding titles / file paths → AC-34.
- Cost unknown for some agents (`null`) → `—` per agent; total sums only known costs (AC-7).

## Module interaction
client PR page / Multi-Agent Review page → `POST /pulls/:id/review` (`agentIds`, new field) → reviews service creates
`multi_agent_runs` row + linked `agent_runs` → run executor (existing; now concurrent) → reviewer-core per agent (existing
LLM call) → findings in `reviews`/`findings` (existing) → multi-run read routes (new) compute groups (pure, read time) →
client. Live status: existing per-run SSE `GET /runs/:id/events` + existing run polling. Estimate: existing per-agent
aggregates over `done` runs (30-day window). Trace: existing `GET /runs/:id/trace`. Slow / down: LLM provider failure
fails only that run (AC-5); API down → error state (AC-28).

```mermaid
sequenceDiagram
  participant UI as Client (picker / results)
  participant API as reviews routes
  participant Svc as multi-run service
  participant Ex as run executor
  participant RC as reviewer-core + LLM
  participant DB as Postgres
  UI->>API: POST /pulls/:id/review {agentIds}
  API->>Svc: start(pr, agentIds)
  Svc->>DB: insert multi_agent_runs + N agent_runs (running, linked)
  Svc-->>UI: {multi_run_id, runs[]}
  Svc-)Ex: execute N runs concurrently
  par per agent
    Ex->>RC: review(diff, intent, agent)
    RC-->>Ex: findings | error
    Ex->>DB: review + findings + trace, status done/failed
  end
  UI->>API: GET multi-run (poll while running) + SSE /runs/:id/events
  API->>DB: runs + findings
  API-->>UI: columns, totals, groups (computed)
```

## Worktree boundary (PDF p.16 — owned directories and shared contracts)
| Area | Owner | Notes |
|---|---|---|
| server reviews module: run request `agentIds[]`, multi-run service + routes, grouping rule, run executor concurrency | A | new files live in the reviews module |
| DB: link column `agent_runs` → `multi_agent_runs` + its migration | A | B adds its own CI columns/migration; B renumbers its migration on rebase |
| shared contracts (server copy + client copy): run request, run response `multi_run_id`, `MultiAgentRun` / columns / groups, agent estimate fields | A | B only reads; B adds its CI contracts in its own contract file |
| client PR page header (picker), Multi-Agent Review route, trace drawer move to shared (if needed) | A | |
| client nav (`vendor/ui/nav.ts`) | shared | A adds "Multi-Agent Review"; B adds "CI Runs"; conflict expected and resolved on B's rebase |
| client messages | per feature | A: its own namespace file + PR page keys; B: its own |
| `agent_runs.source='ci'`, `ci/`, `agent-runner/`, CI Runs page, agent CI tab | B / untouched by A | AC-30 |

Merge order: agent-runner (done, PR #24) → A → B. Verification commands for A: `./scripts/agent-check.sh server full`,
`./scripts/agent-check.sh client full`, `./scripts/check-shared.sh`, manual flow on the demo PR (3 agents).

## Non-functional
- Cost: no new LLM call; a multi-run of N agents costs N existing review calls (one per agent), each on the model the
  agent is configured with (in L07: deepseek-v4-flash via OpenRouter). This feature does not change any agent's model
  and has no model setting of its own (D10).
- Performance: wall-clock of a multi-run ≈ the slowest agent, not the sum (AC-4); grouping is computed at read time over
  the multi-run's findings (≤ a few hundred), no model, no extra storage.
- Simplicity: no new tables (the `multi_agent_runs` table exists), one link column, no stored parent status.
- Accessibility: every control keyboard-operable with visible focus; status never colour-only (text badges); live
  status changes announced politely (`aria-live="polite"`); errors in `role="alert"`; the toggle has a label; one `h1`
  "Multi-Agent Review"; all strings are next-intl keys.
- Observability: each agent run keeps its own trace (tokens, cost, grounding) as today; the multi-run adds only the link.
- Security: API stays local-only, no auth change; ids validated at the route (AC-2).

## Inputs (provenance)
- Agent runs, findings, traces, live events — [reused: M1/L02–L06 review pipeline, run traces, SSE replay]
- Per-agent averages for the estimate — [deterministic: past `done` agent runs, 30-day window]
- Groups and takes — [deterministic: file + line overlap + title word-overlap (D1)]
- PR diff + intent per agent — [reused: existing executor, loaded once per launch]
- Review calls — [reused: 1 LLM call per agent per run, existing]; [new: 0 LLM calls]

## Untrusted inputs
- Finding titles, rationale, suggestions (model output over PR content) → rendered as text / the existing safe markdown
  renderer, never as HTML; used in grouping only as data.
- PR title → plain text in the header.

## Design review
- Source: design N4 `screen_multiagent.jsx` (Columns, Tabs + detail, ConflictsSection, empty state), `chrome.jsx` nav.
- Column header: name, `8.2s · $0.06`, circular score → AC-21. Findings mini cards → AC-21. "View trace" + "N findings"
  footer → AC-21 / AC-24. Column colour + icon → Non-goal (no contract field).
- Meta row "fan-out via worktrees · 7.3s total · $0.18" → AC-27, wording changed to "parallel fan-out" (worktrees are a
  dev-process detail, not how runs execute) → rejected wording (why: inaccurate for the product).
- Columns > 5 → horizontal scroll (design) → AC-21.
- Tabs: tab with name + score, summary card, FindingCard list → AC-25.
- "Where agents disagree" with `did not flag` and per-agent note → AC-26; per-agent note for `did not flag` → non-goal (D9).
- Empty state "Enable agents to run reviews" / "Go to Agents" → AC-19.
- Not shown in the design: loading, error, not-found (AC-28); running / failed columns (AC-22, AC-23); Configure run
  screen and PR-page picker (not in the HTML; PDF pp.19–22 are images I could not read) → built from AC-13 / AC-17 text, visuals fixed in the screenshot round (D4).
- Long titles / paths (not shown in the design) → AC-34 (D8).
- Header subtitle "this PR through every enabled agent in parallel" → kept as page subtitle (AC-27 header).

## Verified facts
| Fact | Evidence |
|---|---|
| Run request today is `{agentId?, all?}`, no array; response `{pr_id, runs[], reviews: []}`; rate limit 10/min | `server/src/vendor/shared/contracts/platform.ts:352`, `review-api.ts:47-59`, `modules/reviews/routes.ts:34` (researcher) |
| The executor runs agents **sequentially** (`for … await`) with per-agent try/catch; diff + intent loaded once | `server/src/modules/reviews/run-executor.ts:124-151` (read), `:108-122` |
| `multi_agent_runs` exists (`id, workspace_id, pr_id, ran_at`); `agent_runs` has no link to it; nothing reads it; contracts `MultiAgentRun`, `AgentColumn` (no `cancelled`), `Conflict` exist unused | `server/src/db/schema/runs.ts:19-44,77-86`, `vendor/shared/contracts/observability.ts:23-85` (researcher) |
| Findings carry no agent id; attribution is via `reviews.agent_id` / `reviews.run_id`; `GET /pulls/:id/reviews` already exposes both | `server/src/db/schema/reviews.ts:18-20,31-51`; `mcp-server/src/contracts/api.ts:90-91` (read) |
| Finding actions: only accept / dismiss routes + eval case from finding; `learn` is in the enum but rejected 400, no Learn button | `server/src/modules/reviews/findings.ts:31-32`, `routes.ts:149-155`; `client/src/components/findings/FindingCard/FindingCard.tsx:109-129` (researcher); `grep` found no Learn UI (read) |
| Per-agent averages of `done` runs over `STATS_WINDOW_DAYS = 30` exist | `server/src/modules/agents/repository.ts` `runAggregates`; `vendor/shared/contracts/knowledge.ts:150` (read) |
| `RunTraceDrawer` is route-local to the PR page, opened by `?trace=<runId>`; `LiveLogStream` is shared; `mcp-server` calls `POST /pulls/:id/review` with `{agentId}` | `client/src/app/repos/[repoId]/pulls/[number]/page.tsx:71,218-226`; `mcp-server/src/contracts/api.ts:104` |

MCP: not used (no imported PR changes are needed to specify this; the API state does not change WHAT the feature does).

## [NEEDS CLARIFICATION]
None open (all closed in rev 2, see the decisions log).

## Decisions log (user answers, 2026-12-16)
| # | Question | Decision | ACs |
|---|---|---|---|
| D1 (Q1) | How are "the same" findings grouped? | Same file + overlapping inclusive lines + deterministic title word-overlap similarity; threshold set in the plan; no LLM | AC-10 |
| D2 (Q2) | "Learn" has no implementation | ~~Shown as a disabled button with the hint "Available with Memory"~~ Revised 2026-12-18 (PDF re-check): Learn records the finding as a draft memory record (record + export, no prompt injection) | AC-25, AC-35 – AC-38 |
| D3 (Q3) | Picker with one agent | Every picker run, even with 1 agent, creates a multi-run and opens its view | AC-15 |
| D4 (Q4) | No design frame for Configure run / picker | Build from the AC-13 / AC-17 text; visuals adjusted in the screenshot fix round | AC-13, AC-17 |
| D5 (Q5) | Landing page | Latest multi-run only; no list route | AC-18, Non-goals |
| D6 (L2) | Finding without a line range | Never grouped with another finding | AC-32 |
| D7 (L3) | Column of a deleted agent | Shows the agent name stored for the run | AC-33 |
| D8 (P4) | Long titles / paths | Truncate with ellipsis; full text on hover and focus | AC-34 |
| D9 (P2) | Note under "did not flag" | No note; only "did not flag" | Non-goals, AC-26 |
| D10 | Agent models in L07 | Agents keep their configured models (deepseek-v4-flash via OpenRouter); not switched to Haiku 5.5; the feature adds no LLM calls | NFR "Cost" |
| D11 (P1) | Split the spec (34 ACs) | One spec; the plan splits it into a server group (AC-1–12, 29, 32) and a UI group (AC-13–28, 31, 33, 34) | — |

## Revisions
- rev 2 (2026-12-16): user answers applied (D1–D11); AC-10, AC-15, AC-17, AC-18, AC-25 changed (markers resolved);
  AC-32, AC-33, AC-34 added; NFR "Cost" changed (Haiku-only replaced by configured models); non-goal for the
  did-not-flag note added.
- rev 3 (2026-12-16): AC-11 — failed / cancelled runs take `run failed` (not `did not flag`) and never create a
  conflict (user decision D12).
- rev 4 (2026-12-18, PDF re-check): D2 revised — Learn is enabled and stores a draft memory record (AC-25 changed,
  AC-35 – AC-38 added); the records reach CI through SPEC-09 AC-8. Memory is not injected into review prompts.
