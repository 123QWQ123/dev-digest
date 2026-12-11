# Spec: Project Context reader + docs resync   |   Spec ID: SPEC-05   |   Status: approved
Supersedes: [SPEC-01 AC-4](./2026-12-09-project-context.md#catalog-project-context-page), page part only: on the
Project Context page, the preview modal is replaced by the reading pane (AC-2). The Context tabs keep the modal.
Related: [SPEC-01 Project Context](./2026-12-09-project-context.md) (implemented) ·
[docs/designs/2026-12-09-project-context-folder/](../docs/designs/2026-12-09-project-context-folder/) (agent and skill tabs only; no page design) ·
server/INSIGHTS.md 2026-12-09 "refresh only fetches" entry

## Problem & why
The implemented Project Context page (SPEC-01) is a filtered list, and each document opens in a
preview modal. To read several documents you open and close a dialog for every one. The page has no
persistent view of which document is open, no place to try out wording changes, and no sign of how
fresh the listing is. Documents merged upstream also stay invisible until the user finds the right
repo-level action: `POST /repos/:id/refresh` only fetches, and only `POST /repos/:id/resync` moves
the clone's files. A review of SPEC-01 asked for a two-pane reader (file panel with the active file
highlighted, Edit tab, panel toolbar with a refresh action, "refreshed" caption) and for a dedicated
`POST /repos/:id/context/reindex`, so that new documents appear without a full repo update.

## Goals / Non-goals
- Goal: replace the page's list-and-modal with a two-pane reader. The left panel lists the documents
  and marks the active one. The right pane shows the selected document, with Preview and Edit tabs and
  a toolbar.
- Goal: an Edit tab that saves the edited text into the repo's local clone (rev 3; was an unsaved
  in-browser draft).
- Goal: a footer caption with the time (and commit) of the last clone sync.
- Goal: `POST /repos/:id/context/reindex` plus a Resync action in the left panel header. Together they
  sync the clone to the upstream default branch, so that newly merged documents appear.
- Non-goal: changing discovery rules, token counting, attachments, run-time injection or the trace
  (SPEC-01 AC-1, AC-2, AC-6 … AC-23 stay as they are).
- Non-goal: committing or pushing edits, creating files, or saving to the server DB or browser storage.
  Save writes only to the local clone's working tree (AC-21, AC-25); a resync discards it. *(rev 3:
  was "saving edits anywhere"; SPEC-01's read-only non-goal is narrowed accordingly.)*
- Non-goal: Upload, "new file" / "new folder" and Download actions (shown in the reference design's
  panel toolbar). Documents stay read-only and come only from the clone. The clone is reset on every
  sync, and the API is local-only with no auth (decided by the user, rev 2).
- Non-goal: attaching documents from the page. Attaching stays in the agent and skill Context tabs
  (SPEC-01 decision).
- Non-goal: changing the agent and skill Context tabs. Their preview modal (SPEC-01 AC-4) stays.
- Non-goal: MCP tools for project context. mcp-server reads no context route today, and none is added.
- Non-goal: automatic or scheduled resync.

## User stories
- As an agent owner, I click through five specs in the left panel and read each one without opening
  and closing a dialog.
- As a maintainer, I merge `docs/adr/0007.md` on GitHub, press Resync on the Project Context page, and
  see the new document in the list.
- As a spec author, I reword a rule in the Edit tab, save it, and the next review run uses the new
  wording, knowing a resync resets it to the upstream text.

## Acceptance criteria (EARS)

### Reader layout
- **AC-1** (verify: test) WHEN the Project Context page lists at least one document, the page shall
  show a left panel with every listed document (path, type badge, token count) as a flat list in
  path-ascending order (SPEC-01 AC-1 order), next to a reading pane. *(rev 2: flat list confirmed as
  the recommended default.)*
- **AC-2** (verify: test) WHEN the user activates a document in the left panel (click, or Enter /
  Space on the focused item), the reading pane shall show that document's full text rendered as
  markdown.
- **AC-3** (verify: test) WHILE a document is shown in the reading pane, its panel item shall be
  marked active with `aria-current="true"` and a visual marker that is not colour only.
- **AC-4** (verify: test) WHEN the page opens, the reading pane shall show the document named by the
  `?path=` query parameter. If there is none, it shall show the first document in panel order and write
  its path to `?path=` without adding a history entry. *(rev 2: selection in the URL.)*
- **AC-5** (verify: test) IF `?path=` names a path that is not in the listing, THEN the reading pane
  shall show the message `context.reader.notFound` ("This document is not in the list any more. Pick
  another one or resync."). The left panel shall stay usable.
- **AC-6** (verify: test) WHILE the selected document's text is loading, the reading pane shall show a
  skeleton in the shape of text lines.
- **AC-7** (verify: test) IF loading the selected document fails (422 `file_unreadable`, 400
  `invalid_path`, network error), THEN the reading pane shall show an error with a Retry action
  (message key `context.preview.loadError` for 422, `context.reader.loadFailed` otherwise). The left
  panel and the footer shall stay visible.
- **AC-8** (verify: test) WHILE the filter narrows the left panel, the document already shown in the
  reading pane shall stay shown, even when the filter hides its panel item.
- **AC-9** (verify: test) WHILE a document is shown, the reading pane toolbar shall show its path,
  type badge, token count, and the names of the agents and skills it is attached to for this repo (or
  "Not attached"). *(rev 2: Download removed.)*
- **AC-10** (verify: test) WHILE a document is shown, the reading pane shall offer two tabs: "Preview"
  (default) and "Edit". *(rev 2: Edit tab decided.)*
- ~~**AC-11**~~ removed in rev 2: Download is a non-goal. The reviewer's "Download" came from a
  misread design toolbar, and the user decided against it.

### Freshness and resync
- **AC-12** (verify: test) WHILE the page lists N documents, the footer shall show SPEC-01's
  "N files · ≈ T tokens total". After it, the footer shall show "Refreshed <relative time> · <short
  HEAD SHA>" for the repo's last successful clone sync, with the absolute date and time on focus and
  hover. *(rev 2: last clone sync time.)*
- **AC-13** (verify: test) WHEN `POST /repos/:id/context/reindex` is called for a repo with a local
  clone, the endpoint shall start the same job as `POST /repos/:id/resync` (sync the clone to
  `origin/<default branch>`, then the incremental repo-intel pass), and respond 202 with the job id.
  *(rev 2.)*
- **AC-14** (verify: test) WHILE a resync job of the repo is running, the Resync button in the left
  panel header shall be disabled with the label `context.reader.resyncing` ("Resyncing…"), announced
  through a polite live region.
- **AC-15** (verify: test) WHEN the resync job completes successfully, the page shall reload the
  document list and the footer. A document added by the sync shall appear in the left panel without
  a page reload.
- **AC-16** (verify: test) IF the reindex request or its job fails (no local clone, git fetch failure,
  job error), THEN the page shall show an inline `role="alert"` message `context.reader.resyncError`
  ("Couldn't resync the documents. The list shows the last synced state. Try again."). The previous
  list and selection shall stay shown.
- **AC-17** (verify: test) IF `POST /repos/:id/context/reindex` is called while a resync job of the
  same repo (started by this route or by `POST /repos/:id/resync`) is queued or running, THEN the
  endpoint shall respond 202 with that job's id, and no second job shall start. *(rev 2: join the
  running job.)*
### Edit tab (save to the local clone)
- **AC-18** (verify: test) WHEN the user opens the Edit tab, the reading pane shall show a labelled
  multi-line text field ("Document text") pre-filled with the document's current text. Its description
  shall be the notice `context.reader.editNotice` ("Save writes the text to this repo’s local clone
  only: no commit, no push. Reviews use the saved text from the next run. A resync resets the clone to
  the upstream branch and discards saved edits."). *(rev 3: was the "Draft only" notice.)*
- **AC-19** (verify: test) WHILE the edited text differs from the document text, the Preview tab shall
  render the edited text and show the badge `context.reader.unsavedDraft` ("Unsaved changes") with a
  Save action and a "Discard changes" action that restores the document text. The toolbar token count
  stays the document's until a save.
- **AC-20** (verify: test) IF the user selects another document, starts a resync, or follows an
  in-app link while there are unsaved changes, THEN the page shall ask
  `context.reader.discardConfirm` ("Discard your unsaved changes?") with the actions "Discard" and "Keep
  editing", and the action shall go ahead only after "Discard". A browser reload or tab close shows the
  browser's leave-page prompt.
- **AC-21** (verify: test) WHEN the user activates Save, the client shall send
  `PUT /repos/:id/context/file` with the path and the edited text, and nothing before that (typing
  sends no request and writes no browser storage). While the request runs, Save and Discard are
  disabled ("Saving…"). On success the pane shows the saved text with no unsaved badge, announces
  `context.reader.saved` politely, and the list and attachment sets are refetched (new token count).
  On failure it shows `context.reader.saveError` with `role="alert"` and keeps the edited text.
  *(rev 3: was "the Edit tab sends no request".)*
- **AC-25** (verify: test) WHEN `PUT /repos/:id/context/file` is called with a path from the AC-1
  listing (same checks as the file read: normalized path, a context root, a regular file with no
  symlink on its path) and text of at most 2 MiB UTF-8 without NUL, the server shall replace that
  file's text in the local clone and return the document with its new token count. It shall never
  create a file, follow a symlink, commit, push or call an LLM. Otherwise it responds 400
  `invalid_path` / `invalid_content`, 404 for an unknown repo, 422 `repo_not_cloned` /
  `file_unwritable`, and the clone is unchanged. *(new in rev 3.)*
- **AC-26** (verify: test) WHEN a document was saved through AC-25 and a review run then injects it,
  the run's `## Project context` shall contain the saved text. *(new in rev 3.)*

### Resync: sync record, throttle, reload
- **AC-22** (verify: test) WHEN a clone job, a resync job or a reindex job of a repo completes
  successfully, the server shall record that time and the clone's HEAD SHA as the repo's last sync.
  The page reads them for AC-12. *(new in rev 2.)*
- **AC-23** (verify: test) IF `POST /repos/:id/context/reindex` is called less than 30 s after the
  previous reindex of the same repo was started, and no job of that repo is running, THEN the endpoint
  shall respond 429 `reindex_throttled` with the seconds left. The page shall show
  `context.reader.resyncThrottled` ("Synced moments ago. Try again in {seconds} s."). *(new in rev 2.)*
- **AC-24** (verify: test) WHEN the page opens while a resync job of the repo is queued or running,
  the page shall show the AC-14 in-progress state until that job ends. *(new in rev 2: state restored
  after reload.)*

## Edge cases
- Repo with no documents → SPEC-01 empty state (`context.empty`). No panel, no reading pane. The
  Resync action stays available, because new documents may exist upstream.
- Repo not cloned yet → SPEC-01 AC-5 error state. Reindex returns 422 `repo_not_cloned` (AC-16 on
  the page).
- Repo cloned before this feature (no recorded last sync) → the footer shows
  `context.reader.refreshedUnknown` ("Refreshed: unknown, resync to update") until the next successful
  sync (AC-22).
- Selected document removed upstream, then resynced → AC-5 not-found state. Its attachments show
  "missing" in the Context tabs (SPEC-01 AC-11). A run skips it (SPEC-01 AC-14).
- Resync finishes while the draft differs → not possible from this page without AC-20's confirm. A
  job started elsewhere (another tab, Blast Radius) reloads the list (AC-15), and the draft stays
  open until the user switches documents.
- Many documents (> 200) → the left panel scrolls on its own. The reading pane and footer stay in
  view. The filter narrows by path substring (SPEC-01 edge case).
- Very long paths → truncated in the panel from the start (the file name stays visible), with the full
  path as the item's accessible name and tooltip. The toolbar shows the full path, wrapped.
- Very long document (≤ 2 MB, SPEC-01 limit) → the reading pane and the Edit field scroll on their own.
- Unreadable document (non-UTF-8, > 2 MB; listed with 0 tokens) → AC-7 error with
  `context.preview.loadError`. The Edit tab is disabled for it.
- Resync pressed twice quickly → AC-14 disables the button. A request from another tab joins the
  running job (AC-17).
- Clone moved by a resync while a review run is resolving context → the run reads whatever is on disk
  at read time. SPEC-01 AC-18 keeps the trace snapshot.
- Narrow window (320 px) → the panel and the reading pane stack vertically, and no action is lost.

## Module interaction
- client: the Project Context page `/repos/[repoId]/context` changes layout: a left panel with a header
  Resync action, a reading pane with Preview and Edit tabs and a toolbar, and the footer. It reuses
  the existing list and file reads and the pre-declared but unused reindex hook (today typed
  `IndexStatus`, which will change to the job response). Unsaved edits live only in page state; Save calls `PUT /repos/:id/context/file` (rev 3). The
  Context tabs (`components/project-context/`) are unchanged.
- server: the `context` module gains `POST /repos/:id/context/reindex` and (rev 3) `PUT /repos/:id/context/file`
  (AC-25), which writes through `ProjectDocsSource.write` (no create, no symlink follow). It starts or joins the
  existing resync job, which repo-intel owns (`git.sync` + index). Job completion (clone, resync)
  records the last sync time and HEAD SHA. The listing and the file read are unchanged.
- Shared contract: the reindex response (job id) and the last-sync fields for AC-12. Edit the server
  copy of `@devdigest/shared`, then mirror it to the client (`check-shared.sh`).
- DB: one persisted last-sync time and SHA per repo (new).
- mcp-server: not affected. It reads no context, refresh or resync route.
- Dependencies down: GitHub unreachable or no token → the job fails (AC-16), and the list keeps the
  previous clone state. Clone missing → 422. Slow sync → the in-progress state persists (AC-14,
  AC-24) up to the job timeout (120 s).

```mermaid
sequenceDiagram
  participant U as User
  participant P as Project Context page
  participant API as context routes
  participant J as resync job (repo-intel)
  U->>P: Resync
  P->>API: POST /repos/:id/context/reindex
  alt resync job already queued/running
    API-->>P: 202 {jobId of running job}
  else started < 30 s ago
    API-->>P: 429 reindex_throttled
  else
    API->>J: enqueue resync
    API-->>P: 202 {jobId}
  end
  J->>J: fetch + reset --hard origin/<default>, incremental index
  J->>J: record last sync time + HEAD SHA
  P->>API: poll job until done
  P->>API: GET /repos/:id/context (relist + last sync)
```

## Non-functional
- Performance: switching documents shows cached text with no network call, and uncached text
  p95 ≤ 1 s for a 200 KB document (analysis). The list call keeps SPEC-01's p95 ≤ 1 s. Resync is
  bounded by the job timeout (120 s).
- Cost: 0 LLM calls. At most 1 reindex start per repo per 30 s (AC-23).
- Security: the API stays local-only with no auth. Reindex only syncs the read-only clone to the
  upstream default branch (no commit, no push, no code execution). Save writes only an existing,
  listed document in the clone, under the same path guards as reads (AC-25); nothing is kept in browser
  storage (AC-21). Document and draft text are untrusted and rendered with the existing link-restricted
  markdown renderer, never as raw HTML.
- Accessibility: the left panel is a list of buttons or links reachable with Tab. The active item has
  `aria-current`. The tabs are keyboard-operable (arrow keys). The Edit field has a visible label and
  the draft notice as its description. The discard confirm traps focus, closes on Esc ("Keep
  editing"), and returns focus to the control that triggered it. Resync status and errors use
  `aria-live="polite"` / `role="alert"`. The page has one `h1`. Every target is ≥ 24×24 px.
- i18n: new strings go in `client/messages/en/context.json` under `reader.*`. The action is named
  "Resync", the same word as the Blast Radius action that runs the same job (`blast.json` `resync`).
- Observability: the server logs one line per reindex request: repo id, outcome (started / joined /
  throttled / error), job id, and on completion the duration in ms and the document count before
  and after.

## Inputs (provenance)
- Document list and text → [reused: SPEC-01 `GET /repos/:id/context`, `GET /repos/:id/context/file`]
- Clone sync + index → [reused: repo-intel resync job (`git.sync` fetch + reset --hard, incremental index)]
- Last sync time and SHA → [deterministic: recorded on job completion (AC-22)]
- Edited text → [deterministic: user input, saved to the local clone on Save (AC-25)]
- [new: 0 LLM calls]

## Untrusted inputs
- Document text and paths from the repo clone (any contributor) → rendered as markdown text with
  restricted links. Paths are shown as text.
- `?path=` in the page URL → used only to look up a listed document. The client never requests a
  path that is not in the listing, and the server re-validates it (SPEC-01 Security).
- Text typed by the user → rendered with the same restricted renderer; sent only on Save, and written
  only to the listed file in the clone (AC-25).

## Design review
- Source: no design exists for the page. The `2026-12-09-project-context-folder` designs cover only the
  agent and skill tabs. Requirements come from the reviewer's text and the user's rev 2 answers.
- Left panel contents → AC-1 (flat, by path).
- "Edit" tab → AC-10, AC-18 … AC-21, AC-25, AC-26 (rev 3: save to the local clone, decided by the user).
- Panel toolbar from the reference design (path, "+", folder, Upload, refresh) → only refresh kept, as
  Resync (AC-13 … AC-17, AC-23, AC-24). "+", folder and Upload are non-goals.
- Download → rejected (non-goal, AC-11 removed).
- "Refreshed" caption → AC-12, AC-22.
- Missing states (loading, empty, error, not found, resyncing, resync error, throttled, unsaved
  draft, long path, narrow screen) → AC-5 … AC-7, AC-14, AC-16, AC-19, AC-20, AC-23, Edge cases.

## Verified facts
| Fact | Evidence |
|---|---|
| The document listing walks the clone on every `GET /repos/:id/context` (no list cache). Token counts are cached in memory per (repo, path, size, mtime). So a re-scan-only reindex changes nothing | `server/src/modules/context/service.ts:241-261`, `:263-285`; `server/src/modules/context/compose.ts:6-7` |
| On an existing clone, `refresh` only `fetch`es (the worktree stays). Only `git.sync` (resync) does `fetch --depth 50` + `reset --hard origin/<branch>` | `server/src/adapters/git/simple-git.ts:182-189`, `:215-228`; server/INSIGHTS.md:63 |
| Resync runs as a background job (202 + jobId) followed by a repo-intel index. Jobs have no dedupe or in-flight guard. The only rate limit is the global 120/min | `server/src/modules/repo-intel/routes.ts:43-66`, `server/src/platform/jobs.ts:50-92`, `server/src/app.ts:107-110` (researcher, lines spot-checked) |
| The repo DTO exposes only `last_polled_at` (set on clone-job completion and PR poll, not by resync). `SpecFile.updated_at` exists in the contract, but the context service never fills it | `server/src/vendor/shared/contracts/platform.ts:156`, `:277`; `rg updated_at server/src/modules/context` → no hits |
| A client hook for `POST /repos/:id/context/reindex` is pre-declared (typed `IndexStatus`). It has no caller and no server route | `client/src/lib/hooks/core.ts:140-146`; `server/src/modules/context/routes.ts:12-18` |
| The page today is one `ContextCatalog` component with a `DocPreviewModal`. There are no edit, download or refresh keys. Blast Radius labels the same job "Resync" / "Resyncing…" | researcher report (client); `client/messages/en/context.json`; `client/messages/en/blast.json:32-33` |
| mcp-server reads no context, refresh or resync route | researcher report: `mcp-server/src/infra/http-api.ts:36-42` |

## [NEEDS CLARIFICATION]
| # | Category | Question | Blocks |
|---|---|---|---|
| — | — | none open (NC-1 … NC-4 answered by the user 2026-12-10; NC-5, NC-6 recommended defaults confirmed by the user 2026-12-10) | — |

## Revisions
- rev 2 (2026-12-10): user answers applied.
  - NC-1: reindex starts the resync job (sync + incremental repo-intel). Touches AC-13, AC-15, AC-16.
  - NC-2: Edit tab is an unsaved in-browser draft for every document. Touches AC-10; new AC-18 … AC-21.
    The discard warning (AC-20) and the draft rendering in Preview (AC-19) are spec-creator proposals,
    confirmed by the user.
  - NC-3: Download, Upload and "+" / folder are non-goals. AC-11 removed; AC-9 changed.
  - NC-4: "Refreshed" is the last clone sync time + short HEAD SHA, persisted. AC-12 changed; new AC-22.
  - NC-5, recommended default (confirmed by the user): flat list by path; selection in `?path=`.
    Touches AC-1, AC-4.
  - NC-6, recommended default (confirmed by the user): a repeated request joins the running job
    (including a job started by `POST /repos/:id/resync`); ≤ 1 reindex start per repo per 30 s;
    in-progress state restored after reload. Touches AC-17; new AC-23, AC-24.
  - Wording: the page action is "Resync", matching Blast Radius (same job). AC-5, AC-14 and AC-16
    message texts changed accordingly.
  - Not split (user decision).
- rev 3 (2026-12-11): aligned with the L05 lab video (its spec's "Edit-in-place" AC-30 … AC-33),
  decided by the user. The Edit tab saves into the local clone: AC-18 … AC-21 rewritten, AC-25
  (`PUT /repos/:id/context/file`) and AC-26 (the next run uses the saved text) added. Goal, non-goal,
  user story, security and provenance updated.
- rev 4 (2026-12-11): page layout aligned with the L05 lab video screenshot, decided by the user. Full-
  height left panel headed "PROJECT CONTEXT" (the page `h1`) with the repo name; items show a file
  icon, the file name over its folder and tokens, an uppercase type badge, and the active item boxed
  (border + background) instead of a left bar; the AC-12 footer sits at the bottom of the panel. The
  reading pane puts the file name, the Preview / Edit tabs (pills) and "Used by N agents · names"
  (AC-9) in one row, with path, type and tokens on a line below. Behaviour is unchanged.
