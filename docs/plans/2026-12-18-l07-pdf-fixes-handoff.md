# L07 — fixes vs the PDF (handoff, 2026-12-18)

Branch `fix/l07-agent-tokens` → draft PR #29 (fork `123QWQ123/dev-digest`). Source of truth: the L07 PDF
(`~/Downloads/L07 — Multi-agent + Observability + Memory _ Notion.pdf`). User decision 2026-12-18: fix all 5 PDF
mismatches, one commit each; Learn = "record + export" (no prompt injection).

## Done (pushed)
| Commit | What | PDF |
|---|---|---|
| f630559 | Tokens per agent in Multi-Agent Review columns/tabs | p.10 |
| 8ec329f | Live Log resumes via `Last-Event-ID`, `end` frame, client dedupe by seq | p.11 |
| 5c9e121 | Export wizard shows only GitHub Actions (no "soon" cards); SPEC-09 AC-3 | p.29 |
| 8110679 | `redactSecrets` on every trace write (`run-executor.saveTrace`) | p.11, p.35 |
| 8296114 | Learn → draft memory record (`POST /findings/:id/learn`, migration 0030, `learned_memory_id`, `memory.jsonl` export); SPEC-08 rev 4 AC-35–38, SPEC-09 rev 4 AC-8 | p.18, p.12 |
| 6bacbfd | CI run provenance: artifact `model`/`manifest_sha`/`node_version`, migration 0029, CI Runs "Run config"; SPEC-09 AC-63/R24, D3 revised | p.24 |

`/pr-self-review --quick` PASS covers only f630559 + 8ec329f → re-run before marking the PR ready.
Dev DB already migrated to 0030. `agent-runner/dist` rebuilt locally (RUNNER_VERSION 2); demo repo workflows get the
new fields only after re-export.

## Left
### 1. Learn (PDF p.18; memory record fields p.12) — DONE in 8296114 (decisions below kept for reference)
Not demoed live: the dev DB has no multi-run with findings; run a multi-agent review on a PR with findings to see it.
Decisions already made (keep them):
- `POST /findings/:id/learn` in the reviews module (next to accept/dismiss, `routes.ts:200`); idempotent: the same
  finding returns the existing record (200), a new one 201.
- Record: `content` = finding title + rationale (trimmed), `scope='repo'` (+ `repo_id` of the PR), `kind='learning'`,
  `status='draft'`, `author` = workspace user name (`users`/`workspace_members`), origin = finding.
- Migration on `memory`: add `status` (draft|confirmed|stale|revoked, default draft), `author`, `origin`
  (user_decision|finding|incident|adr|eval_case), `origin_ref` (finding id); unique (workspace_id, origin, origin_ref).
  Put run/agent/PR/file:line into `sources` jsonb.
- Shared contract: a `MemoryRecord` response (`contracts/knowledge.ts`); `FindingActionKind` already has `learn`.
- Client: `FindingCard` `showLearn` (`client/src/components/findings/FindingCard/FindingCard.tsx:133`) → enabled
  button + mutation hook in `lib/hooks/reviews.ts`, "Learned" after success; used by Multi-Agent Tabs view
  (`TabsView.tsx:62`).
- Export: `server/src/modules/ci/domain/files.ts:21` writes `memory.jsonl` = repo's non-stale/non-revoked records,
  one JSON per line (id, content, scope, kind, status, origin, origin_ref, author, created_at).
- Specs: SPEC-08 AC-25 + D2 (Learn enabled), new ACs from AC-35; SPEC-09 AC-8 / R5 (memory.jsonl not empty).
- Tests spec-first; run `pnpm db:migrate` after `pnpm db:generate`.

### 2. L06 evals (PDF p.32) — DONE (retro §3a): verify:l06 142 passed; eval runs Security/Performance/Reliability, $0.084
Run `cd server && pnpm verify:l06` and the eval cases of the 3 L07 agents; add the result to
`docs/retros/2026-12-16-l07-multi-agent-review-and-export-to-ci.md`.

### 3. Close-out — DONE 2026-12-19: `/pr-self-review` PASS @ 6a9426c after 3 fix rounds; PR #29 body updated; waiting for the user's ask to mark ready
Update PR #29 body (Summary lists all fixes), user runs `/pr-self-review`, mark ready only on the user's ask; never merge
without an explicit ask.
