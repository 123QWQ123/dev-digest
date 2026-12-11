# Spec: Project Context   |   Spec ID: SPEC-01   |   Status: implemented
Supersedes: —
Related: [docs/designs/2026-12-09-project-context-folder/](../docs/designs/2026-12-09-project-context-folder/) ·
README.md roadmap M5 "Project Context Folder" · course lesson L05, lab step 2 ·
`server/specs/m2-skills.md` (skills, effective set) · reviewer-core `## Project context` prompt slot ·
PR Brief (L05 homework) reads the reviewer's attached documents

## Problem & why
Reviewer agents see only the diff, the PR text, skills and repo-intel. The repo's own written intent,
such as specs, architecture docs and incident notes, never reaches the prompt. Agents therefore flag
deliberate design as defects and miss violations of documented rules. Users have no way to choose
which project documents an agent reads, or to see what that costs in tokens. After a run they cannot
check which document text the model actually received.

## Goals / Non-goals
- Goal: find, recursively, every markdown document under `specs/`, `docs/` and `insights/` folders
  of an imported repo (at any depth, e.g. `server/specs/`), and list each with its size in tokens and a
  full-text preview.
- Goal: attach documents, in an explicit order, to an agent (agent editor → Context tab) or to a
  skill (skill editor → Context tab; every agent that uses the skill inherits them).
- Goal: show the token cost of the attached set before a run.
- Goal: at run time, read the attached documents from the repo and inject their full text into the
  prompt as an untrusted `## Project context` block. *(rev 6: no token cap; the token count is only a
  visible estimate.)*
- Goal: the run trace's Prompt assembly shows a "Project context — attached specs" section where
  every attached document can be opened and read in full, exactly as it was sent.
- Non-goal: creating documents inside DevDigest. *(Editing an existing document's text in the local
  clone was added by SPEC-05 rev 3; there is still no commit, push or new file.)*
- Non-goal: automatic selection of documents by PR content. Selection is manual. An automatic
  selector is a separate feature.
- Non-goal: embeddings or semantic retrieval of chunks (`code_chunks.source='spec'`). Whole documents
  are injected.
- Non-goal: markdown files outside `specs/`, `docs/` and `insights/` folders (e.g. root `README.md`,
  `AGENTS.md`). They are not listed.
- Non-goal: configuring the search roots in the UI. They are server configuration.
- Non-goal: reading documents from the PR head / branch. Text comes from the repo's local clone
  (default branch, as last synced).
- Non-goal: the CI / GitHub Action runner path. It gets no project context in this spec.
- Non-goal: non-markdown files (`.mdx`, `.txt`, `.rst`, PDFs).

## User stories
- As a reviewer-agent owner, I attach `specs/security-baseline.md` to my Security Reviewer for repo
  `acme/payments` and see that it adds ≈ 210 tokens to every run.
- As a skill author, I attach `specs/public-api.md` to the `pr-quality-rubric` skill so that every
  agent using the skill gets it.
- As a user reading a finding, I open the run trace and read the exact text of each spec the agent saw.

## Acceptance criteria (EARS)

### Catalog (Project Context page)
- **AC-1** (verify: test) WHEN `GET /repos/:id/context` is called for a repo with a local clone, the
  endpoint shall return every `*.md` file in the clone that lies, at any depth, inside a folder named
  after one of the configured search roots (default `specs`, `docs`, `insights`, i.e. the glob
  `**/{specs,docs,insights}/**/*.md`). Each entry has its path relative to the repo root, size in
  bytes, token count and type. Files under `.git/`, `node_modules/`, `vendor/`, `dist/`, `build/` and `.next/` are excluded. The
  list is sorted by path, ascending.
- **AC-2** (verify: test) The `type` of a listed document shall be the name of its nearest ancestor
  folder that is `specs`, `docs` or `insights` (e.g. `server/specs/a.md` → `specs`,
  `docs/specs/b.md` → `specs`, `docs/adr/c.md` → `docs`).
- **AC-3** (verify: test) WHEN the user opens the Project Context page for the selected repo, the page
  shall list the documents from AC-1, each with path, type badge, token count and the names of the
  agents and skills it is attached to for this repo.
- **AC-4** (verify: test) WHEN the user activates Preview on a document (on the Project Context page
  or in a Context tab), the client shall show the document's full text rendered as markdown, with its
  path and token count.
  *(Superseded on the Project Context page by [SPEC-05](./2026-12-10-project-context-reader.md) AC-2: a reading
  pane replaces the modal there; the agent and skill Context tabs keep the modal.)*
- **AC-22** (verify: test) WHILE the Project Context page lists N documents of the repo, its footer
  shall show "N files · ≈ T tokens total", where T is the sum of the token counts of all N documents
  (independent of the filter).
- **AC-5** (verify: test) IF the repo has no local clone, or the clone cannot be read, THEN the
  Project Context page and both Context tabs shall show an error state with a Retry action instead
  of an empty list.

### Attaching (agent and skill Context tabs)
- **AC-6** (verify: test) WHEN the user ticks or unticks a document in the agent editor's Context tab,
  the attachment set for (agent, selected repo) shall be saved, and it shall be returned unchanged after
  a page reload.
- **AC-7** (verify: test) WHEN the user ticks or unticks a document in the skill editor's Context tab,
  the attachment set for (skill, selected repo) shall be saved, and it shall NOT create a new skill version.
- **AC-8** (verify: test) WHEN the user reorders attached documents by drag or by keyboard (↑/↓ move
  controls), the saved order shall be the order used in the prompt (AC-12).
- **AC-9** (verify: test) WHILE a Context tab shows N attached of M documents, the header shall show
  "N of M attached", and the footer shall show the sum of the attached documents' token counts as
  "≈ T tokens".
- **AC-10** (verify: test) WHERE the effective documents' total (agent tab: own + effective skills'
  documents; skill tab: own) exceeds 20 000 tokens, the Context tab shall show a soft notice
  `context.attach.largeNotice` naming that total. The notice drops nothing: every document is still
  injected (AC-13). *(rev 6: was a budget warning listing dropped documents.)*
- **AC-11** (verify: test) IF an attached path no longer exists in the clone, THEN the Context tab
  shall show that attachment with a "missing" marker and a Remove action, and the attachment shall not
  count towards the token total.
- **AC-21** (verify: test) IF saving an attachment set fails (network error or non-2xx response), THEN
  the Context tab shall show the attachment set (ticks and order) that the server holds, and it shall
  show an error message (message key `context.attach.saveError`). *(rev 4: was "restore the ticks and
  order that were saved before the change".)*

### Injection at run time
- **AC-12** (verify: test) WHEN a review run starts for a PR of repo R, the prompt's
  `## Project context` block shall contain the full current text of the effective documents, in this
  order: first the agent's attachments for R, in the agent's order, then the attachments for R of each
  effective skill (link enabled AND skill enabled), in the agent's skill order. A path that appears
  more than once is included only at its first position.
- **AC-13** (verify: test) WHEN a run resolves its effective documents, it shall include every readable
  one in full, whatever their total token count, with status `included` and its token count (e.g.
  documents 50 000 / 40 000 / 20 000 → included / included / included). There is no token cap.
  A `project_context_budget` value stored before rev 6 shall be ignored. *(rev 6: was a workspace
  budget that dropped documents as `over_budget`.)*
- **AC-23** (verify: test) The `## Project context` block shall group the included documents by type
  under one `### specs` / `### docs` / `### insights` sub-heading per type present: groups in the
  order their first document appears in the AC-12 order, documents inside a group in the AC-12 order.
  The skill tab's "Serializes as" preview and the trace's per-document text (AC-18) shall follow the
  same grouping. Budget selection (AC-13) and the trace entry order (AC-17) keep the AC-12 order.
- **AC-14** (verify: test) IF an attached document is missing or unreadable when the run starts, THEN
  the run shall continue without it (reason `missing`) and shall not fail.
- **AC-15** (verify: test) Each injected document shall be wrapped as untrusted data with its repo
  path as the label, behind the existing injection guard.
- ~~**AC-16**~~ removed in rev 6: there is no project-context budget, and the Settings section
  "Review" that held it is gone.

### Trace (Prompt assembly)
- **AC-17** (verify: test) WHEN a run included or dropped at least one project-context document, its
  trace's Prompt assembly shall show a section titled "Project context — attached specs". The section
  shall list every document with its path, its source (agent or skill name), its token count and its
  status (`included` / `missing`; `over_budget` appears only on traces stored before rev 6).
- **AC-18** (verify: test) WHEN the user expands an included document in that section, the trace
  shall show the full text exactly as it was injected into that run, and that text shall not change if
  the repo file changes later.
- **AC-19** (verify: test) WHEN a run had no attached documents, the Prompt assembly shall not show
  the section, and the run's prompt shall contain no `## Project context` block.

### End-to-end check
- **AC-20** (verify: demonstration — model output is not deterministic) WHEN a document stating the
  invariant "module `api/` does not import `db/` directly" is attached to a reviewer, and that reviewer
  runs on a PR that adds such an import, at least one finding shall name that document's path as the
  violated rule. Evidence: the finding plus the trace showing the document `included`.

## Edge cases
- Repo with no matching markdown files → Project Context page and Context tabs show an empty state
  (message key `context.empty`, rewritten to "No documents in specs/, docs/ or insights/"). AC-1
  returns `[]`.
- `README.md` at the repo root or a `.md` outside the three folders → not listed (non-goal).
- Many documents (> 200) → the list stays scrollable. The "Filter documents…" field narrows it by path
  substring (case-insensitive). The filter changes only what is shown, never the attachments.
- Very large attached set (e.g. several 20 000-token plans) → all of it is injected (AC-13); AC-10
  shows the soft notice. Provider context limits are not checked here; a run that exceeds the
  model's context fails like any oversized prompt. *(rev 6.)*
- Same path attached both to the agent and to one of its skills → counted once in the agent's
  token total (AC-9 for the agent tab shows its own attachments; the effective total is in the AC-10 warning).
- Agent with attachments only for repo A reviews a PR of repo B → no project context (AC-19).
- Skill globally disabled or unticked for the agent → its documents are not injected (AC-12 effective set).
- Clone resynced between attaching and running → the run uses the text at run start; the trace keeps
  that snapshot (AC-18).
- Symlinked `.md` pointing outside the clone → not listed and not readable (see Security).
- Non-UTF-8 / binary content with `.md` extension → listed with token count 0 and status `missing` at
  run time.
- Document larger than 2 MB → listed with token count 0 and not read; status `missing` at run time.
- Path containing `"`, `<`, `>` or `&` → escaped in the untrusted block's label, so it cannot close or
  forge a delimiter (AC-15).
- Saving an attachment set that still contains a path missing from the clone (AC-11) → the save keeps
  that path; only paths that were never attached must be in the AC-1 listing. Removing one missing
  attachment never fails the save of the rest.
- Context tab opened with no repo selected → prompt to select a repo, no list.
- Old traces written before this feature → no section (field absent), no error.

## Module interaction
- client: Project Context page `/repos/[repoId]/context` with a new "Project Context" sidebar item in
  the WORKSPACE group (only the active-key mapping exists today, not the item);
  new **Context** tab in the agent editor (next to Config / Skills / Stats) and in the skill editor
  (next to Config / Preview / Versions); new section in the RunTraceDrawer
  Prompt assembly.
- server: new `context` module. The search roots are server configuration: env
  `PROJECT_CONTEXT_ROOTS` (comma-separated folder names), default `specs,docs,insights`.
  - `GET /repos/:id/context`: list. Reuses the pre-declared `SpecFile` contract, extended with `tokens`
    and `type`.
  - `GET /repos/:id/context/file?path=`: full text.
  - Read and replace the attachment sets for an agent and for a skill, scoped to a repo.
  - The run executor resolves the effective documents and passes their text to reviewer-core as
    `specs`, and writes trace entries.
- reviewer-core: renders `specs` as delimiter-wrapped `## Project context`, labelled by path, with
  one `### <type>` sub-heading per document type (AC-23).
- DB: new attachment storage (owner kind agent|skill, owner id, repo id, path, position). (rev 6: the
  workspace budget setting is gone.) Attachments store paths only, never document text. Deleting an agent,
  skill or repo removes its attachments.
- Trace contract: `specs_read` is filled with the included paths. `PromptAssembly` gains a per-document
  metadata list (path, source, tokens, status), without the text. The full text shown by AC-18 comes
  from the injected block that the trace already stores (`prompt_assembly.specs`), so it is not stored twice.
- Dependencies down: clone missing → list returns an error (AC-5), the run continues with no context
  (AC-14). Tokenizer unavailable → token counts fall back to the existing estimator that
  `POST /tokens/count` uses.

```mermaid
flowchart LR
  subgraph client
    PC[Project Context page] --> L
    AT[Agent / Skill Context tab] --> L
    AT --> S
    TR[Run trace · Prompt assembly]
  end
  L[GET /repos/:id/context] --> CM[context module]
  S[PUT attachments] --> CM
  CM --> CL[(local clone *.md)]
  CM --> DB[(attachments + budget)]
  EX[run executor] --> CM
  EX --> RC[reviewer-core assemblePrompt<br/>## Project context]
  EX --> T[(run_traces)]
  T --> TR
```

## Non-functional
- Performance: `GET /repos/:id/context` p95 ≤ 1 s for a repo with ≤ 500 markdown files totalling
  ≤ 5 MB (analysis). Resolving context adds ≤ 300 ms to run start (analysis).
- Cost: 0 extra LLM calls. Prompt input grows by the tokens of the attached documents, uncapped (rev 6).
- Security: paths are accepted only when they are in the AC-1 listing of that repo. Traversal (`..`,
  absolute paths) and symlinks resolving outside the clone are rejected with 400 / not listed. Document
  text is untrusted (AC-15).
- Accessibility: checkboxes have the document path as their accessible name. Reordering is possible
  by keyboard (AC-8). The Preview dialog traps focus and closes on Esc. The "N of M attached" and
  token total updates are announced via a polite live region.
- Observability: the run log records one line with included / dropped counts and the total injected
  tokens. The trace's per-slot `prompt_tokens.specs` stays filled.
- i18n: all new strings are message keys in `client/messages/en/context.json` / `runs.json`.

## Inputs (provenance)
- Markdown files of the repo → [deterministic: local clone file system]
- Token counts → [deterministic: existing tokenizer behind `POST /tokens/count`]
- Effective skill set and order for an agent → [reused: M2 skills effective set]
- No model output is used. [new: 0 LLM calls]

## Untrusted inputs
- Content of repo markdown files (any contributor can write them; a PR author can land text on the
  default branch). It is injected only as delimiter-wrapped `<untrusted>` data under the existing
  `INJECTION_GUARD`, and it can never change the system prompt, skills or output schema.
- File paths from the repo, shown in the UI and the trace. They are rendered as text, never as HTML.

## Design review
- Source: `agent-context-tab.png`, `skill-context-tab.png`.
- Design shows no repo selector in the tabs, while agents and skills are workspace-wide → attachments
  are scoped to the repo selected in the shell repo switcher (AC-6, AC-7; decided with the user).
- The skill tab's "Serializes as" shows a path list under `## Project specifications`, which differs
  from the agent tab's "`## Project context` block" → unified. Full text goes into `## Project context`
  (AC-12). The skill tab's serialize preview lists the paths that will be injected, grouped by type (AC-23).
- Only the happy state is drawn: loading, empty, error, missing file and over-budget are added →
  AC-5, AC-10, AC-11, Edge cases.
- The drag handle alone is not accessible → keyboard reordering (AC-8).
- The token total in the design (≈ 317) counts only the agent's own docs → kept (AC-9); the effective
  total with inherited skill docs goes into the budget warning (AC-10).
- The design shows the type badge only for `specs/ docs/ insights/` → only those folders are searched,
  recursively, following the L05 lab (AC-1, AC-2; decided with the user, replacing the earlier
  "all `*.md`" answer).
- The design has no Project Context page → the page is a catalog with preview and "attached to"
  information. Attaching stays in the Context tabs (decided with the user).
- Rejected: the existing `context.json` "Drop your PRDs under `.devdigest/specs/`" copy and the
  "edit / Save" editor keys. Documents are read-only and come from anywhere in the repo.

## Verified facts
| Fact | Evidence |
|---|---|
| reviewer-core already renders `specs` as delimiter-wrapped `## Project context` between repo skeleton and callers | `reviewer-core/src/prompt.ts:125-128`, `:149` |
| Trace contract already has `prompt_assembly.specs`, slot `specs` in `PromptTokens` and `specs_read` | `server/src/vendor/shared/contracts/trace.ts:45`, `:66`, `:133` |
| The executor injects no specs today (`specs_read: []`) | `server/src/modules/reviews/run-executor.ts:333` |
| A `SpecFile` contract and client hooks for `GET /repos/:id/context` are pre-declared, but no server route or page exists | `server/src/vendor/shared/contracts/platform.ts:257`, `client/src/lib/hooks/core.ts:124`, `client/src/app/repos/[repoId]/` (only `conventions`, `pulls`) |
| Skills reach the prompt only via the effective set (link AND skill enabled) | `server/src/modules/reviews/run-executor.ts:197`, server/INSIGHTS.md 2026-11-27 |
| The sidebar has no "Project Context" item yet; only the active-key mapping for `/context` exists | `client/src/vendor/ui/nav.ts:21-35`, `client/src/components/app-shell/helpers.ts:30` |
| Trace UI already renders a `specs` block in Prompt assembly with tokens | `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/_components/TraceBody/TraceBody.tsx:107` |

## [NEEDS CLARIFICATION]
| # | Category | Question | Blocks |
|---|---|---|---|
| — | — | none open (repo scoping, page role, discovery scope and budget answered by the user 2026-12-09) | — |

## Revisions
- rev 2 (2026-12-09): after the implementation-planner review, decided with the user. AC-1 now names
  configured search roots (env `PROJECT_CONTEXT_ROOTS`) instead of a free glob. AC-13 is reworded as
  skip-and-continue. The sidebar fact is corrected, and the budget lives in a Settings section
  "Review". New edge cases: file > 2 MB, escaped path label, save keeps missing attached paths.
  AC-21 added: the failure sibling of AC-6 / AC-7 (failed save → rollback + error message).
- rev 3 (2026-12-09): AC-22 added (Project Context page footer "N files · ≈ T tokens total"), from the
  L05 lab video, where the design's "Indexed N files · chunks" footer becomes a token total. Decided by
  the user during /run-plan; implemented in fix round 1.
- rev 4 (2026-12-09): AC-21 reworded — on a failed save the tab shows the set the server holds
  (refetched) instead of restoring a client-side snapshot; same outcome, no stale snapshot across repo
  switches (review finding R3-2, decided by the user).
  Behaviour was confirmed by the user, so the status stays `approved`.
- rev 5 (2026-12-10): post-review follow-ups, decided by the user. AC-23 added: `## Project context`
  is grouped by document type with `### specs/docs/insights` sub-headings, also in the "Serializes as"
  preview. AC-1 edge: `dist/`, `build/` and `.next/` are excluded from the scan too.
- rev 6 (2026-12-11): aligned with the L05 lab video ("no hard token limit, only a visible
  estimate"), decided by the user. AC-13 no longer caps (every readable document is included); AC-10
  becomes a soft notice above 20 000 effective tokens; AC-16 and the Settings section "Review" are
  removed; `over_budget` stays in the trace contract only for traces stored earlier. Reason: the
  default 8 000-token budget silently dropped typical documents (plans in `docs/plans/` are 14–22 k
  tokens each).

- rev 7 (2026-12-11): Context tab layout aligned with the L05 lab video screenshot, decided by the
  user. Each row is a switch (`role="switch"`, named by the path) instead of a checkbox, with the file
  name over its folder and the attach position `#n`. The filter is its own full-width row. The AC-9
  token total moves from the footer to the line under the title ("≈ T tokens attached · injected …").
  Behaviour is unchanged.

## Sources
- L05 lab step 2: recursive reader over `specs/ docs/ insights/` with configurable roots and
  default glob `**/{specs,docs,insights}/**/*.md`; manual attachment only; Context tab for agents
  and "Project context to use" for skills; run-executor injects `## Project context` as untrusted
  data; metadata stores paths, not text; trace shows `specs_read`, the documents and their tokens;
  no extra LLM call; demo with the `api/` → `db/` invariant (AC-20).
