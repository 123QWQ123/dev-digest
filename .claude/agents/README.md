# Project subagents

A map of the subagents in this folder: who does what, with which permissions, and which artifacts
pass between them. The full rules live in each agent's `.md` file. Read that file before you change
an agent's behaviour; this page does not repeat it.

## At a glance

| Agent | Responsibility | Model | Can change files | Hook-enforced | Input → Output | File |
|---|---|---|---|---|---|---|
| `researcher` | Answers one concrete question from the repo or external sources, with evidence | sonnet | No | No (prompt rules only) | question → research report (message) | [researcher.md](researcher.md) |
| `planner` | Turns a task into a Development Plan; never changes code | opus | Only `docs/plans/*.md` | Yes | task → plan file + plan text | [planner.md](planner.md) |
| `implementer` | Executes an approved plan with tests and checks | sonnet | Code and tests (not `.claude/`, CI, lockfiles, `.env`) | Yes | plan file → code, tests, plan log, report | [implementer.md](implementer.md) |

The `model:` in an agent file is used as is. When an agent sets no model, the main session asks the
user which model to use.

## Pipeline

```
task ──► planner ──► docs/plans/<date>-<slug>.md  (Status: DRAFT)
                          │  user reviews, sets Status: APPROVED
                          ▼
                     implementer ──► code + tests, Implementation log in the plan, report
                          │
                          ▼
       architecture review / security review (separate agents, not in this folder yet)
                          │
                          ▼
              user runs /pr-self-review ──► PR
```

`researcher` sits outside the pipeline. The main session calls it for fact-finding questions.
None of the three agents can spawn other agents.

## Shared skill map

`planner` and `implementer` use one file → skill map: the canonical
[`../skills/pr-self-review/routing.json`](../skills/pr-self-review/routing.json). The same map is used
later by `/pr-self-review`, so a plan, its implementation and the review all follow the same skills.

| Agent | How it uses skills |
|---|---|
| `planner` | Preloads `onion-architecture` and `frontend-architecture`. Reads every other assigned skill's `.claude/skills/<name>/SKILL.md`, plus any linked reference file relevant to the task. Writes the skill set into each task's "Skills" line and lists the skill files it read in the plan's "Context read" table. Cannot invoke skills. |
| `implementer` | Preloads the same two skills. Invokes every other covering skill through the Skill tool before editing. The plan's "Skills" line is the minimum, not the limit. |
| both | Never use `pr-self-review` or `engineering-insights`; the implementer also never uses `code-review`. `security` is secure-coding guidance, not a review. |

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

### planner

- **Responsibility:** a plan the implementer can execute without guessing. The plan follows each
  module's `INSIGHTS.md`, `AGENTS.md` and specs, respects the constraints from `CLAUDE.md`, and names the
  covering skills for each task (see [Shared skill map](#shared-skill-map)).
- **Model:** opus.
- **Permissions:**
  - tools: Read, Grep, Glob, Bash (read-only), Write (plan file only);
  - disallowed: Edit, NotebookEdit, Agent;
  - hook: writes only `docs/plans/<name>.md`; in the shell no package scripts, builds, tests,
    file mutation, redirection to files, `--fix`, git writes, `gh`, Docker or DB
    (see [Guard hook](#guard-hook)).
- **Input:** a task description. Unclear goal or done criteria → clarifying questions, no file.
- **Output:**
  - `docs/plans/<YYYY-MM-DD>-<slug>.md` with Status `DRAFT`, in a fixed template: goal and done criteria,
    scope, context read, affected modules and contracts, tasks T1…Tn (files, skills, acceptance,
    verify command), order, test plan, risks, notes for the reviewers, a spec draft when no spec
    exists, and an empty Implementation log;
  - its final message: the plan path, the full plan text (so the plan survives a lost file) and the
    decisions needed from the user.

### implementer

- **Responsibility:** execute an approved plan task by task: apply the covering skills, write or update
  tests, run the task's verify command, log progress, run the final checks of the touched packages,
  self-check the diff against the plan. No architecture or security review, no commits, pushes or PRs.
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
    `## Implementation log`;
  - its final message, an Implementation Report: status, tasks, changed files, skills applied, checks
    with results, deviations, blockers, notes for the reviewers, and `INSIGHTS.md` candidates
    (the main session records them with `engineering-insights`).
- **Stops and escalates when:** a change is outside the plan; an unplanned dependency, migration or
  contract change is needed; the plan contradicts the code, a spec or `INSIGHTS.md`; a check still
  fails after 3 fix attempts; an unrelated pre-existing failure blocks verification.

## Guard hook

[`../hooks/agent-guard.sh`](../hooks/agent-guard.sh) is a `PreToolUse` hook wired through the `hooks:`
field in the frontmatter of `planner.md` and `implementer.md`, with the argument `planner` or
`implementer`.

- It applies **only inside those subagents**. The main session's git, push and PR flow is not affected.
- Exit code 2 blocks the tool call, and the subagent sees the reason.
- It matches command text against patterns. That stops accidental misuse, but it is not a sandbox: a
  deliberately obfuscated command can slip through.
- Agent definitions are cached per session. After you change an agent's frontmatter, restart Claude
  Code. A live test before a restart showed the old definition still in use.

## Sources behind the planner and implementer rules

External pages were consulted on 2026-12-02. The "Agent" column shows whose rules each source shapes.

| Rule | Agent | Source |
|---|---|---|
| Frontmatter fields: `tools` allowlist, `disallowedTools`, `model`, `skills` preload, `hooks` | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| `permissionMode: acceptEdits`, and its override by the main session's mode | implementer | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents start with a fresh context and only their final message returns, so the plan is both written to a file and returned in full, and the report has a fixed format | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents can spawn subagents, so `Agent` is disallowed | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Skills with `disable-model-invocation: true` cannot be preloaded, so `pr-self-review` stays manual | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Claude Code: Skills](https://code.claude.com/docs/en/skills) |
| A skill is a folder with `SKILL.md` that links to reference files loaded on demand, so the planner reads `SKILL.md` and only the relevant linked files | planner | [Claude Code: Skills](https://code.claude.com/docs/en/skills), [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| A delegation states the objective, output format, tools and sources, and boundaries: fixed plan and report templates, "Out of scope", clarifying questions on an unclear task | both | [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) |
| Plan → validate → execute → verify → loop on failure, with a runnable check per step: "Verify" per task, plan validation before editing | both | [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| A `description` states when to delegate and stays short; details go in the body | both | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| Read `INSIGHTS.md` first; shared contracts copied with `check-shared.sh`; reviewer-core as TS source; per-package commands; no auth beyond 127.0.0.1; never `docker compose down -v` | both | [`/CLAUDE.md`](../../CLAUDE.md) |
| Module rules and gotchas | both | `server/`, `client/`, `reviewer-core/`, `e2e/` → `AGENTS.md`, `INSIGHTS.md` |
| Specs per feature; API map and DI flow; review pipeline; test and CI rules | planner | `<pkg>/specs/`, [`server/README.md`](../../server/README.md), [`reviewer-core/README.md`](../../reviewer-core/README.md), [`TESTING.md`](../../TESTING.md) |
| Onion layering enforced by `pnpm arch:check`; never `arch:baseline` | both | [`../skills/onion-architecture/`](../skills/onion-architecture/), [`../skills/frontend-architecture/`](../skills/frontend-architecture/) |
| File → skill map shared with the review | both | [`../skills/pr-self-review/routing.json`](../skills/pr-self-review/routing.json) |

**Our own design choices, not taken from a source:**
- the exact tool sets and the blocked command and path lists in the guard hook;
- one `routing.json` as the skill map for planning, implementation and review;
- the plan Status lifecycle and the Implementation log;
- the rule to stop after 3 failed fix attempts;
- the model choice (opus for planning, sonnet for implementation and research).

## Adding or changing an agent

1. Keep the frontmatter minimal and least-privilege. Disallow `Agent` unless the agent really needs to
   delegate.
2. Give the agent a fixed output format and explicit stop conditions.
3. Enforce hard limits with a hook as well as the prompt. Test the hook directly and in a live run,
   after a restart.
4. Update the table and the agent's section on this page.
