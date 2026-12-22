# Project subagents

A map of the subagents in this folder: who does what, with which permissions, and which artifacts
pass between them. The full rules live in each agent's `.md` file. Read that file before you change
an agent's behaviour; this page does not repeat it.

## At a glance

| Agent | Responsibility | Model | Can change files | Hook-enforced | Input → Output | File |
|---|---|---|---|---|---|---|
| `researcher` | Answers one concrete question from the repo or external sources, with evidence | sonnet | No | No (prompt rules only) | question → research report (message) | [researcher.md](researcher.md) |
| `spec-creator` | Clarifies a feature request in six categories, analyses designs, checks facts (MCP, parallel researchers), writes a feature spec with EARS acceptance criteria (AC-IDs) | opus | Only `specs/*.md` (repo root) | Yes | request + designs + verified facts → spec file, questions and proposals for the user | [spec-creator.md](spec-creator.md) |
| `implementation-planner` | Turns an approved spec into a Development Plan, every task mapped to AC-IDs (traceability AC → task → test → commit); never changes code or requirements | opus | Only `docs/plans/*.md` | Yes | spec (+ research) → plan file + plan text | [implementation-planner.md](implementation-planner.md) |
| `implementer` | Executes an approved plan with tests and checks | sonnet | Code and tests (not `.claude/`, CI, lockfiles, `.env`) | Yes | plan file → code, tests, plan log, report | [implementer.md](implementer.md) |
| `test-writer` | (parked — not in `/run-plan`) Writes behaviour tests for client UI and server / reviewer-core, derived from the spec's ACs before reading the code | sonnet | Test files only | Yes | target + source of behaviour → tests, Test Report | [test-writer.md](test-writer.md) |
| `architecture-reviewer` | Checks architectural boundaries of a change, findings with evidence | opus | No | Yes | diff base or paths → Architecture Review (message) | [architecture-reviewer.md](architecture-reviewer.md) |
| `plan-verifier` | Checks finished code against every plan item and every spec AC (implementation + test) | sonnet | No | Yes | plan path → Plan Verification (message) | [plan-verifier.md](plan-verifier.md) |
| `doc-writer` | Documents implemented features with Mermaid diagrams in the right docs section | sonnet | Markdown in the section map only | Yes | plan / report / materials → docs, Documentation Report | [doc-writer.md](doc-writer.md) |
| `brainstorm` | Validates ideas against the codebase, roadmap and INSIGHTS; verdict per idea and a spec-creator brief | opus | No | Yes | ideas or a problem → Brainstorm report (message) | [brainstorm.md](brainstorm.md) |
| `insight-curator` | Reads every `INSIGHTS*.md`, dedups and checks entries against the code, proposes promotions to skills / docs / specs | opus | No | Yes | scope (all or a package / module) → Curation report (message) | [insight-curator.md](insight-curator.md) |

The `model:` in an agent file is used as is. When an agent sets no model, the main session asks the
user which model to use.

## Pipeline (spec-driven)

`spec-creator` and `implementation-planner` are run manually. The implementation half is one manual
command, in a new chat: **`/run-plan <plan>`** (implementation → review and fix rounds →
verification, [`../skills/run-plan/`](../skills/run-plan/SKILL.md)). The run state (round, findings,
decisions, commits, implementation logs) lives in a run file next to the plan
(`docs/plans/<plan-name>.run.md`), so `/run-plan --resume` continues after a lost session.
`test-writer` is not part of the pipeline for now (token cost): the implementer writes the AC tests
spec-first.

```
idea ──► brainstorm (optional) ──► verdict + brief for spec-creator
                          │
                          ▼
request (+ designs) ──► spec-creator ──► specs/<YYYY-MM-DD>-<feature>.md  (SPEC-NN, Status: draft,
                          │   │  EARS ACs with AC-IDs, [NEEDS CLARIFICATION] for unknowns)
                          │   └─► researcher ×N in parallel (one question each)
                          │  main session asks the user its questions / proposals,
                          │  resumes spec-creator with the answers until none are left;
                          │  user sets spec Status: approved
                          ▼
            researcher (optional) ──► facts for planning
                          │
                          ▼
            implementation-planner ──► docs/plans/<date>-<slug>.md  (Status: DRAFT,
                          │      every task → AC-IDs, AC coverage table, feasibility check,
                          │      recommendations, execution mode: multi-agent | single-agent?)
                          │  main session asks the user (questions + mode), records the answers;
                          │  user reviews (optionally with another model), sets Status: APPROVED
                          ▼
   ─── new chat: /run-plan <plan> (the plan file is the hand-off) ───
                     implementer ×N task groups (one package per group; independent groups in
                          │      parallel) ──► AC test cases from the spec first, then code + tests,
                          │      log in <plan>.run.md; main session commits each group (user asks)
                          ▼
     ┌────────────────────┴─────────────────────────┐   in parallel, neither edits code
     ▼                                              ▼
 architecture-reviewer (opus, skip: --no-arch)     /code-review medium
 boundary findings (no bug hunting)                correctness bugs
     └────────────────────┬─────────────────────────┘
                          ▼
                     triage → fix round: implementer with a fix list (+ regression tests),
                          │  re-review only the changed files; max 2 rounds
                          ▼
                     plan-verifier (always last) ──► traceability AC → task → test → commit,
                          │            verdict per item, missing / extra; all ACs met → main
                          │            session offers spec Status: implemented (user confirms)
                          ▼
                     doc-writer (optional) ──► docs for the implemented feature
                          │
                          ▼
              user runs /pr-self-review ──► PR
```

Why this order: `plan-verifier` marks an AC `met` only with a test, so it runs last, after the fix
rounds. `architecture-reviewer` checks layer boundaries, not correctness;
bugs are `/code-review`'s job, security and skill compliance are `/pr-self-review`'s (there is no
separate security agent). Single-agent mode: one implementer runs the whole plan, then the same review,
fix rounds and verification.

**Checks and tokens.** Agents run package checks through `scripts/agent-check.sh <pkg>
[check|full|test|typecheck|lint|arch]`: one line per green step, the first 40 lines of a failure
and the full log path. The server unit lane excludes `*.it.test.ts` (Docker); integration tests run
only when the plan names them. Per task: `test related <changed files>`; per AC: `test -t "AC-n"`;
the full package check once at the end. The implementer preloads no skills (it invokes only those
covering its files) and has a fix budget (3 attempts per problem, 6 per run).

The narrow loop is five agents: `spec-creator`, `implementation-planner`, `implementer`,
`architecture-reviewer`, `plan-verifier` (`test-writer` is parked to save tokens; use it by hand when
a feature needs an independent test author). `researcher` (facts before planning, or any
fact-finding question) and `doc-writer` (long-lived docs after implementation) are useful but not
required for every feature. Tests come from the spec's acceptance criteria, not from the finished
code: the implementer lists each AC's test cases with expected values from the spec before writing
the code, so a test cannot simply copy what the code returns.
`insight-curator` also sits outside it: run it periodically (the INSIGHTS.md headers ask for a
monthly review) or when a file grows large. It only proposes; the user picks proposal IDs, and the
main session applies them (INSIGHTS.md edits, skills via `skill-creator`, AGENTS.md / CLAUDE.md),
or hands docs to `doc-writer` and specs to `spec-creator`.
Only `spec-creator` and `implementation-planner` can spawn agents, and only `researcher` (hook-enforced); the others cannot. Agents return reports to the main session; only
the implementer (or the main session) writes to a plan. The main session appends a one-line summary
of each test-writer / plan-verifier report to the plan's Implementation log (under `/run-plan`: to
the run file `docs/plans/<plan-name>.run.md`, which holds the run state, review rounds and logs).

## Shared skill map

`implementation-planner`, `implementer` and `test-writer` use one file → skill map: the canonical
[`../skills/pr-self-review/routing.json`](../skills/pr-self-review/routing.json). The same map is used
later by `/pr-self-review`, so a plan, its implementation and the review all follow the same skills.

| Agent | How it uses skills |
|---|---|
| `implementation-planner` | Preloads `sdd-spec` (gate: review checklist A), `ux-states-a11y`, `onion-architecture` and `frontend-architecture`. Reads every other assigned skill's `.claude/skills/<name>/SKILL.md`, plus any linked reference file relevant to the task. Writes the skill set into each task's "Skills" line and lists the skill files it read in the plan's "Context read" table. Cannot invoke skills. |
| `implementer` | Preloads nothing (a server-only run never pays for client skills). Invokes every covering skill through the Skill tool before editing. The plan's "Skills" line is the minimum, not the limit. |
| both | Never use `pr-self-review` or `engineering-insights`; the implementer also never uses `code-review`. `security` is secure-coding guidance, not a review. |
| `test-writer` | Preloads `sdd-spec` (AC verification methods, revisions). Invokes the test skills from `routing.json` through the Skill tool: `react-testing-library` for client tests, `typescript-expert` for server / reviewer-core tests, + `zod` for files importing zod. |
| `architecture-reviewer` | Preloads `onion-architecture` and `frontend-architecture`; reads their reference files when a case needs them. No Skill tool. |
| `spec-creator` | Preloads `sdd-spec` (the spec standard: scorecard, template, EARS, verification methods, update rules, review checklist) and `ux-states-a11y` (UI states, feedback, keyboard / screen reader, WCAG 2.2 AA) as its method; `onion-architecture`, `frontend-architecture`, `security`, `mermaid-diagram`, `zod`, `engineering-insights` as project knowledge only — no code advice goes into a spec. |
| `plan-verifier` | Preloads `sdd-spec` only for AC verification methods; it checks the plan, not skill compliance (that is `/pr-self-review`). |
| `doc-writer` | Preloads `mermaid-diagram`. No Skill tool. |
| `brainstorm` | None. Reads skill files only when an idea touches their domain. |
| `insight-curator` | No Skill tool. Reads `engineering-insights` (sections, entry format) and every skill it might promote into, to detect overlap and contradictions. |

## Agents

### researcher

- **Responsibility:** read-only research in two modes. *Repository* mode answers where or how something
  is implemented and why. *External* mode covers library docs, APIs, changelogs and standards. A
  question that is not concrete gets clarifying questions instead of research.
- **Model:** sonnet.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash (read-only commands), WebSearch, WebFetch;
  - no Write or Edit; no sub-agents and no skills;
  - web queries must not contain project-specific data;
  - these limits are prompt rules only, no hook enforces them.
- **Input:** one concrete question, plus its scope if known (package, version, repo or external).
- **Output:** a report as its final message: TL;DR, findings with confidence and evidence
  (`file:line` or URL), docs-vs-code mismatches, sources, and what was not found or verified.
  No files.

### spec-creator

- **Responsibility:** the first SDD step, "what and why". Walks a feature request through six
  categories (data & loading, display & sorting, interactions, state & persistence, feedback, edge
  cases), analyses designs (screenshots, `docs/designs/<YYYY-MM-DD>-<feature>/`, Figma exports, live-UI
  screenshots) for gaps, uncovered corner cases, module interaction and UX improvements, checks the
  live system through the read-only devdigest MCP and delegates code/docs research to parallel
  `researcher` subagents. Writes the spec in English with acceptance criteria in EARS (WHEN / WHILE /
  IF…THEN / WHERE + `shall`),
  each atomic, testable, consistent, with a stable `AC-<n>`. Unknowns become `[NEEDS CLARIFICATION]`,
  never guesses.
- **Model:** opus.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash (read-only), Write, Edit, Agent (researcher only), WebFetch, MCP
    `list_agents`, `get_conventions`, `get_blast_radius`, `get_findings`;
  - skills preloaded: `sdd-spec` and `ux-states-a11y` (method); `onion-architecture`,
    `frontend-architecture`, `security`, `mermaid-diagram`, `zod`, `engineering-insights` (project
    knowledge);
  - disallowed: NotebookEdit, WebSearch (researcher has it), `run_agent_on_pr` (costs LLM calls and
    writes runs);
  - hook: writes only `specs/<name>.md` at the repository root (incl. `specs/README.md` and the
    `specs/<name>.research.md` companion); read-only shell; `Agent` only with
    `subagent_type: researcher`, at most 4 per wave and 2 waves per run (instruction, not hook).
- **Input:** a feature request, optionally designs. No recognisable feature → questions only.
  Scorecard 0–1 of 6 → recommends Plan-First instead of a spec; an existing spec → update mode
  (Revisions, stable AC-IDs, Status back to `draft`).
- **Research and insights:** any missing fact (code, contracts, tables, earlier features, external
  libraries) goes to `researcher` subagents in parallel, one question each. It reads INSIGHTS.md only
  of the modules the feature touches (package file + module-level `INSIGHTS*.md` in those folders,
  never `server/clones/**`), and keeps only entries that change WHAT the feature can promise.
- **Final self-check:** before every return it re-reads the spec from disk and confirms 11 lines
  (file and index, scope of writes, no HOW, AC form, no silent guesses, evidence, insights read,
  research used, designs resolved, questions format, language); failures are listed in the final
  message.
- **Output:** `specs/<YYYY-MM-DD>-<feature-slug>.md` with `Spec ID: SPEC-NN`, Status `draft` (problem &
  why, goals / non-goals, user stories, EARS ACs, edge cases, module interaction, non-functional,
  inputs with provenance `[reused: L0X …]` / `[deterministic: …]` / `[new: N LLM call]`, untrusted
  inputs, design review, verified facts, `[NEEDS CLARIFICATION]`), its line in `specs/README.md`, and
  a final message with ACs (each with a verification method), at most 4 AskUserQuestion-ready
  questions per round, proposals, the review-checklist result, facts, conflicts, a cross-model
  review recommendation and the full spec text.
- **The question loop:** a subagent cannot ask the user. The main session puts its questions and
  proposals to the user (AskUserQuestion), then resumes the same agent with the answers
  (SendMessage), until no `[NEEDS CLARIFICATION]` is left. Only the user sets `approved`; the main
  session sets `implemented` after plan-verifier, with the user's confirmation.

### implementation-planner

- **Responsibility:** a plan the implementer can execute without guessing, built from an approved
  spec in `specs/`: every task names the AC-IDs it implements, every AC is covered by a task and a test (AC
  coverage table). It plans HOW and never writes or edits a spec or an AC (hook: writes only
  `docs/plans/`): a missing, unapproved or unclear spec goes back to `spec-creator`. Before planning
  it reviews the requirements against the code: gaps in WHAT go back to `spec-creator`, technical
  ambiguities become questions for the user, better ways to meet the ACs become recommendations,
  requirement improvements become proposals for `spec-creator`. It always asks the user to choose the
  execution mode — **multi-agent** (implementer per task group, independent groups in parallel,
  AC tests spec-first by the implementer, reviewers) or **single-agent** (one implementer pass, then
  the same reviews and plan-verifier) — with its recommendation. Formerly `planner`. The plan follows each
  module's `INSIGHTS.md`, `AGENTS.md` and specs, respects the constraints from `CLAUDE.md`, and names the
  covering skills for each task (see [Shared skill map](#shared-skill-map)).
- **Model:** opus.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash (read-only), Write (plan file only), Agent (researcher only, parallel,
    one question each);
  - disallowed: Edit, NotebookEdit, WebSearch;
  - hook: writes only `docs/plans/<name>.md`; in the shell no package scripts, builds, tests,
    file mutation, redirection to files, `--fix`, git writes, `gh`, Docker or DB
    (see [Guard hook](#guard-hook)).
- **Input:** the path to an approved spec in `specs/` without `[NEEDS CLARIFICATION]`, optionally a research
  report. Otherwise → "Back to spec-creator" list, no file.
- **Output:**
  - `docs/plans/<YYYY-MM-DD>-<slug>.md` with Status `DRAFT`, in a fixed template: goal and done criteria,
    execution mode (recommendation + multi-agent grouping), AC coverage, scope, context read, affected modules and contracts, tasks T1…Tn (files, AC-IDs,
    skills, acceptance, verify command), order, test plan per AC, risks, notes for the reviewers, and
    an empty Implementation log;
  - its final message: the plan path, feasibility check, questions for the user, recommendations,
    the execution-mode choice, and the full plan text (so the plan
    survives a lost file). The main session asks the user, records the answers and the chosen mode in
    the plan, and only then the user sets `APPROVED`.

### implementer

- **Responsibility:** execute an approved plan (or one task group, or a fix list) task by task: apply
  the covering skills, write the tests the plan assigns to it ("Tests by: implementer"), fix tests its
  change broke, run the task's verify command (`scripts/agent-check.sh <pkg> test related …`), log
  progress, run the final checks of the touched packages once (`scripts/agent-check.sh <pkg>`),
  self-check the diff against the plan. Fix budget: 3 attempts per problem, 6 per run; failures not
  caused by its change go straight to Blockers. No architecture or security review, no commits,
  pushes or PRs.
- **Model:** sonnet.
- **Permissions:**
  - tools: Read, Grep, Glob, Edit, Write, Bash, Skill;
  - disallowed: Agent, WebFetch, WebSearch, NotebookEdit;
  - `permissionMode: acceptEdits`, ignored when the main session runs in auto, acceptEdits or
    bypassPermissions mode;
  - hook: no git writes, `gh`, Docker or DB, dependency changes, `arch:baseline` or
    `PR_SELF_REVIEW_SKIP`; no edits to `.claude/`, `CLAUDE.md`, CI, lockfiles, `.env` files or
    `client/src/vendor/shared` (see [Guard hook](#guard-hook)).
- **Input:** the path to a plan in `docs/plans/` with Status `APPROVED` or `IN PROGRESS`. Without one
  it stops.
- **Output:**
  - edits to code and tests;
  - the plan's Status moved `IN PROGRESS` → `DONE` or `BLOCKED`, and one line per task appended to
    `## Implementation log` (of the run file `<plan-name>.run.md` under `/run-plan`, else of the plan);
  - its final message, an Implementation Report: status, tasks, changed files, skills applied, checks
    with results, deviations, blockers, notes for the reviewers, and `INSIGHTS.md` candidates
    (the main session records them with `engineering-insights`).
- **Stops and escalates when:** a change is outside the plan; an unplanned dependency, migration or
  contract change is needed; the plan contradicts the code, a spec or `INSIGHTS.md`; a check still
  fails after 3 fix attempts; an unrelated pre-existing failure blocks verification.

### test-writer

- **Responsibility:** behaviour tests for client UI (React Testing Library + Vitest) and backend
  (server Vitest + Fastify `inject`, reviewer-core Vitest), from a spec's acceptance criteria first,
  or a plan task or a bug description. Spec first, code second: it lists the cases and expected values
  per AC-ID before opening the implementation, then reads the code only for wiring. Expected values
  come from that source, not from current output; each test is seen red for the right reason. No product code, no weakened assertions, no new dependencies.
- **Model:** sonnet.
- **Permissions:**
  - tools: Read, Grep, Glob, Edit, Write, Bash, Skill; disallowed: Agent, WebFetch, WebSearch,
    NotebookEdit; `permissionMode: acceptEdits`;
  - hook: writes only test files (`client/src/**/*.test.ts(x)`, `client/src/test/**` except
    `setup.ts`, `server/test/**`, `server/src/**/*.test.ts`, `reviewer-core/test/**`,
    `reviewer-core/src/**/*.test.ts`); no shell file mutation, scripts, builds, `--fix`, `-u`,
    `--update`, `--watch`.
- **Input:** target, source of expected behaviour, package. Missing → clarifying questions.
- **Output:** test files (named after AC-IDs) and a Test Report: sources, AC coverage, tests → behaviour → what breaks them, seen red,
  commands with output, skills, suspected product bugs, escalations, not covered.
- **Stops when:** no source of behaviour; a red test exposes a product bug; a product change or
  dependency is needed; the check needs Docker or a stack that is not available.

### architecture-reviewer

- **Responsibility:** read-only review of a change's architectural boundaries: onion rings in server,
  `frontend-architecture` rules in client, cross-package rules from `CLAUDE.md`. Runs `arch:check`
  first, then a manual pass for what the tool cannot see. Not security, plan compliance or style.
- **Model:** opus (a stronger model than the implementer checks its code; about $0.33 instead of
  $0.16 per run, estimated from the L07 retro tokens).
- **Permissions:**
  - tools: Read, Grep, Glob, Bash; disallowed: Write, Edit, NotebookEdit, Agent, WebFetch, WebSearch,
    Skill;
  - hook: no writes; shell allowlist (read commands, read-only git, `pnpm arch:check`,
    `pnpm depcruise … --output-type err|json`, `check-shared.sh` without `--fix`); never the baseline.
- **Input:** diff base (default `merge-base origin/main`) or paths; optionally plan section 9 and the
  implementer's notes for reviewers.
- **Output:** Architecture Review as its final message: tool results, findings (severity
  `critical|major|minor` per the `/pr-self-review` rubric, new or pre-existing, tool or manual,
  `file:line`, quoted line, rule, why, confidence), cross-package checks, unverified, out of scope.
- **Stops when:** no scope; empty diff ("nothing to review"). A tool that cannot run is reported as
  unverified, never installed.

### plan-verifier

- **Responsibility:** verify, item by item, that finished code satisfies a plan and the specs it
  references: done criteria, each task's Files / Change / Acceptance / Verify, the test plan, and
  every spec AC. The spec wins over the plan; an AC is `met` only with both an implementation
  (`path:line`) and a verification (a test that ran, or a demonstration). Forward pass finds missing items; backward pass lists unplanned changes. No fixes,
  advice, or judgement of the plan.
- **Model:** sonnet (was opus; the work is mechanical: plan items → `path:line` and test output,
  and "met only with evidence" keeps verdicts strict). It runs in its own fresh context, so it does
  not share the implementer's reasoning.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash; disallowed: Write, Edit, NotebookEdit, Agent, WebFetch, WebSearch,
    Skill;
  - hook: no writes; shell allowlist as architecture-reviewer plus `typecheck`, `test`, `lint`,
    `pnpm vitest run` without `--fix`, `-u`, `--update`, `--watch`, plus `bash -n <file>` and the hook
    self-test (for plans that change the hook).
- **Input:** a plan path with Status `IN PROGRESS`, `DONE` or `BLOCKED`; diff base.
- **Output:** Plan Verification as its final message: AC coverage table, verdict per item (`met`, `partially met`,
  `not met`, `cannot verify`) with evidence and method, missing, outside plan, commands run, what
  could not be verified, out of scope. `met` always has evidence from this session.
- **Stops when:** no plan, no items, Status `DRAFT` / `APPROVED`, or no diff base.

### doc-writer

- **Responsibility:** documentation of implemented features from a plan, report or other materials,
  with Mermaid diagrams, in the right section. Documents the code, not the plan; links to sources of
  truth instead of copying; one Diátaxis type per document; ADR only for an explicit decision with
  alternatives.
- **Model:** sonnet.
- **Permissions:**
  - tools: Read, Grep, Glob, Edit, Write, Bash; disallowed: Agent, WebFetch, WebSearch, NotebookEdit,
    Skill; `permissionMode: acceptEdits`;
  - hook: writes only `.md` in the section map (`README.md`, `<pkg>/README.md`,
    `server/src/modules/<m>/README.md`, `<pkg>/docs/**`); never specs, plans, agent prompts,
    `INSIGHTS.md`, `AGENTS.md`, `CLAUDE.md` or `.claude/`; read-only shell.
- **Input:** a plan, Implementation Report, Plan Verification or other materials about an implemented
  feature.
- **Output:** Markdown files and a Documentation Report: files → section → type, diagrams, facts with
  `path:line`, plan-vs-code mismatches, proposed sections and `AGENTS.md` lines, not documented.
- **Stops when:** no materials or the feature is not implemented. A missing section or an
  unconfirmed fact is reported, not created.

### brainstorm

- **Responsibility:** check ideas against the code before anyone plans them: does it already exist,
  is it already planned (roadmap, specs, `docs/plans/`, pre-declared contracts, empty roadmap
  tables), which constraints and INSIGHTS dead ends it hits, where it lands, a pre-mortem, cheaper
  variants. Given a problem instead of an idea, it first generates 3–6 candidates. No planning.
- **Model:** opus.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash; disallowed: Write, Edit, NotebookEdit, Agent, WebFetch,
    WebSearch, Skill;
  - hook: no writes; read-only shell allowlist (as doc-writer).
- **Input:** one or more ideas, or a problem / area. Nothing usable → clarifying questions.
- **Output:** Brainstorm report as its final message: summary table, per idea (exists, planned,
  constraints, INSIGHTS hits, landing zone, pre-mortem, variants, verdict `GO | ADAPT | PARK | DROP`
  with effort S/M/L and confidence), recommended next step, brief for spec-creator, questions for the
  user and for researcher, unverified.

### insight-curator

- **Responsibility:** the periodic review of every `INSIGHTS*.md` next to a package or module that
  the append-only `engineering-insights` skill cannot do. Hygiene: stale entries (cited code gone or
  changed), superseded and duplicate ones (also across files), misplaced ones, answered Open
  Questions. Promotion: where stable knowledge should live instead — a skill (rule with a trigger
  while editing), docs (how the system works), a spec (product behaviour decision), `AGENTS.md` /
  `CLAUDE.md` (rule every session needs). No evidence → keep; doubt → `needs human`.
- **Model:** opus.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash; disallowed: Write, Edit, NotebookEdit, Agent, WebFetch,
    WebSearch, Skill;
  - hook: no writes; read-only shell allowlist (as doc-writer).
- **Input:** scope — all files (default), or one package / module.
- **Output:** Curation report as its final message: summary per file; hygiene proposals (IDs `R`
  remove, `M` merge, `W` rewrite, `V` move, each with evidence and the proposed line); promotion
  proposals `P` (target, source entries, exact text or skill outline with `routing.json` rule and
  catalog line, the pointer line that stays in INSIGHTS.md, who applies it); needs human; not checked.

## Guard hook

[`../hooks/agent-guard.sh`](../hooks/agent-guard.sh) is a `PreToolUse` hook wired through the `hooks:`
field in the frontmatter of every agent except `researcher`, with the agent's role as its argument.

- It applies **only inside those subagents**. The main session's git, push and PR flow is not affected.
- An unknown or empty role is blocked (fail-closed).
- Common blocks for all roles: git writes, `gh`, Docker and DB, dependency changes, `pnpm exec`,
  `arch:baseline`, `PR_SELF_REVIEW_SKIP`, `sudo` / `curl` / `wget`.
- `spec-creator` and `implementation-planner` share the read-only shell rules (no package scripts,
  no file mutation, no redirection); their writes are limited to specs and plans respectively.
- Read-only roles (`architecture-reviewer`, `plan-verifier`, `brainstorm`, `insight-curator`, and
  `doc-writer` in the shell) use an
  **allowlist**: each command segment must start with an allowed read command, with no command
  substitution and no redirection to files; package scripts are allowed per role.
- Self-test: `bash .claude/hooks/tests/agent-guard.test.sh` (table of allow / block cases for all
  ten roles, including implementation-planner and implementer regressions).
- Exit code 2 blocks the tool call, and the subagent sees the reason.
- It matches command text against patterns. That stops accidental misuse, but it is not a sandbox: a
  deliberately obfuscated command can slip through.
- Agent definitions are cached per session. After you change an agent's frontmatter, restart Claude
  Code. A live test before a restart showed the old definition still in use.

## Sources behind the implementation-planner and implementer rules

External pages were consulted on 2026-12-02. The "Agent" column shows whose rules each source shapes.

| Rule | Agent | Source |
|---|---|---|
| Frontmatter fields: `tools` allowlist, `disallowedTools`, `model`, `skills` preload, `hooks` | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| `permissionMode: acceptEdits`, and its override by the main session's mode | implementer | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents start with a fresh context and only their final message returns, so the plan is both written to a file and returned in full, and the report has a fixed format | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents can spawn subagents, so `Agent` is disallowed | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Skills with `disable-model-invocation: true` cannot be preloaded, so `pr-self-review` stays manual | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Claude Code: Skills](https://code.claude.com/docs/en/skills) |
| A skill is a folder with `SKILL.md` that links to reference files loaded on demand, so the implementation-planner reads `SKILL.md` and only the relevant linked files | implementation-planner | [Claude Code: Skills](https://code.claude.com/docs/en/skills), [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| A delegation states the objective, output format, tools and sources, and boundaries: fixed plan and report templates, "Out of scope", clarifying questions on an unclear task | both | [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) |
| Plan → validate → execute → verify → loop on failure, with a runnable check per step: "Verify" per task, plan validation before editing | both | [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| A `description` states when to delegate and stays short; details go in the body | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| Read `INSIGHTS.md` first; shared contracts copied with `check-shared.sh`; reviewer-core as TS source; per-package commands; no auth beyond 127.0.0.1; never `docker compose down -v` | both | [`/CLAUDE.md`](../../CLAUDE.md) |
| Module rules and gotchas | both | `server/`, `client/`, `reviewer-core/`, `e2e/`, `mcp-server/` → `AGENTS.md`, `INSIGHTS.md` |
| Specs per feature; API map and DI flow; review pipeline; test and CI rules | implementation-planner | `specs/` (legacy `<pkg>/specs/`), [`server/README.md`](../../server/README.md), [`reviewer-core/README.md`](../../reviewer-core/README.md), [`TESTING.md`](../../TESTING.md) |
| Onion layering enforced by `pnpm arch:check`; never `arch:baseline` | both | [`../skills/onion-architecture/`](../skills/onion-architecture/), [`../skills/frontend-architecture/`](../skills/frontend-architecture/) |
| File → skill map shared with the review | both | [`../skills/pr-self-review/routing.json`](../skills/pr-self-review/routing.json) |

## Sources behind the test-writer, architecture-reviewer, plan-verifier and doc-writer rules

Consulted on 2026-12-02 by four independent research runs. All four agents also rest on the
Claude Code rows above (tool allowlists, hooks as the real limit, fresh context, short description).

| Rule | Agent | Source |
|---|---|---|
| Limits are enforced by Claude Code, not requested in the prompt; ask for the command and its output as evidence; bound the scope so the agent does not test impossible cases; reproduce a bug with a failing test first | test-writer | [Claude Code: Best practices](https://code.claude.com/docs/en/best-practices) |
| Test like the user: DOM, not component instances; query priority role → label → … → test id | test-writer | [Testing Library: Guiding principles](https://testing-library.com/docs/guiding-principles/), [Query priority](https://testing-library.com/docs/queries/about/#priority) |
| Implementation-detail tests give false negatives and false positives | test-writer | [K. C. Dodds: Testing implementation details](https://kentcdodds.com/blog/testing-implementation-details) (secondary) |
| Fastify: build without `listen`, `inject`, `close` | test-writer | [Fastify: Testing guide](https://fastify.dev/docs/latest/Guides/Testing/) |
| Coverage is not quality: 100% coverage with a 4% mutation score; tests must catch real faults | test-writer | [MutGen, arXiv 2506.02954](https://arxiv.org/abs/2506.02954), [Meta ACH, arXiv 2501.12862](https://arxiv.org/abs/2501.12862), [Meta Engineering blog](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) |
| Known failure modes of generated tests (asserting current buggy behaviour, tests that skip the core logic) | test-writer | [arXiv 2603.23443](https://arxiv.org/pdf/2603.23443), [arXiv 2410.21136](https://arxiv.org/pdf/2410.21136v1) (low–medium confidence, read via search excerpts) |
| Tests verify correctness, they do not define the solution; report a wrong test instead of working around it | test-writer | [Claude: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| Dependencies point only inward; only simple data structures cross boundaries | architecture-reviewer | [R. Martin: The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) |
| Core depends on abstractions, the database is external; ports and adapters; no adapter depends on another | architecture-reviewer | [J. Palermo: The Onion Architecture](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/), [A. Cockburn: Hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/), [ArchUnit user guide](https://www.archunit.org/userguide/html/000_Index.html) |
| Rules as forbidden / allowed dependencies; a baseline separates new from known violations | architecture-reviewer | [dependency-cruiser: rules reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md), [CLI](https://github.com/sverweij/dependency-cruiser/blob/main/doc/cli.md) |
| A fitness function is an objective pass / fail check of an architectural aim, so the tool runs first | architecture-reviewer | [Thoughtworks: Fitness function-driven development](https://www.thoughtworks.com/en-us/insights/articles/fitness-function-driven-development) |
| Explain why; label severity; design first; read whole files; do not accept changes that degrade code health | architecture-reviewer | [Google eng-practices: Comments](https://google.github.io/eng-practices/review/reviewer/comments.html), [What to look for](https://google.github.io/eng-practices/review/reviewer/looking-for.html) |
| Verification (meets the requirements) is distinct from validation (right product); methods test, analysis, inspection, demonstration | plan-verifier | [NASA SE Handbook 2.4](https://www.nasa.gov/reference/2-4-distinctions-between-product-verification-and-product-validation/), [NASA SP-2016-6105](https://www.nasa.gov/sites/default/files/atoms/files/nasa_systems_engineering_handbook_0.pdf), [IEEE 1012 (scope)](https://standards.ieee.org/ieee/1012/7324) |
| Forward and backward traceability | plan-verifier | [Requirements traceability](https://en.wikipedia.org/wiki/Requirements_traceability) (secondary) |
| Evidence first, retract claims without a quote, allow "I don't know" | plan-verifier | [Claude: Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) |
| Fixed, checkable grader output; grade with a different model than the generator | plan-verifier | [Claude: Develop tests](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests) |
| LLM judges show position, verbosity and self-preference bias | plan-verifier | [Zheng et al., arXiv 2306.05685](https://arxiv.org/abs/2306.05685), [Gu et al., arXiv 2411.15594](https://arxiv.org/pdf/2411.15594) |
| One documentation type per document; no empty sections in advance | doc-writer | [Diátaxis](https://diataxis.fr/start-here/), [Diátaxis compass](https://diataxis.fr/compass/), [How to use Diátaxis](https://diataxis.fr/how-to-use-diataxis/) |
| Docs as code; active voice, present tense, no future features | doc-writer | [Write the Docs: Docs as code](https://www.writethedocs.org/guide/docs-as-code/), [Google style highlights](https://developers.google.com/style/highlights), [Google: Tense](https://developers.google.com/style/tense) |
| C4 levels, named elements and labelled arrows; ADR structure and statuses | doc-writer | [C4 model](https://c4model.com/), [C4 checklist](https://c4model.com/diagrams/checklist), [M. Nygard: Documenting architecture decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions), [adr.github.io](https://adr.github.io/), [arc42](https://docs.arc42.org/home/) |
| Diagram type by content; diagrams as text next to the docs | doc-writer | [Mermaid](https://mermaid.js.org/intro/), [Sequence](https://mermaid.js.org/syntax/sequenceDiagram.html), [State](https://mermaid.js.org/syntax/stateDiagram.html), [ER (experimental)](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) |

## Sources behind the SDD rules (spec-creator, implementation-planner, traceability)

| Rule | Agent | Source |
|---|---|---|
| Five SDD steps with separate agents; planner renamed to implementation-planner; tests from ACs, not code; traceability AC → task → test → commit; spec-creator and implementation-planner get `Agent` and delegate research to parallel researchers; spec-creator's `skills:` list | all SDD roles | Course lesson L05 "Spec-Driven Development on Full Harness" (PDF export, read 2026-12-09) |
| Six clarification categories (data & loading, display & sorting, interactions, state & persistence, feedback, edge cases); feature spec template; provenance tags `reused / deterministic / new` | spec-creator | Course lesson L05 (a DevDigest working checklist, not part of EARS). The course's Ukrainian EARS triggers are replaced by English ones: specs are written in English (project decision) |
| Plan-First vs full SDD scorecard; pre-planning spec checklist; when to update a spec vs only the plan; `Supersedes`; cross-model review with only the artifact + checklist; build cost vs runtime cost; research in `research.md` | `sdd-spec` skill, spec-creator, implementation-planner | Course lesson L05 (pages 8, 12, 17, 22, 24) |
| UI state matrix, WCAG 2.2 AA checks | `ux-states-a11y` skill | [WCAG 2.2](https://www.w3.org/TR/WCAG22/); existing `@devdigest/ui` components (`client/src/vendor/ui`) |
| EARS patterns: ubiquitous, event-driven, state-driven, unwanted behaviour, optional feature | spec-creator | Mavin et al., "Easy Approach to Requirements Syntax", IEEE RE'09 |
| `tools:` listed → only those tools, so `Agent` must be listed explicitly to delegate | spec-creator, implementation-planner | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |

**Our own design choices, not taken from a source:**
- the exact tool sets and the blocked command and path lists in the guard hook, the read-only
  allowlist, fail-closed roles and the hook self-test;
- one `routing.json` as the skill map for planning, implementation, tests and review;
- the plan Status lifecycle and the Implementation log (under `/run-plan` in a sibling run file
  `<plan-name>.run.md`); only the implementer or the main session writes to a plan or its run file;
- the rule to stop after 3 failed fix attempts;
- spec-driven flow: the six clarification categories, EARS acceptance criteria with stable AC-IDs,
  `[NEEDS CLARIFICATION]` instead of guesses, spec Status `draft → approved → implemented`, every plan
  task mapped to AC-IDs, tests named after AC-IDs, "met" for an AC = implementation + verification;
- the model choice (opus for specs, planning, architecture review, brainstorming and insight
  curation; sonnet for implementation, tests, plan verification, docs and research);
- brainstorm: the verdict scale `GO | ADAPT | PARK | DROP`, the "already planned" checklist, a
  mandatory pre-mortem and variants for every idea;
- insight-curator: read-only proposals only, "no evidence → keep", the promotion table
  (skill / docs / spec / AGENTS.md by what the entry is), a pointer line stays in INSIGHTS.md;
- test-writer: no temporary mutation of product code, no MSW, unit tests by default;
- architecture-reviewer: tool first, then a manual pass; findings marked tool or manual; no quote →
  unverified; severity scale taken from `/pr-self-review`;
- plan-verifier: the four-value verdict scale, the backward pass as a scope-creep check, no fixes,
  an explicit "out of scope" section;
- doc-writer: the section map, "document the code, not the plan", "link, don't copy", about 10–15
  nodes per diagram, no new sections without the user.

## Adding or changing an agent

1. Keep the frontmatter minimal and least-privilege. Disallow `Agent` unless the agent really needs to
   delegate.
2. Give the agent a fixed output format and explicit stop conditions.
3. Enforce hard limits with a hook as well as the prompt. Add a role to `agent-guard.sh` and allow /
   block cases to `../hooks/tests/agent-guard.test.sh`, run it, then test in a live run after a
   restart.
4. Update the table and the agent's section on this page.
