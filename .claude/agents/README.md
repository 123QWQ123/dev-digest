# Project subagents

This page is a map of the subagents in this folder. Each agent's `.md` file holds its full rules. Read
that file before you change an agent's behaviour.

## At a glance

| Agent | Responsibility | Model | Writes code? | File |
|---|---|---|---|---|
| `researcher` | Answers a concrete question from the repo or from external sources, with evidence | sonnet | No | [researcher.md](researcher.md) |
| `planner` | Turns a task into a structured Development Plan | opus | No. It writes only the plan file | [planner.md](planner.md) |
| `implementer` | Executes an approved plan in server/, client/ and reviewer-core/ | sonnet | Yes | [implementer.md](implementer.md) |

The `model:` set in an agent file is used as is. When an agent does not set a model, the main session
asks the user which model to use.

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

`researcher` sits outside the pipeline. Any agent, or the main session, can call it for a fact-finding
question.

## Agents

### researcher

- **Responsibility:** read-only research in one of two modes. The *repository* mode answers where or
  how something is implemented and why. The *external* mode covers library docs, APIs, changelogs and
  standards. If the question is not concrete, it returns only clarifying questions.
- **Tools:** Read, Grep, Glob, Bash (read-only commands), WebSearch, WebFetch.
- **Restrictions:** no file writes and no sub-agents. Web queries must not include project-specific
  data. These restrictions are rules in the agent's prompt. No hook enforces them.
- **Input:** one concrete question, plus its scope if known: package, version, repo or external.
- **Output:** a structured report returned as its final message:
  - TL;DR;
  - findings with confidence and evidence (`file:line` or a URL);
  - mismatches between docs and code;
  - sources;
  - a list of what is not found or unverified.

### planner

- **Responsibility:** produce a Development Plan that the implementer can execute without guessing.
  The plan:
  - follows each module's `INSIGHTS.md`, `AGENTS.md` and specs;
  - respects the architecture constraints from `CLAUDE.md`;
  - names for each task every skill that covers its files, taken from the same `routing.json` that
    the implementer uses, so the plan never contradicts the implementation rules.

  The planner never changes code.
- **Tools:** Read, Grep, Glob, Bash (read-only), and Write (for the plan file only). Edit,
  NotebookEdit and Agent are disallowed.
- **Preloaded skills:** `onion-architecture`, `frontend-architecture`. It reads the other skills'
  `SKILL.md` files to build the skill map.
- **Enforced by hook:** see [Guard hook](#guard-hook). The planner can write only
  `docs/plans/*.md`. In the shell it cannot run package scripts or change files.
- **Input:** a task description. If the goal or the done criteria are unclear, it returns clarifying
  questions instead of a plan.
- **Output:**
  - the file `docs/plans/<YYYY-MM-DD>-<slug>.md` with Status `DRAFT`. Its fixed sections:
    goal and done criteria, scope, context read, affected modules and contracts, tasks T1…Tn (files,
    skills, acceptance, verify command), order, test plan, risks, notes for the reviewers, a spec draft
    when no spec exists, and the Implementation log;
  - its final message: the plan path plus the full plan text, so the plan survives a lost file or
    session.

### implementer

- **Responsibility:** execute an approved plan task by task. For each task it:
  - applies the skills named in that task;
  - writes or updates tests;
  - runs the existing checks for the touched packages;
  - self-checks its own diff against the plan.

  The implementer does no architecture or security review, and makes no commits, pushes or PRs.
- **Tools:** Read, Grep, Glob, Edit, Write, Bash, Skill. Agent, WebFetch, WebSearch and NotebookEdit
  are disallowed. Its `permissionMode` is `acceptEdits`. This is ignored when the main session runs in
  auto, acceptEdits or bypassPermissions mode.
- **Skills:** it applies **every** project skill that covers the files it touches. The file → skill
  map is the canonical [`../skills/pr-self-review/routing.json`](../skills/pr-self-review/routing.json),
  so code is written under the same skills that `/pr-self-review` later reviews it against. The
  plan's "Skills" line is the minimum, not the limit. `security` is used as secure-coding guidance,
  not as a review. `onion-architecture` and `frontend-architecture` are preloaded. The rest are
  invoked through the Skill tool. `pr-self-review`, `engineering-insights` and `code-review` are never
  invoked by it.
- **Enforced by hook:** see [Guard hook](#guard-hook). It blocks git write operations, `gh`, Docker and
  the DB, and dependency changes. It also blocks edits to `.claude/`, CI, lockfiles, `.env` files and
  `client/src/vendor/shared`.
- **Input:** the path to a plan in `docs/plans/` with Status `APPROVED` or `IN PROGRESS`. Without
  such a plan it stops.
- **Output:**
  - edits to code and tests;
  - the plan's Status, which moves `IN PROGRESS` → `DONE` or `BLOCKED`;
  - one line appended to `## Implementation log` after each task;
  - its final message, an Implementation Report: status, tasks, changed files, skills applied, checks
    with their results, deviations from the plan, blockers, notes for the reviewers, and candidates for
    `INSIGHTS.md`. The main session records those candidates with `engineering-insights`.
- **Stops and escalates when:** a change is outside the plan, or needs an unplanned dependency,
  migration or contract change. It also stops when the plan contradicts the code, a spec or
  INSIGHTS.md, or when a check still fails after 3 fix attempts.

## Guard hook

[`../hooks/agent-guard.sh`](../hooks/agent-guard.sh) is a `PreToolUse` hook. It is wired through the
`hooks:` field in the frontmatter of `planner.md` and `implementer.md` and runs with the argument
`planner` or `implementer`.

- It applies **only inside those subagents**. The main session's git, push and PR flow is not
  affected.
- Exit code 2 blocks the tool call, and the subagent sees the reason.
- It matches command text against patterns. That stops accidental misuse, but it is not a sandbox: a
  deliberately obfuscated command can slip through.
- Agent definitions are cached per session. After you change an agent's frontmatter, restart Claude
  Code. A live test before the restart showed that the old definition stayed in use.

## Sources behind the planner and implementer rules

These pages were consulted on 2026-12-02.

| Rule in the agents | Source |
|---|---|
| Frontmatter fields: `tools` allowlist, `disallowedTools`, `model`, `permissionMode`, `skills` preload, `hooks` | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents start with a fresh context and only their final message returns, so the plan is written to a file *and* returned in full | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Subagents can spawn subagents (nesting depth limit), so `Agent` is disallowed for both agents | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| `permissionMode` is overridden by the main session's auto, acceptEdits or bypassPermissions mode | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Skills with `disable-model-invocation: true` cannot be preloaded, so `pr-self-review` stays manual | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Claude Code: Skills](https://code.claude.com/docs/en/skills) |
| A delegation states the objective, output format, tools and sources, and boundaries. This is the reason for the fixed plan and report templates and the "Out of scope" sections | [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) |
| Plan → validate → execute → verify → loop on failure, with a runnable check per step. This is the reason for "Verify" per task and the implementer's validation step | [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| A `description` states when to delegate and stays short. Details go in the body | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| Repo constraints: INSIGHTS.md first, shared copy, `arch:check`, package commands, no `docker compose down -v` | [`/CLAUDE.md`](../../CLAUDE.md), module `AGENTS.md` / `INSIGHTS.md` |

**Our own design choices, not taken from a source:**
- the exact tool sets;
- using pr-self-review's `routing.json` as the single file → skill map for planning, implementation
  and review;
- the plan Status lifecycle and the Implementation log;
- the rule to stop after 3 failed fix attempts;
- the blocked command and path lists in the guard hook;
- the model choice (opus for planning, sonnet for implementation).

## Adding or changing an agent

1. Keep the frontmatter minimal and least-privilege. Use `disallowedTools: Agent` unless the agent
   really needs to delegate.
2. Give the agent a fixed output format and explicit stop conditions.
3. If an agent has hard limits, enforce them with a hook as well as the prompt. Test the hook both
   directly and in a live run, after a restart.
4. Update the table and section on this page.
