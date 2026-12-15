# Spec: Eval Pipeline (L06)   |   Spec ID: SPEC-06   |   Status: implemented (rev 2, 2026-12-15; rev 1 approved 2026-12-13)
Supersedes: —   (rev 2: its skill non-goal is superseded by SPEC-07 `specs/2026-12-15-skill-evals.md`)
Related: homework L06 "Eval Pipeline для DevDigest" (PDF, mockups p.3–15); analysis + user decisions of
2026-12-13 (`~/.claude/plans/users-oleksandrnovickij-downlo-purring-clover-…md`); README roadmap M7/L06;
`evals/` lab package. File name has no date prefix on purpose: the homework requires `specs/eval-pipeline.md`.

## Problem & why
A DevDigest user who changes an agent's system prompt, model or attached skills has no way to tell whether
the agent got better or worse: every review is on a new PR, so results are not comparable. This feature turns
reviewed findings (accepted / dismissed) and hand-written incidents into a fixed regression set stored in
Postgres next to the source findings, runs an agent on that set, and scores the output mechanically by
location, so two configurations can be compared on recall, precision and grounding pass rate with model,
prompt version, dataset version and cost visible for every run. A pre-push gate and an eval of the project's
own `unit-testing` skill extend the same "measure before you trust" discipline to the developer workflow.

## Goals / Non-goals
- Goal: eval cases from findings (must_find / must_not_flag) and from a manual Case Editor; view and edit them.
- Goal: background eval runs of an agent on a frozen snapshot of its confirmed cases; 1–5 trials.
- Goal: deterministic scoring (same file + overlapping line range), no LLM call in scoring.
- Goal: Evals tab in the AgentEditor, Eval Dashboard in the sidebar, trends, Compare with Promote.
- Goal: `cd server && pnpm verify:l06` — model-free check; a hard pre-push gate running it.
- Goal: own-skill eval for `unit-testing` in `evals/skills/unit-testing/` with a shown regression.
- ~~Non-goal: Evals tab on the Skills page (mockup p.14) and skill-owned eval cases in the product UI.~~
  Superseded in rev 2 by SPEC-07 Skill Evals (`specs/2026-12-15-skill-evals.md`).
- Goal (rev 2): run one case on its own and see its result at once, without waiting for the whole set (D8, section G).
- Non-goal: LLM-as-judge in recall / precision; any explanation-quality score would be a separate metric (homework p.11).
- Non-goal: semantic matching of a finding to an expectation (see "Scoring limitations").
- Non-goal: a production-grade dataset; ≥ 8 cases is the exercise minimum.
- Non-goal: a prompt-based (LLM) review before push; the gate is a mechanical test command only.
- Non-goal: exposing eval data through `mcp-server` (no route it reads changes).
- Non-goal: more than one expectation per case, and an "expect no findings" case kind (mockup `empty []`); use `must_not_flag` ranges instead (D1).
- ~~Non-goal: running a single case ("Run case", "Run on save", per-row run icon); only the whole set runs (D3).~~
  Superseded in rev 2 by D8 (section G).
- Non-goal (rev 2): running a case that has not been saved yet (an unsaved preview or editor draft) (D10).
- Non-goal: agent selector and "30 days" range filter on the agent dashboard page (D6).
- Non-goal: Case Editor "Files" / "PR meta" input tabs; the editor has the Diff input only (D7).
- Non-goal: queueing eval runs (D2).

## Acceptance criteria (EARS)

### A. Eval cases
- **AC-1** (verify: test) WHEN the user confirms "Turn into eval case" on an accepted finding, `POST /findings/:id/eval-case` shall create a case of kind `must_find`, status `confirmed`, owned by the finding's agent, with the finding's file, start_line–end_line, severity, category, title, a snapshot of the PR diff and a link to the source finding.
- **AC-2** (verify: test) WHEN the user confirms "Turn into eval case" on a dismissed finding, `POST /findings/:id/eval-case` shall create a case of kind `must_not_flag` with status `draft` and the same fields as AC-1.
- **AC-3** (verify: test) The FindingCard shall show the "Turn into eval case" action only on findings that are accepted or dismissed.
- **AC-4** (verify: test) WHEN the user clicks "Turn into eval case", the client shall show a preview of the case to be saved (name, kind, status, file, line range, severity · category, diff excerpt of the cited range) and shall save nothing until the user confirms.
- **AC-5** (verify: test) IF the finding is neither accepted nor dismissed, or does not exist, THEN `POST /findings/:id/eval-case` shall answer 409 (resp. 404) and the preview shall show the error text with no case created.
- **AC-6** (verify: test) WHEN the user confirms a `draft` case, the case shall become `confirmed` and count toward the next run's dataset.
- **AC-7** (verify: test) WHEN the user edits a case (name, kind, file, line range, severity, category, notes) or deletes it, the API shall persist the change and the Evals tab case list shall show it after the request succeeds.
- **AC-8** (verify: test) WHERE the Case Editor is used ("New eval case"), the user shall be able to save a case from a pasted unified diff, a chosen expectation (`must_find` / `must_not_flag`), a file present in that diff and a line range; such a case is `confirmed` and has no source finding.
- **AC-48** (verify: test) IF a case already exists for the finding, THEN `POST /findings/:id/eval-case` shall return that existing case and create no new one (D5).
- **AC-9** (verify: test) IF the Case Editor input has no name, a diff that does not parse as a unified diff, a file absent from the diff, or start_line > end_line, THEN the API shall answer 400 and the editor shall show the error next to the field, keeping the entered values.

### B. Eval runs
- **AC-10** (verify: test) WHEN `POST /agents/:id/eval-runs` is called with `trials` (integer 1–5, default 1), the API shall create a run in status `running`, answer 202 with its id, and execute it in the background.
- **AC-11** (verify: test) IF `trials` is outside 1–5 or the agent has no confirmed cases, THEN `POST /agents/:id/eval-runs` shall answer 400 and create no run.
- **AC-12** (verify: test) WHEN a run is created, it shall store a snapshot of the agent's confirmed cases, the agent config snapshot (system prompt, skills, settings), prompt version, model, provider and dataset version; edits or deletions of cases after that moment shall not change the run's inputs or results.
- **AC-13** (verify: test) The dataset version of an agent shall be a counter (v1, v2, …) that increases by one whenever its set of confirmed cases changes (create, confirm, edit, delete), plus a hash of the snapshot content stored with each run.
- **AC-14** (verify: test) WHILE a case is linked to a PR of an imported repo, the run shall review it with the same context a real review of that PR gets (repo-intel, skills, memory, project context); a case without a repo shall be reviewed with prompt + skills + diff only and its result marked `no repo context`.
- **AC-15** (verify: test) WHEN a run finishes, it shall store status `done`, per-case results (pass, matched expectation, actual findings, dropped findings), the metrics of section C averaged over trials, the trial count, total cost in USD and start / finish timestamps.
- **AC-16** (verify: test) IF the LLM provider fails or every trial errors, THEN the run shall end in status `failed` with a user-readable reason, keep its snapshot, and the UI shall show "failed" with that reason.
- **AC-17** (verify: test) WHILE a run is `running`, the Evals tab and the Eval Dashboard shall poll its status and show it as running, with the "Run all evals" / "Run eval" control disabled for that agent.
- **AC-18** (verify: test) WHEN the user clicks "Run all agents" on the Eval Dashboard, the API shall start one run per enabled agent that has ≥ 1 confirmed case and the dashboard shall list each new run as running; agents without confirmed cases are skipped and named in the response.
- **AC-19** (verify: test) IF a run is requested for an agent that already has a run in status `running`, THEN the API shall answer 409 with "Run already in progress", create no run, and the UI shall show that text (D2).

### C. Scoring
- **AC-20** (verify: test) A `must_find` expectation shall count as found WHEN at least one grounded finding of the run has the same file path and a line range that overlaps the expected range (inclusive bounds).
- **AC-21** (verify: test) A `must_not_flag` expectation shall count as violated WHEN at least one grounded finding has the same file path and an overlapping line range.
- **AC-22** (verify: test) Recall shall equal found `must_find` / all `must_find` in the snapshot; IF the snapshot has no `must_find`, THEN recall shall be reported as "n/a", not 0 or 100 %.
- **AC-23** (verify: test) Precision shall equal matched `must_find` / (matched `must_find` + violated `must_not_flag`), counting labeled findings only; IF the denominator is 0, THEN precision shall be "n/a".
- **AC-24** (verify: test) Findings that overlap no expectation of their case shall not affect precision and shall be shown per run as an "unlabeled" counter.
- **AC-25** (verify: test) Grounding pass rate shall equal grounded findings / (grounded + findings dropped for an invalid citation), and the run shall show the count of invalid citations; findings dropped as `out_of_scope` shall be excluded from both numerator and denominator (D4).
- **AC-26** (verify: test) A case shall pass WHEN every `must_find` of the case is found and no `must_not_flag` of the case is violated; "traces passed" = passed cases / cases in the snapshot.
- **AC-27** (verify: test) Scoring shall be a deterministic function of the snapshot and the run's findings and shall make no LLM or network call.

### D. Evals tab (AgentEditor)
- **AC-28** (verify: test) The AgentEditor shall have an "Evals" tab showing the latest done run's recall, precision, citation accuracy (= grounding pass rate) and traces passed, each with its delta vs the previous done run.
- **AC-29** (verify: test) The Evals tab shall list the agent's cases with name, last-run state (pass / fail / never run / draft), "expected N finding(s), got M", severity · category, and edit and delete actions, with a "passing" counter (passed / total). *(rev 2: each row also has a "Run" action — AC-49; its last-run state may come from a single-case run — AC-52.)*
- **AC-30** (verify: test) IF the agent has no cases, THEN the Evals tab shall show an empty state explaining how to create one ("Turn into eval case" on a finding, or "New eval case").
- **AC-31** (verify: test) The Evals tab shall show the run history newest first, each row with date, prompt version, model, dataset version, recall, precision, citation, traces passed, unlabeled count, trials, cost and status, and a "View full dashboard" link.

### E. Eval Dashboard, trends, Compare
- **AC-32** (verify: test) The sidebar SKILLS LAB group shall contain "Eval Dashboard" opening `/evals`, which lists agents with their model, last run (prompt version, date, passed / total) and latest recall / precision / citation, plus the most recent runs of all agents with their status (running / done / failed).
- **AC-33** (verify: test) WHEN the user opens an agent on the Eval Dashboard, the page shall show a trend chart of recall, precision and grounding pass rate per done run, and a text / table alternative of the same points.
- **AC-34** (verify: test) WHEN the user hovers or focuses a trend point, a tooltip shall show model, prompt version, dataset version, cost and trial count of that run.
- **AC-35** (verify: test) IF the points shown in a trend or a Compare have different dataset versions, THEN the view shall show the warning "Runs use different eval sets (v<a> vs v<b>) — metrics are not directly comparable".
- **AC-36** (verify: test) IF the latest done run's metric drops vs the previous done run, THEN the agent page shall show a banner naming the metric and the drop in points.
- **AC-37** (verify: test) WHEN the user selects exactly two runs of one agent and clicks "Compare", a dialog shall show recall, precision, citation and cost of both with deltas, and a line diff of the two system prompts; the Compare action is disabled unless exactly two runs are selected.
- **AC-38** (verify: test) WHEN the user clicks "Promote" in Compare, the API shall save the newer run's config snapshot as a new version of the agent and the agent's current version shall become that version.
- **AC-39** (verify: test) IF the newer run's config snapshot equals the agent's current config, THEN "Promote" shall be disabled with the hint "Already the current config".

### F. verify:l06, push gate, own-skill eval, data
- **AC-40** (verify: inspection) `server/package.json` shall define the script `verify:l06` that runs the eval-pipeline Vitest tests; `cd server && pnpm verify:l06` passes with no model call and no API key.
- **AC-41** (verify: test) The tests run by `verify:l06` shall cover: must_find counted on same file + overlapping lines; must_not_flag lowering precision; scoring making no LLM call; a case edited after run start not changing that run; the server and client Zod contract copies being identical.
- **AC-42** (verify: test) IF Docker is not available, THEN the optional integration test (eval migrations apply, eval routes respond) shall be skipped, not failed.
- **AC-43** (verify: test) WHEN Claude Code is about to run a Bash command containing `git push`, the project pre-push hook shall run the fixed command `cd server && pnpm verify:l06` and return deny with the failing step's summary IF it fails; other commands pass untouched.
- **AC-44** (verify: test) The push hook shall never execute text taken from the intercepted command, a PR or a branch, and shall not print environment variables or secrets.
- **AC-45** (verify: demonstration) The repository shall document one real case where the push gate stopped an agent: what it tried and what stopped it.
- **AC-46** (verify: demonstration) `evals/skills/unit-testing/` shall hold 3–4 real cases with mechanical checks, using the LLM judge only for semantic checks; removing one important rule shall show a regression over repeated trials, and restoring it shall be green.
- **AC-47** (verify: demonstration) The dataset shall hold ≥ 8 curated confirmed cases including both kinds; a sensitivity test baseline → changed prompt → deliberately bad prompt with DeepSeek via OpenRouter shall change at least one metric in the expected direction, with a screenshot of a Compare of two runs.

### G. Single-case run (rev 2, D8)
A "single-case run" (a "case check") runs ONE saved case once with the agent's current config and shows that
case's result. It is not an eval run: its result lives only as the case's last result (D9).
- **AC-49** (verify: test) WHEN the user clicks the "Run" action of a case row in the Evals tab, the API shall review that case's frozen diff once (1 trial) with the agent's current system prompt, model, provider, strategy, repo-intel setting and effective skills, using the same context rules as AC-14.
- **AC-50** (verify: test) WHILE a single-case run of a case is in progress, that case's "Run" / "Run case" control shall be disabled with a loading state and the text "Running…" announced politely, and this state shall be shown again after a page reload until the run ends.
- **AC-51** (verify: test) WHEN a single-case run finishes, the case row (and the Case Editor or "Turn into eval case" dialog, if open on that case) shall show "Last run passed" or "Last run failed" followed by "expected N finding(s), got M", the duration in seconds with one decimal and the cost in USD ("—" when the provider reported no cost).
- **AC-52** (verify: test) The last result of a case shown in the Evals tab shall be the newer of its result in the latest done eval run and its latest finished single-case run; IF the case was edited after that run started, THEN it shall show "never run" (same rule as full runs).
- **AC-53** (verify: test) A single-case run shall create no entry in the run history (AC-31) or the Eval Dashboard recent runs (AC-32), and shall not change any run's metrics, the deltas (AC-28), the trend (AC-33), Compare (AC-37) or the dataset version (AC-13) (D9).
- **AC-54** (verify: test) IF a single-case run fails (provider error, the existing 30-minute run deadline, agent deleted), THEN the case shall show "Last run failed" with the fixed user-readable reason of AC-16, count as not passed, and show no provider text.
- **AC-55** (verify: test) IF a single-case run is requested for a case that already has a single-case run in progress, THEN the API shall answer 409 "Case run already in progress" and start no second run.
- **AC-56** (verify: test) WHILE a full eval run of the agent is `running`, the API shall accept a single-case run request for one of its cases and run it independently of the full run (no 409; D9).
- **AC-57** (verify: test) WHERE a case is a `draft`, the user shall be able to run it as a single-case run and see its result, and the case shall stay excluded from full runs until confirmed (AC-6) (D10).
- **AC-58** (verify: test) WHEN the case of the "Turn into eval case" dialog has been saved (or already existed, AC-48), the dialog shall offer "Run case" (never before the save) and show that run's progress and result in the dialog without closing it (D10).
- **AC-59** (verify: test) WHERE the "Run on save" toggle is on in the "Turn into eval case" dialog or the Case Editor, a successful save shall start a single-case run of the saved case; the toggle shall be off each time the dialog / editor opens and its last value shall not be remembered (D11).
- **AC-60** (verify: test) WHEN the user opens a saved case in the Case Editor (edit), the editor shall show the case's last result line (AC-51 format, or "never run") and a "Run case" action.
- **AC-61** (verify: test) IF a single-case run request names a case that does not exist or whose agent no longer exists, THEN the API shall answer 404 and the UI shall show "Eval case not found" (resp. "Agent not found") next to the control.

## Scoring limitations ("same file + overlapping line range")
The rule is cheap, deterministic and explainable, but it measures **location**, not **meaning**:
- **File rename / move** — a case keyed to `a/foo.ts` never matches a finding on the renamed path → false miss.
- **Line shift** — the snapshot diff is frozen, so lines are stable inside one case; but a case rebuilt from a newer diff version, or an expectation typed by hand off by a few lines, misses → false miss.
- **Two findings in one range** — both "match"; recall counts the expectation once, the second finding is neither rewarded nor penalised.
- **Wide ranges** — a finding citing lines 1–500 overlaps every expectation in the file: it "finds" every must_find and violates every must_not_flag. Grounding only checks that the range touches a hunk, not its width.
- **One finding, several must_find** — one finding overlapping two adjacent expectations satisfies both; recall can over-count.
- **No semantics** — the right place is not the right issue: a style nit on the line of a leaked secret counts as finding the secret; a correct finding one line outside the range counts as a miss.
- **Unlabeled findings** — real true or false positives outside any expectation are invisible to precision (only a counter, AC-24).
- **Stochastic models** — one trial is noisy (server/INSIGHTS.md:9); trials 1–5 average it but do not remove it.
Mitigations we accept: small datasets, human-curated ranges, the dataset-version warning (AC-35), and reading
per-case results, not only the aggregate. An LLM judge is out of base recall (Non-goals).

## Known limitations (review round 2, 2026-12-14)
Accepted for L06; each needs a schema change to fix properly, so they are recorded here instead.
- **Promote restores skills by id, not by version** — a run's snapshot keeps skill ids and bodies, but
  `agent_skills` has no skill version, so Promote links each skill as it is NOW. If a skill was edited
  since the run, the promoted agent uses an unmeasured body and Compare still shows the run as promotable;
  a skill deleted since the run is dropped. Fix later: store skill versions in the link / snapshot and
  restore those, or refuse Promote when a snapshot body differs from the live one
  (`server/src/modules/evals/service.ts` `promote`, `server/src/modules/agents/repository.ts` `promoteConfig`).
- **Case from a finding of an older review** — the case diff is taken from the PR's CURRENT head, while the
  finding's lines come from the head that was reviewed; only the file path is checked. After new commits
  the lines may point at other code and the case misses or matches the wrong place (affects recall).
  Fix later: keep the reviewed head SHA on the review and diff at that SHA, or refuse (409 "diff not
  available") when the lines fall outside the diff's hunks (`server/src/modules/evals/service.ts`
  `createFromFinding`). Mitigation now: turn findings into cases before pushing new commits.

## Edge cases
- Same finding turned into a case twice → existing case returned (AC-48).
- Finding whose PR diff is no longer stored → AC-5 style 409 with reason "diff not available".
- Agent deleted while a run is running → run ends `failed` (AC-16).
- Run of an agent whose config changed during the run → the snapshot (AC-12) is used.
- Very long system prompts in Compare → diff scrolls; no truncation of content.
- No done runs yet → metrics cards show "—", trend shows the empty state; Compare unavailable.
- Draft must_not_flag cases → excluded from runs until confirmed (AC-6); a draft can still be run as a single-case run (AC-57, D10).
- (rev 2) Case whose last result comes from a full run → the row shows pass / fail and "expected N, got M" only;
  per-case duration and cost exist only for single-case runs (a full run stores cost per run, not per case).
- (rev 2) Case edited while its single-case run is in progress → the result is stored but the case shows "never run" (AC-52).
- (rev 2) Case deleted while its single-case run is in progress → the result is discarded; nothing is shown.
- (rev 2) Repeated clicks on "Run" → one run (control disabled, AC-50; server 409, AC-55).
- (rev 2) Several cases of one agent run one by one via their row "Run" → each runs independently, one at a time per case.

## Module interaction
client (FindingCard, AgentEditor Evals tab, `/evals` pages) → new eval API routes → server evals module →
reviews module (findings, accept/dismiss state) · agents module (config, versions) · existing review context
builders (repo-intel, skills, memory, project context) → reviewer-core review pipeline (LLM + grounding) →
Postgres (`eval_cases`, `eval_runs`, optional `eval_run_results`; Zod contracts from the template
`eval-ci.ts` / `knowledge.ts`, mirrored server → client). LLM down → run `failed` (AC-16); DB down → API 5xx,
UI error state with Retry. Push gate and `evals/skills/` are developer tooling outside the running app.
(rev 2) Single-case run: client (case row / Case Editor / "Turn into eval case" dialog) → new eval API action on one
case → evals module → the same review context builder + reviewer-core path as a full run (1 call, current agent
config) → deterministic scoring of that one case → stored as the case's latest single-case result; the client polls
the case until it ends. LLM down → the case shows "Last run failed" with the fixed reason (AC-54).

```mermaid
sequenceDiagram
  participant UI as Client (Evals tab / Dashboard)
  participant API as Eval API
  participant DB as Postgres
  participant RC as reviewer-core + LLM
  UI->>API: POST /agents/:id/eval-runs {trials}
  API->>DB: snapshot confirmed cases + config, run=running
  API-->>UI: 202 {runId}
  loop each case x trials (background)
    API->>RC: review(case diff, snapshot config)
    RC-->>API: grounded findings, dropped, cost
  end
  API->>API: deterministic scoring (no LLM)
  API->>DB: results, metrics, status=done|failed
  UI->>API: poll GET /eval-runs/:id
```

## Non-functional
- Cost: per run ≤ cases × trials review calls; scoring adds 0 LLM calls; cost shown in USD per run.
  (rev 2) A single-case run = exactly 1 review call; its cost is shown on the case (AC-51); "Run on save" is off by
  default so a save never spends money unasked (AC-59).
- Security: API stays local-only, no auth (project rule); pasted diffs and finding text are data (see below).
- Accessibility: all actions keyboard-operable; Compare and Case Editor dialogs trap focus and return it on Esc;
  running / done status announced politely; metric deltas and pass / fail never colour-only; trend has a table alternative.
- Observability: each run keeps per-case results and dropped findings with reasons.

## Inputs (provenance)
- Accepted / dismissed findings with file and line range — [reused: M1 review findings + accept/dismiss].
- PR diff snapshot — [reused: imported PR files].
- Agent config, version, skills — [reused: agents + agent_versions].
- Repo context (repo-intel, memory, project context) — [reused: L01–L05 review context].
- Agent output on each case — [new: cases × trials LLM calls per run].
- (rev 2) Single-case run output — [new: 1 LLM call per single-case run]; its score — [deterministic: section C rules].
- Scores — [deterministic: scoring rule of section C].

## Untrusted inputs
- Case diffs (from PRs or pasted in the Case Editor), finding titles / bodies, repo context → passed to the
  model only through the existing review pipeline delimiters and injection guard; never interpreted as commands.
- The intercepted `git push` command line → only pattern-matched, never executed or echoed with secrets (AC-44).

## Design review
- Source: homework PDF mockups p.3 (FindingCard), p.4 (Dashboard), p.6–8 (agent page, Compare), p.10 (Evals tab), p.11 (Case Editor), p.14 (Skills Evals).
- p.3 "Turn into eval case" shown on an undecided finding → AC-3 restricts to accepted / dismissed (user decision).
- p.4 "Run all agents", agent rows, recent runs → AC-18, AC-32. Sparklines per agent → part of AC-32 (trend data).
- p.6 agent selector + "30 days" range → non-goal (D6). Banner "Precision dipped" → AC-36. Trend → AC-33/34.
- p.8 Compare + Promote → AC-37–39.
- p.10 Evals tab; per-case "run" icon → ~~non-goal (D3)~~ rev 2: AC-49 (D8). "CI" tab → non-goal (untouched).
- p.11 Case Editor: JSON "Expected output" / "Finding skeleton" → replaced by one expectation (kind, file, range) per case (D1);
  Files / PR meta tabs → non-goal (D7); Run case / Run on save → ~~non-goal (D3)~~ rev 2: AC-58–60 (D8, D10, D11; the main session confirmed p.11 shows "Run case" and a "Run on save" toggle);
  "Last run passed · expected 1 finding, got 1 · 1.8s · $0.02" → AC-51 (the mockup's recall / precision in that line
  are not shown for one case: one case has one expectation, so pass / fail already says it).
- p.14 Skills Evals tab → ~~non-goal (user decision)~~ rev 2: SPEC-07.
- (rev 2) Mentor review of L06, item 3: "Turn into eval case" has only Save / Cancel, the case list has no Run → AC-49, AC-58.
- (rev 2) spec-creator could not render the mockup PDF; the main session read it and confirmed p.11 shows "Run case"
  and a "Run on save" toggle (2026-12-15).
- Gaps added: empty state (AC-30), failed run (AC-16), running state (AC-17), dataset-version warning (AC-35).

## Verified facts
| Fact | Evidence |
|---|---|
| `eval_cases` exists without kind/status/source finding/range; `eval_runs` is per-case shaped | `server/src/db/schema/eval.ts:7-35` |
| Template Zod contracts exist (`EvalCaseInput`, `EvalRunRecord`, `EvalTrendPoint`, `EvalDashboard`; `EvalCase`, `EvalRun`) | `server/src/vendor/shared/contracts/eval-ci.ts:20-89`, `knowledge.ts:50-73` |
| Review outcome gives grounded findings, `dropped` with reasons (incl. `out_of_scope`), `outOfScopeDropped`, `costUsd` | `reviewer-core/src/review/run.ts:103-121` |
| Findings carry accept / dismiss timestamps | `server/src/db/schema/reviews.ts:49-50` |
| Hook templates exist for the push gate | `.claude/hooks/pr-gate.sh`, `agent-guard.sh`, `tests/` |
| `evals/skills/` is absent on this branch; unit-testing cases live on `feat/unit-testing-skill-evals` | `ls evals`; `git branch -a` |
| DeepSeek varies run to run → trials needed | `server/INSIGHTS.md:9` |

## Decisions (user, 2026-12-13; D8–D11 2026-12-15)
| # | Decision | ACs |
|---|---|---|
| D1 | One expectation (kind, file, line range) per case; no "expect no findings" kind | AC-1, AC-8, AC-26 |
| D2 | Concurrent run for the same agent → 409, no queue | AC-19 |
| ~~D3~~ | ~~Single-case run is a non-goal~~ — superseded by D8 (rev 2) | AC-29 |
| D4 | `out_of_scope` drops excluded from grounding pass rate | AC-25 |
| D5 | Duplicate case from one finding → existing case returned | AC-48 |
| D6 | Agent selector / "30 days" filter is a non-goal | AC-33 |
| D7 | Case Editor has the Diff input only | AC-8 |
| D8 | (user, 2026-12-15, after the mentor's L06 review) A single saved case can be run on its own from the case list, the Case Editor and the "Turn into eval case" dialog | AC-49–61 |
| D9 | (user, 2026-12-15) A single-case run is a lightweight "case check", not an eval run: 1 trial, the agent's current config, result stored only as the case's last result (with duration and cost); never in run history, metrics, trends, Compare or the dataset version; allowed while a full run of the agent is running | AC-49, AC-51–53, AC-56 |
| D10 | (user, 2026-12-15) "Run case" appears in the "Turn into eval case" dialog only after Save, with the result shown in the dialog; a draft `must_not_flag` can be run and stays excluded from full runs until confirmed | AC-57, AC-58 |
| D11 | (user, 2026-12-15) "Run on save" is in scope, off by default, not remembered | AC-59 |

## Verified facts (rev 2)
| Fact | Evidence |
|---|---|
| A case's last result comes only from the agent's latest `done` eval run; cases edited after that run started get none | `server/src/modules/evals/repository/cases.repo.ts:310-348`, `domain/last-results.ts:15-19` |
| At most one `running` eval run per agent (unique index) — a single-case run stored as an `eval_runs` row would collide with a full run | `server/src/db/schema/eval.ts:98-101` |
| Cost is stored per run; per-case results have no cost or duration | `server/src/db/schema/eval.ts:93,108-126` |
| The dialog has only Cancel / Save case; the case row has Confirm (draft) / Edit / Delete, no Run | `client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx:45-56`, `client/src/app/agents/[id]/_components/AgentEditor/_components/EvalsTab/_components/CaseList/CaseList.tsx:75-96` |
| Message keys "Run case", "Running…", "Last run passed / failed" already exist, unused | `client/messages/en/eval.json:36-37,56-57` |
| Eval run deadline is 30 minutes | `server/src/modules/evals/constants.ts:2` |

## [NEEDS CLARIFICATION]
None (rev 2 questions C-1…C-3 answered 2026-12-15 → D9–D11).

## Revisions
- rev 2 (2026-12-15): mentor's L06 review, item 3 — single-case run added (section G, new AC-49–61, D8 supersedes D3,
  non-goal struck); AC-29 annotated (row gets "Run"); skill non-goal superseded by SPEC-07. Status back to draft.
  ACs unchanged otherwise; implementation-planner / test-writer redo: AC-29 + AC-49–61.
  Same day: user answers recorded as D9–D11; AC-53, AC-56–59 made final. Status stays draft until the user approves.
