# Spec: Agent Performance and usage stats   |   Spec ID: SPEC-10   |   Status: approved (rev 2)
Supersedes: [SPEC-09 AC-61](./2026-12-16-export-to-ci.md) and its D10, agent Stats tab part only: CI runs now count there
(AC-4). Skill stats and the PR page (SPEC-09 AC-49) still leave CI runs out.
Related: L08 bonus demo video by the mentor (three places: agent Stats, skill Stats, Agent Performance page);
design `~/Downloads/DevDigest Design (standalone) (1).html`, artboard "Agent Performance (N11)" and the Stats tab of the
Agents screen; `server/specs/m2-skills.md` (current Stats tabs); [SPEC-08](./2026-12-16-multi-agent-review.md) (run estimates);
[SPEC-09](./2026-12-16-export-to-ci.md) (CI runs)

## Problem & why
DevDigest reviews PRs with several agents, but nothing compares them. To learn which agent is worth its money the user opens
each agent and remembers the numbers. The Stats tabs of agents and skills exist, but always cover 30 days, leave out CI runs
and do not lead to the runs behind a number. After this change one page shows which agents earn their keep, and each Stats tab
explains why.

## Source requirement → AC
| Source | AC |
|---|---|
| Video 3:18, design N11: page with summary, agent table, cost by agent and by model; a click leads to the agent's stats | AC-7 – AC-14 |
| Video frames: small line in the "Total runs" card | AC-27 |
| Video 1:27: period can be changed; a short period is split into 4-hour intervals | AC-1 – AC-3, AC-16 |
| Video 0:59: agent runs, average cost, average duration, accept rate | exists; AC-4 – AC-6 change the rules |
| Video 1:16: skills used by the agent | AC-15 |
| Video 1:16: memory used by the agent | **cut**: see Non-goals |
| Video 2:01: findings by severity over time and by category | AC-16, AC-17 |
| Video 2:11: run history with tokens, cost, findings, source, trace | AC-18 – AC-20 |
| Video 2:39: skill stats: agents, findings, categories, link to the agent's stats | exists; AC-1, AC-21 |
| Video frames: "Sync CI" button | AC-22, AC-23 |

## Goals / Non-goals
- Goal: compare all agents of the workspace by accept rate, cost, duration and activity on one page.
- Goal: the same period choice and the same counting rules on the page and in both Stats tabs.
- Goal: every total can be traced to runs.
- Non-goal: "Most-pulled memory" panel. Reviews do not read memory yet, so it would always be empty.
- Non-goal: custom date ranges, export, budgets, alerts, the weekly digest.
- Non-goal: changing the 30-day numbers on agent and skill cards. They stay local-only, because the run estimates of SPEC-08
  read them.
- Non-goal: storing the text of CI findings.
- Non-goal: sorting by a column the user picks, and the expandable table row of the design. The Stats tab has the details.

## Terms
- **Period:** the last 24 hours (`1`), 7 days (`7`) or 30 days (`30`), counted back from the moment of the request.
- **Counted run:** a completed (`done`) run that started in the period, local or CI. Failed and cancelled runs are not counted.
- **Accept rate:** accepted ÷ (accepted + dismissed) over the findings of counted runs. Findings without a decision are left out.
  CI findings are not stored one by one, so only local findings take part.

## Acceptance criteria (EARS)

### Shared rules: the Agent Performance page and both Stats tabs
- **AC-1** (verify: test) WHEN the user picks "1 day", "7 days" or "30 days", the view shall show every number for that period.
- **AC-2** (verify: test) The view shall keep the period in the URL parameter `period`, and use 30 days when it is missing or not
  one of `1`, `7`, `30`.
- **AC-3** (verify: test) IF a stats endpoint receives a `period` other than `1`, `7` or `30`, THEN it shall answer 422 with the code
  `validation_error`.
- **AC-4** (verify: test) The stats of an agent and of the page shall include local and CI runs in run count, cost and duration.
- **AC-5** (verify: test) IF the cost of a counted run is unknown, THEN the cost figures shall leave it out and show
  "{n} runs without cost" next to the total.
- **AC-6** (verify: test) IF an accept rate is based on 1 to 4 decided findings, THEN the view shall show the label "small sample"
  and the fraction, for example "0% (0/1)".

### Agent Performance page
- **AC-7** (verify: test) The sidebar section GLOBAL shall contain "Agent Performance", which opens `/agent-performance`.
- **AC-8** (verify: test) The page shall show total runs, total cost, the accept rate over the findings of all agents together, and
  the agent with the most runs.
- **AC-9** (verify: test) WHERE the previous period of the same length has a run with known cost, the total cost card shall show the
  signed difference to that period, unless the cost of every run in the current period is unknown (D5).
- **AC-10** (verify: test) The agent table shall list each agent with at least one counted run: name, runs, average cost, average
  duration, accept rate, last run.
- **AC-11** (verify: test) The agent table shall be ordered by accept rate from high to low, agents without a rate last, equal rates by
  runs from high to low and then by name.
- **AC-12** (verify: test) WHEN the user activates an agent's name or "View", the client shall open the Stats tab of that agent with the
  same period.
- **AC-13** (verify: test) The page shall show the known cost of the period split by agent and split by model, each from high to low.
- **AC-14** (verify: test) IF counted runs belong to deleted agents, THEN the page shall sum them in one last row "Deleted agents"
  without a link, so that the rows add up to the total.
- **AC-27** (verify: test) The total runs card shall show a line of counted runs over time, in equal intervals counted back from now:
  4 hours for 1 day, 1 day for 7 and for 30 days.

### Agent Stats tab
- **AC-15** (verify: test) The tab shall list up to 5 skills with the share of the agent's local counted runs that had the skill in the
  prompt, from high to low.
- **AC-16** (verify: test) The tab shall show findings by severity over time in equal intervals counted back from now: 4 hours for 1 day,
  1 day for 7 days, 7 days for 30 days (the oldest one is shorter).
- **AC-17** (verify: test) The tab shall show the number and share of local findings per category.
- **AC-18** (verify: test) The run history shall list counted runs, newest first, with time, PR, tokens, cost, findings and source
  (`local` or `CI`), 20 at first and 20 more on each "Show more".
- **AC-19** (verify: test) WHEN the user activates "View trace" on a local run, the client shall open the existing run trace drawer.
- **AC-20** (verify: test) WHERE a CI run has a GitHub link, its row shall offer "Open in GitHub" instead of "View trace".

### Skill Stats tab
- **AC-21** (verify: test) WHEN the user activates "Open" on an agent, the client shall open the Stats tab of that agent with the same period.

### Sync CI and states
- **AC-22** (verify: test) WHEN the user activates "Sync CI" on the page or the agent's Stats tab, the client shall fetch CI runs with the
  existing refresh and then reload the stats.
- **AC-23** (verify: test) IF the refresh fails, THEN the view shall keep the numbers it has and announce "Could not sync CI runs. Try again."
- **AC-24** (verify: test) WHILE stats load for the first time, the view shall show a skeleton in place of the cards and tables.
- **AC-25** (verify: test) IF stats cannot be loaded, THEN the view shall show an error with "Retry" and leave the period choice usable.
- **AC-26** (verify: test) IF the period has no counted runs, THEN the page shall show "No completed runs in this period" and a link to
  Pull Requests, and keep the period choice usable.

## Edge cases
- Free model: cost 0 is a known cost and shows "$0.00"; an unknown cost shows "—".
- No decided findings: accept rate "—", never 0%.
- One run in the period: numbers without a trend line.
- All known costs are 0: the split shows a list of names with "$0.00" and no ring.
- Several agents share the highest run count: the card shows the first by name.
- Renamed agent: its runs stay in one row under the current name.
- An agent used several models: one row in the table, separate parts in the split by model. The model is the one of the run.
- CI run without tokens or duration: "—" in the row, left out of the average.
- CI run without severity counts: counted as a run, adds nothing to the severity chart.
- Skill removed from the agent or deleted: a removed skill keeps its past runs; a deleted one disappears.
- "Sync CI" pressed twice: the button is disabled while a sync runs.
- Long agent name: cut with an ellipsis, full text in the tooltip.

## Module interaction
```mermaid
flowchart LR
  P[Agent Performance page] -->|GET /agents/performance?period| A[server agents module]
  T[Agent Stats tab] -->|GET /agents/:id/stats?period| A
  T -->|run history, paged| A
  K[Skill Stats tab] -->|GET /skills/:id/stats?period| S[server skills module]
  P -->|POST /ci/refresh| C[server ci module]
  T -->|POST /ci/refresh| C
  C -->|GitHub| G[(GitHub Actions)]
  A --> D[(Postgres)]
  S --> D
  C --> D
```

- `AgentPerf` for `GET /agents/performance` is declared but not served yet. `AgentStats` and `SkillStats` are in use. New fields are
  additions, no field is removed. Without `period` the two existing endpoints use 30 days.
- Skill stats keep counting local runs only: a CI run does not record its skills.
- GitHub slow or down: only "Sync CI" is affected (AC-23). Stats never wait for it.

## Non-functional
- Performance: with 10 000 runs and 50 000 findings in the workspace, `GET /agents/performance?period=30` answers within 500 ms on the
  developer's machine (analysis: measured once on generated data in a separate database).
- Cost: no model calls.
- Accessibility: every chart has the same numbers as text; severity and category are never shown by colour alone; the period choice
  and all links work from the keyboard; the result of "Sync CI" is announced politely, its failure as an alert.
- Texts: message keys in `client/messages/en/`. Counts, dollars and seconds always carry their unit.

## Inputs (provenance)
- Runs with cost, tokens, duration, model, source — [reused: M1 run cost, L07 CI ingest]
- Findings with severity, category and decision — [reused: M1 review]
- Skills in the prompt of a run — [reused: M2 `run_skills`]
- All sums, shares and orders — [deterministic: SQL and code]

## Untrusted inputs
- Agent, skill and model names, and the PR number and link of a CI run → shown as plain text; the link only in the form the CI
  import already accepts. Nothing goes to a model.

## Design review
- Video and design differ in columns and cards → the video wins, it is newer.
- Design: expandable table row → non-goal. Video: "billed" badge next to costs → rejected: every known cost here is a list-price or
  provider cost, there is no other kind to tell apart.
- Video: skill pull frequency per PR; ours is per run and explained in the hint → keep ours.
- Design: accept rate trend arrow per agent → rejected: with a handful of decisions it shows noise.
- Neither shows empty, error, deleted-agent or unknown-cost states → AC-5, AC-14, AC-24 – AC-26.
- The current review-score trend of the agent Stats tab is in neither → keep it.

## Verified facts
| Fact | Evidence |
|---|---|
| Agent and skill stats endpoints and tabs exist with a fixed 30-day window | `server/src/modules/agents/routes.ts:141`, `server/src/modules/skills/routes.ts:88`, `STATS_WINDOW_DAYS` in `contracts/knowledge.ts:176` |
| Agent run totals count only local `done` runs today | `runAggregates` in `server/src/modules/agents/repository.ts` |
| A CI import stores a run with cost, duration and severity counts, but no findings, tokens or skills | `insertCiRun` in `server/src/modules/ci/repository.ts`; `server/src/db/schema/ci.ts` |
| Every run records an empty memory list | `server/src/modules/reviews/run-executor.ts:310`, `:433` |
| Cost NULL means unknown, 0 means free | `server/src/db/schema/runs.ts`, `cost_usd` |
| SPEC-08 estimates read the card numbers | `client/src/components/multi-agent/AgentChecklist/helpers.ts:15` |
| The local database has 36 completed runs, 2 of deleted agents, no CI runs, and 6 decided findings of 39 | read-only query, 2026-12-24 |

## Decisions (user, 2026-12-24)
| # | Category | Decision | ACs |
|---|---|---|---|
| D1 (Q1) | Data & loading | CI runs count in runs, cost and duration of the page and the agent Stats tab; the agent and skill cards stay local-only | AC-4 |
| D2 (Q2) | Display & sorting | "1 day" means the last 24 hours, not today since midnight as in the video | AC-1, AC-16 |
| D3 (Q3) | Edge cases | An accept rate is a "small sample" below 5 decided findings | AC-6 |
| D4 (Q4) | Size | One spec and one feature with all criteria (26, and AC-27 since rev 2), because AC-1 – AC-6 are shared | — |
| D5 | Edge cases | When every run of the current period has an unknown cost, the total is "—" and no difference is shown | AC-9 |
| D6 | Display & sorting | The total runs card gets a line of runs over time, as in the video | AC-27 |

No open clarification remains.

## Revisions
- rev 2 (2026-12-24): user answers after planning. AC-9 clarified (D5); AC-27 added (D6). AC-27 uses daily intervals for
  30 days, not the 7-day ones of AC-16: the oldest of those is only 2 days long and would draw a rise that did not happen.
