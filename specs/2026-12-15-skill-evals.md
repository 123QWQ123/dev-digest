# Spec: Skill Evals (Evals tab on the Skills page)   |   Spec ID: SPEC-07   |   Status: implemented (2026-12-15)
Supersedes: SPEC-06 `specs/eval-pipeline.md` — Goals / Non-goals, "Non-goal: Evals tab on the Skills page (mockup p.14)
and skill-owned eval cases in the product UI" (struck through there in SPEC-06 rev 2).
Related: SPEC-06 Eval Pipeline (cases, runs, scoring rules C, single-case run G — reused here); mentor's review of
the L06 homework, item 4; homework PDF mockup p.14 (SkillEditor Evals tab); `docs/skills-control-experiment.md`
(prior art: a skill measured on a fixture diff with / without it).

## Problem & why
A DevDigest user who edits a skill (a review rubric attached to agents) cannot tell whether the edit helped: the
only eval today is per agent, so a skill is measured only mixed into one agent's whole prompt and other skills,
and its cases belong to that agent. This feature gives a skill its own regression cases and runs them so the skill
is tested on its own, with its own metrics and run history, on the Skills page — the same "measure before you
trust" loop SPEC-06 gives agents. A skill alone is not a reviewer, so every run wraps it in a host agent's prompt
and model with this skill as the only attached skill (D1).

## Goals / Non-goals
- Goal: skill-owned eval cases (create, view, edit, delete) in an "Evals" tab on the Skills page; cases also come
  from findings via an owner choice in "Turn into eval case" (D2).
- Goal: background runs of a skill on a frozen snapshot of its confirmed cases (trials 1–5) inside a chosen host
  agent, scored by the SPEC-06 rules (section C, unchanged), with metrics, deltas and run history on the tab.
- Goal: per-case "Run" in the skill's case list, with the SPEC-06 single-case behaviour (section G).
- Goal: a "Skills" section on the Eval Dashboard (D3).
- Non-goal: Compare and Promote for skill runs; restoring a skill version stays in the Versions tab (D4).
- Non-goal: a skill trend page or trend chart on the Eval Dashboard (D3).
- Non-goal: running one skill on several host agents in one run, or a matrix skill × agent.
- Non-goal: a "with vs without the skill" baseline score in the same run.
- Non-goal: LLM-as-judge, semantic matching, more than one expectation per case (SPEC-06 D1, scoring limitations apply as is).
- Non-goal: moving or copying a case between an agent and a skill.
- Non-goal: remembering the chosen host between visits to the tab (the default rule of AC-19 applies each time).
- Non-goal: exposing skill eval data through `mcp-server`.
- Non-goal: the developer-tooling skill eval in `evals/skills/` (Claude Code skills such as `unit-testing`) — a
  different kind of "skill"; this spec is about DevDigest review skills only.

## Acceptance criteria (EARS)

### A. Cases
- **AC-1** (verify: test) The skill detail page shall have an "Evals" tab listing the skill's cases with name, last-run state (pass / fail / never run / draft), "expected N finding(s), got M", severity · category, file:line range, and "Run", "Edit" and "Delete" actions per row, under a counter "Eval cases <passed>/<total> passing".
- **AC-2** (verify: test) IF the skill has no cases, THEN the Evals tab shall show an empty state saying a case is created with "New eval case" or with "Turn into eval case" on a finding of a review that used this skill, with a "New eval case" action.
- **AC-3** (verify: test) WHEN the user saves a case from "New eval case" on the skill's Evals tab, the API shall create a `confirmed` case owned by that skill (`owner_kind = skill`) with the same inputs and the same 400 validation as SPEC-06 AC-8 / AC-9.
- **AC-4** (verify: test) WHEN the user edits or deletes a skill case, the API shall persist it and the list shall show the change after the request succeeds (as SPEC-06 AC-7).
- **AC-5** (verify: test) The skill's dataset version shall be a counter of its own, separate from every agent's, that follows the SPEC-06 AC-13 rules (bumps only when the confirmed set changes).
- **AC-6** (verify: test) WHERE a finding is accepted or dismissed and the review that produced it had skills in its prompt, the "Turn into eval case" dialog shall let the user choose the owner — the agent (default) or one of those skills — and save the case for that owner with the kind and status rules of SPEC-06 AC-1 / AC-2 (D2).

### B. Runs
- **AC-7** (verify: test) WHEN the user clicks "Run all evals" on the skill's Evals tab with trials 1–5 (default 1), the API shall create a skill eval run in status `running` for the selected host agent, answer 202 with its id, and execute it in the background.
- **AC-8** (verify: test) A skill eval run shall review each case with the host agent's system prompt, model, provider, strategy and repo-intel setting, with this skill's body as the ONLY attached skill (the host's own skills left out), and the context rules of SPEC-06 AC-14 (D1).
- **AC-9** (verify: test) WHEN a skill eval run is created, it shall store a snapshot of the skill's confirmed cases, the skill's id, version and body, the host agent's id, name, version and config of AC-8, model, provider and dataset version + hash; later edits to the cases, the skill or the host shall not change that run.
- **AC-10** (verify: test) IF `trials` is outside 1–5, the skill has no confirmed cases, or the selected host agent does not exist (or the workspace has no agent), THEN the API shall answer 400 with the reason, create no run, and the tab shall show that reason.
- **AC-11** (verify: test) IF a run is requested for a skill that already has a `running` run, THEN the API shall answer 409 "Run already in progress", create no run, and the tab shall show that text (D5).
- **AC-12** (verify: test) IF the provider fails on every case-trial, the deadline of SPEC-06 runs passes, or the skill or the host agent is deleted during the run, THEN the run shall end `failed` with a fixed user-readable reason shown on the tab.
- **AC-13** (verify: test) A finished skill eval run shall store and show recall, precision, grounding pass rate, traces passed, unlabeled and invalid-citation counts computed exactly by SPEC-06 AC-20–AC-27.

### C. Display
- **AC-14** (verify: test) The skill's Evals tab shall show the latest done run's recall, precision, citation accuracy and traces passed, each with its delta vs the previous done run, and "—" before the first done run.
- **AC-15** (verify: test) The skill's Evals tab shall show the run history newest first, each row with date, skill version, host agent name and version, model, dataset version, recall, precision, citation, traces passed, trials, cost and status, and the SPEC-06 AC-35 warning when the listed runs use different dataset versions.
- **AC-16** (verify: test) WHILE a skill run is `running`, the tab shall poll it, show it as running and disable "Run all evals" for that skill.
- **AC-17** (verify: test) WHEN the user clicks "Run" on a skill case row, the API shall run that case with the SPEC-06 section G behaviour (AC-49–AC-61, incl. "accepted while a full run is running"), using the selected host agent with only this skill (AC-8) instead of an agent's own config.
- **AC-18** (verify: test) The Eval Dashboard (`/evals`) shall have a "Skills" section listing skills that have ≥ 1 case with their latest recall / precision / citation and passed / total ("—" before the first done run), each linking to that skill's Evals tab (D3).

### D. Host agent and disabled skills
- **AC-19** (verify: test) WHEN the skill's Evals tab opens, the host selector shall list the workspace's agents by name (A→Z) and preselect the first agent that has this skill ticked and enabled, else the first agent in that list (D1).
- **AC-20** (verify: test) WHERE a skill is globally disabled, the API shall still accept and execute its eval runs and single-case runs, injecting the skill as in AC-8 (D6).

## Edge cases
- Skill globally disabled → its evals still run (AC-20); it still reaches real reviews only when enabled.
- Skill not linked to any agent → the host defaults to the first agent by name (AC-19); any agent can host.
- Skill deleted → its cases and runs go with it (cases are skill-owned); a running run ends `failed` (AC-12).
- Host agent deleted between runs → past runs keep their snapshot (AC-9); the selector preselects again by AC-19.
- Host agent disabled → it can still host (an eval run is not a review of a PR); listed in the selector like the others.
- Skill edited while a run is running → the run uses its snapshot (AC-9); the run row shows the old skill version.
- Skill restored to an older version → the next run records that version; the history can show v4 then v2.
- Case from a finding whose review rendered several skills → the user picks one owner (AC-6); the finding is not
  attributed to a skill by the model (`run_skills` is co-occurrence), so the choice is the user's.
- Same finding turned into a case twice → existing case returned, whatever owner was chosen (SPEC-06 AC-48; one case per finding).
- Finding of a review with no skills in its prompt → the owner choice offers only the agent (AC-6 condition not met).
- Long skill names / case names → truncated with the full text on hover / focus (existing list pattern).
- Many cases (e.g. 20 as on p.14) → one list, oldest first; no pagination (same as the agent case list, `server/src/modules/evals/repository/cases.repo.ts:128`).

## Module interaction
client Skills page (new Evals tab, host selector, Case Editor reused) and "Turn into eval case" (owner choice) → eval
API (skill-owned cases, skill runs) → evals module → skills module (skill body, version) · agents module (host agent
config) · reviews (which skills a review's prompt had, `run_skills`) · review context builder (repo-intel, memory,
project context for cases linked to a PR) → reviewer-core (1 call per case × trial, grounding) → deterministic
scoring (SPEC-06 C) → Postgres (`eval_cases` / `eval_datasets` already allow `owner_kind = 'skill'`; `eval_runs` is
keyed by agent today and has no skill owner — a schema change for the planner). LLM down → run `failed` (AC-12);
DB down → API 5xx, tab error state with Retry.

```mermaid
sequenceDiagram
  participant UI as Skills page / Evals tab
  participant API as Eval API
  participant DB as Postgres
  participant RC as reviewer-core + LLM
  UI->>API: POST skill eval run {trials, host agent}
  API->>DB: snapshot skill cases + skill version/body + host config, run=running
  API-->>UI: 202 {runId}
  loop each case x trials (background)
    API->>RC: review(case diff, host prompt + ONLY this skill)
    RC-->>API: grounded findings, dropped, cost
  end
  API->>API: SPEC-06 scoring (no LLM)
  API->>DB: results, metrics, status=done|failed
  UI->>API: poll run
```

## Non-functional
- Cost: per run ≤ cases × trials review calls (same as SPEC-06); scoring 0 LLM calls; cost shown in USD per run.
- Security: API stays local-only; skill bodies of imported skills are untrusted-origin text already gated at import.
- Accessibility: same as SPEC-06 — keyboard-operable actions, labelled host selector, icon-only row buttons named
  "Run <case>", "Edit <case>", "Delete <case>", running / done announced politely, pass / fail never colour-only,
  metric deltas with a text sign.
- Observability: per-case results and dropped findings kept per run (as SPEC-06).

## Inputs (provenance)
- Skill body and version — [reused: M2 skills + skill_versions].
- Host prompt, model, provider, strategy, repo-intel setting — [reused: agents config].
- Skills that were in a review's prompt (owner choice) — [reused: M2 `run_skills`].
- Case diffs, expectations — [reused: SPEC-06 Case Editor / findings].
- Repo context for PR-linked cases — [reused: L01–L05 review context].
- Review output per case × trial — [new: cases × trials LLM calls per run]; single-case run — [new: 1 LLM call].
- Scores — [deterministic: SPEC-06 section C].

## Untrusted inputs
- Case diffs (pasted or from PRs), finding titles, repo context → only through the existing review pipeline
  delimiters and injection guard.
- Skill bodies (incl. imported / extracted) → reach the prompt exactly as in a real review (skills are not
  `<untrusted>`-wrapped by design; trust is gated at import — `server/INSIGHTS.md:32`).

## Design review
- Source: homework PDF p.14 (SkillEditor Evals tab); the main session read the PDF (2026-12-15) and confirmed a
  top-right "Run on evals" button.
- "Eval cases 17/20 passing" → AC-1 counter. "Run on evals" (top right) → the same action as "Run all evals", AC-7
  (D7; labelled "Run all evals" for one word per action across the agent and skill tabs). "New eval case" → AC-3.
  Per-row run / edit / delete → AC-17, AC-4, AC-1.
- Gaps added: empty state (AC-2), failed run (AC-12), running (AC-16), no host available (AC-10), host default
  (AC-19), dataset warning (AC-15).
- Mentor's review, item 4 ("a skill is tested apart from the agent, with its own cases and Run, Edit, Delete") → AC-1, AC-7, AC-17.

## Verified facts
| Fact | Evidence |
|---|---|
| `eval_cases.owner_kind` and `eval_datasets.owner_kind` already allow `'skill'` | `server/src/db/schema/eval.ts:30,58,131,142` |
| The evals module creates agent cases only; `eval_runs` has `agent_id` and a one-running-per-agent index, no skill owner | `server/src/modules/evals/constants.ts:8-9`, `server/src/db/schema/eval.ts:75,98-101` |
| A skill has a version and full version snapshots; restore points the version at a snapshot | `server/src/db/schema/skills.ts:32,42-60`, `server/INSIGHTS.md:14` |
| The review context builder needs an agent (id, provider, repo-intel) and accepts an explicit skill list | `server/src/modules/reviews/context-builder.ts:29-37` |
| `run_skills` records which skills (and versions) were in a review's prompt — co-occurrence, not attribution | `server/src/db/schema/runs.ts:60-69`, `server/src/vendor/shared/contracts/knowledge.ts:155-159` |
| Skill page tabs today: Config, Context, Preview, Stats, Versions | `client/src/app/skills/_components/SkillsView/constants.ts:4-10` |
| Prior art: a seeded agent prompt measured with / without its skills; deepseek varies run to run (≥ 3 reps) | `server/INSIGHTS.md:9`, `server/scripts/skills-experiment.ts:1-13` |

## Decisions (user, 2026-12-15)
| # | Decision | ACs |
|---|---|---|
| D1 | A skill's cases run inside a host agent chosen on the tab, with ONLY this skill attached; default = first agent with the skill enabled, else the first agent; history shows the host and its version | AC-7–10, AC-15, AC-17, AC-19 |
| D2 | Skill cases come from the Case Editor on the skill tab AND from "Turn into eval case" with an owner choice (the agent, or one of the skills that were in that review's prompt) | AC-2, AC-3, AC-6 |
| D3 | The Eval Dashboard gets a "Skills" section linking to the skill tab; no separate skill trends page | AC-18 |
| D4 | Compare / Promote for skill runs is out of scope | Non-goal |
| D5 | One running run per skill; another request → 409 | AC-11 |
| D6 | A globally disabled skill can be evaluated | AC-20 |
| D7 | "Run on evals" (p.14) = "Run all evals" | AC-7 |

## [NEEDS CLARIFICATION]
None (questions C-1…C-8 answered 2026-12-15 → D1–D7; C-3 was withdrawn while drafting).
