# `context` — Project Context

Lets a user attach repo documents (markdown under `specs/`, `docs/`, `insights/`) to an agent or a
skill. On a review run the attached documents of the agent and its effective skills are injected into
the prompt as untrusted `## Project context` blocks, all of them (no token cap). The Project Context
page can save an edited document's text into the local clone (`PUT .../file`).

Spec: [`specs/2026-12-09-project-context.md`](../../../../specs/2026-12-09-project-context.md).
Plan and review history: [`docs/plans/2026-12-09-project-context.md`](../../../../docs/plans/2026-12-09-project-context.md).
Routes are listed in the [API map](../../../README.md#project-context-routes); this page covers the
module internals and the run-time flow.

## Layout

| File | Role |
|------|------|
| `routes.ts` | the seven HTTP routes: list, file (GET read, PUT save), two attachment routes, `POST .../reindex`, `GET .../sync` |
| `service.ts` | `ContextService`: listing, single file, `saveFile`, attachments, `resolveForRun`, `reindex`, `syncState` |
| `domain.ts` | pure rules: `isContextDoc`, `docTypeFor`, `resolveEffective`, `toEntries`, `decideReindex` |
| `repository.ts` | access to `project_context_attachments`, plus read-only `jobs` / last-sync lookups (always scoped by `workspace_id`) |
| `ports.ts` | `ProjectDocsSource` port; fs implementation in `src/adapters/docs/index.ts` |
| `index.ts` | `createProjectContextResolver`, the only surface other modules use (the review executor) |

Table `project_context_attachments` (`src/db/schema/context.ts:138`) stores **paths only**, never
content; exactly one of `agent_id` / `skill_id` is set (CHECK), `position` keeps the order, and a path
is unique per (repo, owner).

## Document rules

- A context document is a `.md` file with an ancestor folder named in `PROJECT_CONTEXT_ROOTS`
  (default `specs,docs,insights`), outside `.git`, `node_modules`, `vendor`, `dist`, `build`, `.next`
  (`domain.ts:13`, `ports.ts:25`).
- `type` is the nearest ancestor that is a root; a custom root is typed `docs` (`domain.ts:21-29`).
- Token counts are cached per (repo, path, size, mtime) in an LRU map of at most 20 000 entries
  (`service.ts:16`, `service.ts:224-246`).

## Run-time flow

What happens when a review run starts. `resolveForRun` never throws: any failure returns an empty
result and the run continues without context (`service.ts:135-181`).

```mermaid
sequenceDiagram
  participant Ex as run-executor
  participant Svc as ContextService.resolveForRun
  participant DB as project_context_attachments
  participant Fs as docs adapter (clone)
  participant Core as reviewer-core assemblePrompt
  Ex->>Svc: workspace, repo, agent, effective skills
  Svc->>DB: attachments of agent and skills
  Svc->>Svc: effective set (agent first, then skills, first path wins)
  loop each document in order
    Svc->>Fs: read(path) (roots re-checked, no symlink, 2 MB, strict UTF-8)
    Svc->>Svc: missing (unreadable / gone) → status missing, else included
  end
  Svc-->>Ex: included, entries (included / missing), totalTokens
  Ex->>Core: specs = included paths and text
  Core-->>Ex: prompt with untrusted blocks under ## Project context
  Ex->>Ex: trace: prompt_assembly.project_context = entries, specs_read = included paths
```

Details:

1. **Effective set.** Agent documents first, then each effective skill's documents in skill order
   (skill link and skill both enabled). A path repeated later keeps its first position
   (`domain.ts:42-55`).
2. **No cap.** Every readable document is `included` with its token count; an unreadable or vanished
   one is `missing` with 0 tokens (`toEntries`, `domain.ts`). The former workspace budget
   (`project_context_budget`, `over_budget`) was removed in SPEC-01 rev 6; `over_budget` stays in the
   trace contract only so older traces still parse.
3. **Prompt.** The executor passes `specs: [{ label: path, content, group: type }]` only when at
   least one document is included (`run-executor.ts:247-250`). `assemblePrompt` renders them as one
   `<untrusted source="<path>">` block each under `## Project context`, gathered under one
   `### specs` / `### docs` / `### insights` sub-heading per type, groups in order of first
   appearance (`renderProjectContext`, `reviewer-core/src/prompt.ts`). Budget and trace entries keep
   the effective order; the trace UI matches texts to entries by label.
4. **Trace.** `prompt_assembly.project_context` carries every entry with its status (omitted when
   there are no entries) and `specs_read` lists the included paths (`run-executor.ts:327`, `:359`).
   The run log gets one summary line, or a note when resolution failed (`run-executor.ts:215-225`).

## Resync (reindex) and last sync

`POST /repos/:id/context/reindex` is a thin start-or-join in front of the repo-intel resync job
(`RESYNC_JOB_KIND`, imported from `repo-intel/types.ts`; the job itself is owned by repo-intel).

1. `requireRepo` (404 unknown, 422 `repo_not_cloned`).
2. A call already deciding for the same repo is awaited and answered as `joined` (concurrent calls
   start one job).
3. `decideReindex` (pure): a queued/running resync job of the repo (any route) wins and is joined;
   else a start less than `REINDEX_THROTTLE_MS` (30 s) after the previous start of this app instance is
   `429 reindex_throttled` with the seconds left; else enqueue. An enqueue failure is `503
   reindex_unavailable` and does not count against the window.
4. One log line per request (`started` / `joined` / `throttled` / `error`, job id); for a started job a
   second line on completion with the duration and the document count before and after.

`GET /repos/:id/context/sync` returns the repo's last sync (`repos.last_synced_at` / `last_synced_sha`,
written by the clone job and by a successful resync job, through each owner module's repository) and the
newest resync job (status and finish time only, never `jobs.error`).

The resync job handler fails the job when `resyncRepo` reports `no_clone` or `sync_failed:*`; the
degraded `IndexResult` of `resyncRepo` itself is unchanged. The throttle state (`starts`, `pending`) is
built per `createContextService` call, so it is per app, never module-level.

## Edit-in-place (save)

`PUT /repos/:id/context/file { path, content }` (SPEC-05 rev 3) replaces the text of a document that is
already in the listing. `saveFile` runs the same path checks as the file read (`requireDoc`: normalized
path, a context root, `statMarkdown` = regular file with no symlink on the path), rejects text over
2 MiB or containing NUL (`invalid_content`), then `ProjectDocsSource.write` opens the file with
`O_WRONLY | O_NOFOLLOW` and **no `O_CREAT`**, so it never creates a file and never follows a link
swapped in after the check. No git commit or push and no LLM call. The next run reads the saved text
(runs always read the clone at run start); a resync (`git reset --hard`) discards it.

## Security notes

- **Paths come only from the listing.** `PUT` accepts a path only if it is in the current listing or
  already attached to the owner, and rejects duplicates (`service.ts:113-122`). `GET .../file`
  accepts only a normalized path (no `.`/`..`, backslash or leading `/`) that passes the same root
  rules and `statMarkdown` (`service.ts:75-89`). The run re-checks every attached path against the
  roots before reading (`service.ts:162`).
- **No symlinks.** The listing skips links (`adapters/docs/index.ts:48-49`); `statMarkdown` requires
  the real path to equal the resolved path under the real clone root (`:68-83`), and `read` goes
  through the same check.
- **2 MB cap.** Files over `MAX_CHECKOUT_FILE_BYTES` (2 MiB, `platform/contained-read.ts:5`) are
  unreadable (`adapters/docs/index.ts:88`).
- **Strict UTF-8.** Bytes containing NUL or invalid UTF-8 are rejected with a fatal `TextDecoder`
  (`adapters/docs/index.ts:90-97`). An unreadable file is `422 file_unreadable` on preview and
  `missing` at run time.
- **Untrusted content and label escaping.** Document text is wrapped in `<untrusted>`; a literal
  `</untrusted>` inside is neutralised, and the label (a repo path an attacker may control) has
  `"`, `<`, `>`, `&`, CR and LF replaced by `_` so it stays inside the attribute
  (`reviewer-core/src/prompt.ts:47-53`).
