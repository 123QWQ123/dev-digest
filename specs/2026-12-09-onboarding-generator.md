# Spec: Onboarding Generator — generator + API   |   Spec ID: SPEC-02   |   Status: draft
Supersedes: —
Related: [SPEC-03 Onboarding Tour page](./2026-12-09-onboarding-tour-page.md) (the UI over this API) ·
[docs/designs/2026-12-09-onboarding-generator/](../docs/designs/2026-12-09-onboarding-generator/) ·
README.md roadmap M5 "Onboarding generator" · course lesson L05 (lab, extra task) ·
`server/specs/m2-conventions.md` (accepted conventions as input) ·
[SPEC-01 Project Context](./2026-12-09-project-context.md) (not used as input, see Non-goals) ·
research companion [2026-12-09-onboarding-generator.research.md](./2026-12-09-onboarding-generator.research.md)

## Problem & why
A developer who opens an unfamiliar imported repo in DevDigest has no starting point. They cannot
see which files matter most, how the pieces connect, or how to run the project. The repo is already
indexed (import graph, PageRank file rank, critical import chains), but none of it is shown to a
newcomer. The Onboarding Generator turns the index into one stored tour per repo. The tour has a
short architecture narrative with a diagram, the critical paths, how to run the project locally, a
reading path ordered by file rank, and first tasks. The facts come from the index, not from the
model, so two developers get the same reading path for the same index. Each generation costs
exactly one model call. This spec covers generation, storage and the HTTP contract. The page is
SPEC-03.

## Goals / Non-goals
- Goal: generate and store one onboarding tour per imported repo on request, and return it over HTTP.
- Goal: one logical narrative LLM call per generation. The facts (reading path, critical paths,
  index size) are computed without the model.
- Goal: the guided reading path is ordered by repo-intel `file_rank`, highest first, with a stable
  tie-break, so the same index always gives the same path.
- Goal: every file path in the tour's structured fields exists in the repo index; every run command
  is grounded in a repo file.
- Non-goal: per-section or chained model calls, agents, tools, retrieval loops, or a schema re-prompt
  after invalid model output.
- Non-goal: editing the tour by hand in DevDigest.
- Non-goal: tours for a PR or a branch. The tour describes the default branch as last indexed.
- Non-goal: indexing languages repo-intel does not index today (only `.ts .tsx .js .jsx .mjs .cjs`);
  such repos get AC-12.
- Non-goal: SPEC-01 project docs (`specs/ docs/ insights/`) as model input.
- Non-goal: counters derived by the model such as "used by 14 routes" (shown in the design).
- Non-goal: running the run commands from DevDigest. They are shown and copied only.
- Non-goal: writing the tour into the repo folder (`sync_to_folder`); the setting stays without effect.
- Non-goal: MCP tool or CI export of the tour.
- Non-goal: automatic generation (on page open or on a new index). Generation happens only on request.

## Acceptance criteria (EARS)
- **AC-1** (verify: test, a mock provider counts requests) WHEN `POST /repos/:id/onboarding`
  generates a tour, the onboarding generator shall send exactly one logical narrative request to the
  provider and model configured for the `onboarding` feature in Settings → Feature Models, where
  transport retries of that same request (429, 5xx, timeout) are allowed and no schema re-prompt is
  sent.
- **AC-2** (verify: test) The guided reading path of a generated tour shall equal the first 10
  indexed files of the repo ordered by `file_rank` descending, with equal ranks ordered by path
  ascending, excluding test files, config files, type-declaration files and migrations, independent
  of the model output.
- **AC-3** (verify: test) The critical paths of a generated tour shall be the repo-intel critical
  paths of the repo (up to 5 import chains of 2–3 files, each starting from one of the
  highest-ranked files, files in import order), computed without the model.
- **AC-4** (verify: test) The generated tour shall contain exactly five sections in this order:
  Architecture overview, Critical paths, How to run locally, Guided reading path, First tasks, with
  all text in English.
- **AC-5** (verify: test) IF the model output references a file path in a structured field (a section
  link, a critical-path or reading-path annotation, a first-task file), and that path is not an
  indexed file of the repo, THEN the generator shall drop that item from the stored tour.
- **AC-6** (verify: test) IF the assembled model input exceeds 16 000 tokens, THEN the generator
  shall drop input sources in this order until the input fits: excerpts of top-ranked files, lowest
  rank first; then accepted conventions, lowest confidence first; then the root README beyond its
  first 4 000 tokens; then the repo map, truncated. Manifests, the compose file, `.env.example`, the
  reading path and the critical paths are never dropped.
- **AC-7** (verify: test) WHEN a tour is stored, its `sources` list shall name every input source with
  the status `used`, `truncated`, `dropped` or `unreadable`.
- **AC-8** (verify: test) IF the model call fails (provider error, timeout after transport retries,
  missing API key, or output that fails schema validation), THEN `POST /repos/:id/onboarding` shall
  return 422 `llm_key_missing` for a missing key and 502 for every other cause.
- **AC-9** (verify: test) IF a generation fails for any reason, THEN the previously stored tour of the
  repo shall stay unchanged.
- **AC-10** (verify: test) WHEN a tour is stored, `GET /repos/:id/onboarding` shall return it with its
  generation time, the index commit SHA, index status and indexed-file count it was built from, the
  model id, input and output tokens, and the cost in USD (null when the price is unknown).
- **AC-11** (verify: test) IF a generation for the same repo is already running, THEN
  `POST /repos/:id/onboarding` shall return 409 `onboarding_in_progress` without a model call.
- **AC-12** (verify: test) IF the repo index has no ranked files (no index, a failed index, or no
  supported source files), THEN `POST /repos/:id/onboarding` shall return 422 `index_not_ready`
  without a model call.
- **AC-13** (verify: test) The run commands of a generated tour shall be only commands that appear
  verbatim in the root README, a `package.json`, a compose file or `.env.example` of the repo, or
  that install dependencies or run a script declared in a `package.json` `scripts` field; every other
  model-proposed command is dropped.
- **AC-14** (verify: test) The First tasks section of a generated tour shall hold at most 5 tasks
  (the model is asked for 3–5), each referencing at least one file of the guided reading path; a
  task without such a reference is dropped.
- **AC-15** (verify: test) IF a client sends more than 10 `POST /repos/:id/onboarding` requests within
  one minute, THEN the API shall answer the excess requests with 429 without a model call.
- **AC-16** (verify: test) WHILE the repo index status is `partial`, WHEN a tour is generated, the
  stored tour shall record the index status `partial` (generation is not refused; only AC-12 refuses).
- **AC-17** (verify: test) IF the model input still exceeds 16 000 tokens after every AC-6 drop, THEN
  `POST /repos/:id/onboarding` shall return 422 `input_too_large` without a model call.

## Edge cases
- Repo in a language repo-intel does not index → AC-12.
- Re-index at the same commit gave a different file count (478 vs 607 at sha `ccab19f`,
  server/INSIGHTS.md:80) → the reading path is deterministic for one index state, not for one
  commit; staleness (SPEC-03) compares index SHAs only.
- Equal `file_rank` values → path ascending (AC-2).
- Fewer than 10 rankable files → all of them (AC-2); 0 → AC-12.
- No import edges → empty critical-path list, the section still exists (AC-3, AC-4).
- Model returns a reading-path order different from AC-2 → ignored.
- Paths in prose (markdown body) → not verified (AC-5 covers structured fields only).
- All first tasks dropped by AC-14 → the section is stored with an empty task list.
- No README / manifest / compose in the repo, or clone missing → those sources are `unreadable`
  (AC-7), generation continues; with no grounded command the list is empty (AC-13).
- Repo deleted → its tour is deleted with it (existing cascade on the `onboarding` table).
- Two requests at once (two tabs, double click) → AC-11.

## Module interaction
- server: new `onboarding` module with `GET /repos/:id/onboarding` (stored tour, 404 when none) and
  `POST /repos/:id/onboarding` (synchronous generation, like intent and conventions). It reads the
  repo-intel facade (ranked files, critical paths, repo map, index state), the local clone (root
  README, `package.json` files, compose file, `.env.example`, excerpts of top-ranked files), the
  accepted conventions of the repo, the `onboarding` feature model from Settings, and the existing
  prompt template `onboarding.system.md`, whose section list changes to the AC-4 sections.
- DB: the pre-declared `onboarding` table (one row per repo) holds the tour plus index SHA, index
  status, file count, model, tokens, cost and sources (AC-7, AC-10, AC-16).
- Contracts: the pre-declared `Onboarding` contract (`sections[]`) is extended with the generation
  metadata, the deterministic reading path, critical-path chains and run commands. SPEC-03 reads it;
  mcp-server is not touched.
- Dependencies down: LLM provider down or slow → AC-8 / AC-9; index missing → AC-12; clone missing →
  `unreadable` sources; DB down → existing 500 handling.

```mermaid
sequenceDiagram
  participant A as API /repos/:id/onboarding
  participant G as onboarding generator
  participant R as repo-intel facade
  participant C as local clone + conventions
  participant L as LLM (onboarding feature model)
  participant D as DB onboarding
  A->>G: POST generate(repo)
  G->>R: ranked files, critical paths, repo map, index state
  alt no ranked files
    G-->>A: 422 index_not_ready (AC-12)
  end
  G->>C: README, manifests, compose, .env.example, excerpts, accepted conventions
  alt still over 16 000 tokens after drops (AC-6)
    G-->>A: 422 input_too_large (AC-17)
  end
  G->>L: ONE logical call (AC-1), input ≤ 16 000 tokens (AC-6)
  alt provider error or invalid output
    G-->>A: 502 / 422, stored tour unchanged (AC-8, AC-9)
  end
  G->>G: drop ungrounded paths, commands, tasks (AC-5, AC-13, AC-14)
  G->>D: upsert tour + metadata (AC-7, AC-10)
  A->>D: GET reads the stored tour
```

## Non-functional
- Cost: 1 logical LLM call per generation (AC-1); model input ≤ 16 000 tokens (AC-6); GET makes no
  model call.
- Security: repo text and model output are untrusted (below); rate limit AC-15.
- Observability: one log line per generation with repo id, model, tokens, cost, the number of
  dropped ungrounded items and the dropped / truncated sources; never repo or model text.

## Inputs (provenance)
- Guided reading path (top-10 files, rank) → [deterministic: repo-intel `file_rank`, PageRank over
  import edges, starter infrastructure]
- Critical paths (import chains) → [deterministic: repo-intel `file_edges` + `file_rank`]
- Index SHA, status, file count → [deterministic: repo-intel index state]
- Repo skeleton (symbol map) → [reused: repo-intel repo map, the same skeleton the review prompt uses]
- Root README, `package.json` files and scripts, compose file, `.env.example`, excerpts of
  top-ranked files → [deterministic: local clone, new reader]
- Accepted conventions → [reused: L02 Conventions]
- Model choice → [reused: Settings → Feature Models `onboarding`]
- Architecture narrative + diagram, one-line file annotations, run-command selection, first tasks →
  [new: 1 LLM call per generation]

## Untrusted inputs
- Repo file content (README, manifests, compose, `.env.example`, source excerpts): any contributor
  can write it. It reaches the model only inside `<untrusted source="<path>">` delimiters behind the
  injection guard; it cannot change the section list, the output schema or the reading path.
- Repo file paths and the repo name: escaped in delimiter labels.
- Accepted conventions: model-derived from repo code (L02); treated like repo text.
- Model output: structured paths grounded (AC-5), commands grounded (AC-13), tasks grounded (AC-14);
  SPEC-03 renders it as markdown without HTML.

## Verified facts
| Fact | Evidence |
|---|---|
| `file_rank` is PageRank over import edges; ranked reads order by rank only, with no tie-break | `server/src/modules/repo-intel/README.md:22`, `server/src/modules/repo-intel/repository.ts:451-461` |
| Ranked-file and critical-path helpers exist with no consumer; critical paths = up to 5 roots, 2 hops; both return `[]` with no index or no edges | `server/src/modules/repo-intel/service.ts:688-750`, `server/src/modules/repo-intel/constants.ts:53`, researchers R1 / R4 |
| Only `.ts .tsx .js .jsx .mjs .cjs` files are indexed | `server/src/vendor/shared/adapters.ts:262` |
| Index state carries status, `filesIndexed`, `lastIndexedSha`, `updatedAt` | `server/src/modules/repo-intel/types.ts:25-50` |
| `onboarding` table (repo_id PK, json, generated_at), `Onboarding` contract (sections only) and the `onboarding` feature model are pre-declared; no route or service exists | `server/src/db/schema/context.ts:125-131`, `server/src/vendor/shared/contracts/knowledge.ts:28-47`, `server/src/vendor/shared/contracts/platform.ts:16,46-52` |
| Provider adapters retry transport errors and re-prompt after invalid JSON by default (up to 2 re-prompts) | `server/src/adapters/llm/anthropic.ts:90-143`, `server/src/platform/resilience.ts` (researcher R2) |

## [NEEDS CLARIFICATION]
| # | Category | Question | Blocks |
|---|---|---|---|
| — | — | none open (drop order and over-budget answer given by the user 2026-12-09, option A) | — |

## Revisions
- rev 1 (2026-12-09): first draft (single spec, 29 ACs); user answers applied the same day: Q1–Q4
  and #5–#16 as recommended; split into SPEC-02 (generator + API) and SPEC-03 (page). AC mapping
  from the single draft: AC-1…AC-13 keep their numbers (texts now settled); the First-tasks part of
  old AC-4 → AC-14; new AC-15 (rate limit, P8), AC-16 (partial index recorded, P4); old AC-14 →
  SPEC-03 AC-3; old AC-15…AC-29 → SPEC-03.
- rev 2 (2026-12-09): open question #1 answered (option A). AC-6 now has the full drop order
  (excerpts → conventions → README tail → truncated repo map; manifests, compose, `.env.example`,
  deterministic lists never dropped). New AC-17: still over 16 000 tokens → 422 `input_too_large`,
  no model call. SPEC-03 AC-10 got the matching failure reason.
