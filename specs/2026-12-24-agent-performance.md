# Spec: Agent Performance and usage stats   |   Spec ID: SPEC-10   |   Status: approved (rev 4)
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
| Video frames, all three views: date range next to the period choice, "30 days · Sep 11 – now" | AC-28 |
| Video frames: total in the centre of the rings, "$0.21", "44" | AC-29, AC-30 |
| Video frames and design N11: ring on the accept rate card of the page | AC-31 |
| Video frames, all three views: "based on 1 local finding" under the accept rate | AC-32 |
| Video frames: 24-hour time in the range and the run history | AC-28, AC-34 |
| Video frames and design N11: icon of each agent in the table and on the most active card | AC-33 |
| Video frames, both Stats tabs: count and share in the category legend, "security 1 · 50%" | AC-35 |
| Video frames, both Stats tabs: all five categories in the legend, "perf 0 · 0%" | AC-36 |
| Video frames: grey line under "Most-used skills"; caption under "Used by 2 agents" | **cut**: see Non-goals |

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
- Non-goal (cut, first named in rev 3): the small line in the "Total runs" tile and the average cost difference to the previous
  period on the agent Stats tab. The page has a line (AC-27) and a total cost difference (AC-9).
- Non-goal (rev 3): changing the agent icons outside the page, that is on agent cards, in the editor header and on the skill Stats tab.
- Non-goal (cut, rev 4): the grey explanation line under "Most-used skills" on the agent Stats tab and the small caption under
  "Used by 2 agents" on the skill Stats tab. Their text is not legible in the video frames (D12).
- Non-goal (cut, rev 4): the four other small grey texts of the video (under the skill list, under the severity legend, beside
  "billed" and under "Pull frequency"). They cannot be read reliably (D15).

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
- **AC-28** (verify: test) WHILE a view shows loaded stats, it shall show next to the period choice the period and its real start in
  the browser's time zone: "30 days · Nov 24 – now", "7 days · Dec 17 – now", and with the 24-hour time for one day,
  "1 day · Dec 23 14:20 – now". *(new in rev 3)*
- **AC-32** (verify: test) The view shall show under its accept rate, also when the rate is "—", the caption
  "based on {n} decided local findings", with "finding" for 1: "based on 0 decided local findings",
  "based on 1 decided local finding", "based on 6 decided local findings" (D9, D10). *(new in rev 3)*
- **AC-34** (verify: test) The view shall show every time of day in 24-hour format, from "00:00" to "23:59", in the places listed under
  "Times of day" (D11). *(new in rev 3)*

Times of day (AC-34):
- Page: the start of the range for 1 day; the intervals of the runs line for 1 day (text for screen readers); the full time of the
  last run in the tooltip.
- Agent Stats tab: the start of the range for 1 day; the intervals of findings by severity for 1 day; the time column of the run
  history and the same time in the accessible names of "View trace" and "Open in GitHub".
- Skill Stats tab: the start of the range for 1 day.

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
- **AC-29** (verify: test) WHERE a cost split has a ring, the centre of the ring shall show the known total cost of the period, in the
  same format as the total cost card. *(new in rev 3)*
- **AC-31** (verify: test) WHERE the page has an accept rate, the accept rate card shall show a ring filled to that rate.
  *(new in rev 3)*
- **AC-33** (verify: test) The page shall show the processor icon before each agent's name in the table and on the most active card, in
  the colour that agent has in the "Cost by agent" ring (D8). *(new in rev 3)*

### Both Stats tabs
- **AC-30** (verify: test) WHERE a Stats tab has the "Findings by category" ring, the centre of the ring shall show the total number of
  findings in it. *(new in rev 3)*
- **AC-35** (verify: test) WHERE a Stats tab has the "Findings by category" ring, its legend shall show for each category the count
  and the share of the ring's total as a whole percent, for example "security 1 · 50%". *(new in rev 4)*
- **AC-36** (verify: test) WHERE a Stats tab has the "Findings by category" ring, its legend shall list all five categories in the
  order security, bug, perf, style, test, those without findings as "perf 0 · 0%". *(new in rev 4; D13)*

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

Added in rev 3:
- Range: it belongs to the numbers on screen. It moves on when they are reloaded, stays when a reload fails, and is absent while
  the first load runs or has failed. A period without runs still shows its range.
- Runs without a known cost: the centre shows the known total only; the total cost card already names the runs left out (AC-5).
- All known costs are 0, no known cost, or no findings: no ring, so no centre total.
- Rounding: the parts of the legend may differ from the centre total in the last digit.
- Long total, for example "$1234.56": it stays inside the ring.
- Accept rate 0%: an empty ring. No decided findings: "—" without a ring, with the caption for 0.
- 1 to 4 decided findings: the fraction and "small sample" of AC-6 stay, and the caption repeats the count (D9).
- Midnight is "00:00", never "24:00", also when the browser language uses 12-hour time.
- Icon of an agent without a part in the ring (no known cost, or all costs 0): the neutral text colour.
- More agents than ring colours (7): colours repeat, in the icons as in the ring. The row "Deleted agents" has no icon.

Added in rev 4, "Findings by category" on both Stats tabs:
- No findings at all: the current text stays ("No local findings in this period." on the agent tab, "No findings from runs that used
  this skill yet." on the skill tab), without a ring and without five zero rows (D14).
- Rounding: each share is rounded on its own, so the shares can add up to 99% or 101%. They are not adjusted. A category with
  findings but under 0.5% shows its count and "0%", for example "style 1 · 0%".
- A category with 0 has a legend row but no part in the ring. One category with all findings fills the whole ring and shows "100%".
- A stored category outside the five: its row follows the five, so that the counts still add up to the centre total.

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

- `AgentPerf`, `AgentStats` and `SkillStats` are served. New fields are additions, no field is removed. Without `period` the agent and
  skill stats endpoints use 30 days. Rev 3 adds no endpoint and no stored data.
  Rev 4 adds none either, and no field.
- Skill stats keep counting local runs only: a CI run does not record its skills.
- GitHub slow or down: only "Sync CI" is affected (AC-23). Stats never wait for it.

## Non-functional
- Performance: with 10 000 runs and 50 000 findings in the workspace, `GET /agents/performance?period=30` answers within 500 ms on the
  developer's machine (analysis: measured once on generated data in a separate database).
- Cost: no model calls.
- Accessibility: every chart has the same numbers as text; severity and category are never shown by colour alone; the period choice
  and all links work from the keyboard; the result of "Sync CI" is announced politely, its failure as an alert.
  Rev 3: the range, the centre totals and the caption are text that a screen reader reads once. Agent icons, ring drawings and the
  number inside an accept rate ring are decorative and hidden from it, in all three views: the text beside them says the same.
  Rev 4: a screen reader reads every legend row, also those with 0, as text: category, count, share. The ring stays hidden from it.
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

Rev 3, details found by the final verification of rev 2:

| Detail | Page | Agent Stats tab | Skill Stats tab |
|---|---|---|---|
| Date range | AC-28 | AC-28 | AC-28 |
| Total in the ring | AC-29 | AC-30 | AC-30 |
| Ring at the accept rate | AC-31 | exists | exists |
| "based on" caption | AC-32 | AC-32 | AC-32 |
| Agent icons | AC-33 | no agent list | unchanged |
| 24-hour time | AC-34 | AC-34 | AC-34 |

- Video: "1 day" starts at midnight → the range shows our real start, 24 hours ago (D2).
- Video: "based on 1 local finding" → ours says "decided", because findings without a decision are left out of the rate.
- Video: one icon shape in different colours; design: a different shape and colour per agent. Neither says where they come from → the colour of the cost ring (D8).
- Design: line and cost difference on the agent Stats tab → non-goal.
- Video, not included (cuts): the "small sample" label under the category ring of the skill Stats tab, coloured agent icons on that
  tab, and the sort arrow in the "Accept" column header.
- The run trace drawer is shared with other pages → its times stay as they are.

Rev 4, details found by the final verification of rev 3:
- Video: the legend has the same five rows in the same order on both Stats tabs → AC-35, AC-36. The agent tab already shows the share
  (AC-17); the skill tab showed only the count.
- Video: the ring draws thin parts for categories with 0 → rejected: a part that stands for nothing is misleading.
- Video, not included (cuts): the line under "Most-used skills" and the caption under "Used by 2 agents".
- Video, four more small grey texts, hardly legible: a line under the skill list ("… Oct 11"), a line under the severity legend (it
  starts with the number of findings), a text beside "billed" on the average cost card, a caption under "Pull frequency".
  Not included: cuts (D15).

## Verified facts
| Fact | Evidence |
|---|---|
| Agents have no icon or colour in the data; cards, editor header and skill Stats tab draw the same processor icon | `server/src/db/schema/agents.ts:8`; `AgentCard.tsx:35`, `client/src/app/agents/[id]/page.tsx:112`, skill `StatsTab.tsx:82` |
| Ring colours go by position, 7 in turn; an agent without known cost has no part | `CostPanel.tsx:28`; `costSplit` in `server/src/modules/agents/domain/stats.ts:296` |
| Both Stats tabs already have a ring at the accept rate; it prints the percentage a second time | agent `StatsTiles.tsx`, skill `StatsTab.tsx`; `client/src/vendor/ui/primitives/CircularScore.tsx:43` |
| There are five finding categories: bug, security, perf, style, test; the stored column is free text | `server/src/vendor/shared/contracts/findings.ts:14`, `server/src/db/schema/reviews.ts:40` |
| Both tabs share one legend. The agent tab passes a "count · share" format, the skill tab uses the default, the count only. Categories without findings are missing, because the queries group existing findings | `client/src/components/stats/CategoryDonut.tsx`; `StatsPanels.tsx:20`, skill `StatsTab.tsx:97`; `server/src/modules/agents/repository/stats.repo.ts:182`, `server/src/modules/skills/repository.ts:326` |
| A CI import stores a run with cost, duration and severity counts, but no findings, tokens or skills; every run records an empty memory list | `insertCiRun` in `server/src/modules/ci/repository.ts`, `server/src/db/schema/ci.ts`; `server/src/modules/reviews/run-executor.ts:310`, `:433` |
| Cost NULL means unknown, 0 means free | `server/src/db/schema/runs.ts`, `cost_usd` |
| SPEC-08 estimates read the card numbers | `client/src/components/multi-agent/AgentChecklist/helpers.ts:15` |

Facts about the state before the feature are in rev 2 (git), about the 12-hour time before AC-34 in rev 3 (git).

## Decisions (user, 2026-12-24)
| # | Category | Decision | ACs |
|---|---|---|---|
| D1 (Q1) | Data & loading | CI runs count in runs, cost and duration of the page and the agent Stats tab; the agent and skill cards stay local-only | AC-4 |
| D2 (Q2) | Display & sorting | "1 day" means the last 24 hours, not today since midnight as in the video | AC-1, AC-16 |
| D3 (Q3) | Edge cases | An accept rate is a "small sample" below 5 decided findings | AC-6 |
| D4 (Q4) | Size | One spec and one feature with all criteria (26, and AC-27 since rev 2), because AC-1 – AC-6 are shared | — |
| D5 | Edge cases | When every run of the current period has an unknown cost, the total is "—" and no difference is shown | AC-9 |
| D6 | Display & sorting | The total runs card gets a line of runs over time, as in the video | AC-27 |
| D7 | Display & sorting | The four details of the video and design (range, ring totals, accept rate ring and caption, agent icons) are added | AC-28 – AC-33 |
| D8 | Display & sorting | Agents share one icon; its colour is the one of the agent's part of the "Cost by agent" ring, so it can change with the period | AC-33 |
| D9 | Display & sorting | The caption is always shown, as in the video, also with 0 and with 1 to 4 decided findings | AC-32 |
| D10 | Display & sorting | The caption is on the page and on both Stats tabs | AC-32 |
| D11 | Display & sorting | Times of day are in 24-hour format everywhere on the three views, not only in the range | AC-28, AC-34 |
| D12 | Display & sorting | Share and all five categories are added to the category legend of both Stats tabs; the line under "Most-used skills" and the caption under "Used by" are cut | AC-35, AC-36 |
| D13 (C1) | Display & sorting | The legend has a fixed order, as in the video | AC-36 |
| D14 (C2) | Edge cases | Without findings the current text stays, with no zero rows | Edge cases |
| D15 (C3) | Display & sorting | The four other grey texts of the video are cut: they cannot be read reliably | Non-goals |

No open clarification remains.

## Revisions
- rev 4 (2026-12-24): two details of the category legend that rev 3 neither had nor listed as cuts (D12). New: AC-35, AC-36. No earlier
  AC changed: AC-17 and AC-30 stay as they are. Two more cuts are named under Non-goals. Approved by the user
  2026-12-24 with the answers D13 – D15.
- rev 3 (2026-12-24): details of the video and design that rev 2 neither had nor listed as cuts (D7), with the user's answers
  (D8 – D11). New: AC-28 – AC-34. No earlier AC changed; the time of AC-16, AC-18 and AC-27 is now shown in 24-hour format (AC-34).
  Cuts are now named under Non-goals and Design review. Approved by the user 2026-12-24.
- rev 2 (2026-12-24): user answers after planning. AC-9 clarified (D5); AC-27 added (D6). AC-27 uses daily intervals for
  30 days, not the 7-day ones of AC-16: the oldest of those is only 2 days long and would draw a rise that did not happen.
