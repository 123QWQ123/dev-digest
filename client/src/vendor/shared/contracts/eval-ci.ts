import { z } from 'zod';
import { Verdict, Finding, Severity, FindingCategory } from './findings.js';
import { EvalOwnerKind, Conformance, Provider, CiFailOn, ReviewStrategy } from './knowledge.js';

/**
 * A4 — Eval / CI / Compose / Conformance API contracts (L06).
 *
 * These EXTEND the barrel; they do not modify existing contract files. The base
 * `EvalRun`, `EvalCase`, `EvalOwnerKind`, `Conformance` live in `knowledge.ts`;
 * here we add the *API-facing* request/response shapes (records persisted in
 * `eval_runs`, `composed_reviews`, `ci_installations`, `ci_runs`,
 * `conformance_checks`) plus the eval-dashboard aggregate.
 */

// ===========================================================================
// Eval (L06) — regression set per agent, runs, metrics, dashboards
// ===========================================================================

export const EvalCaseKind = z.enum(['must_find', 'must_not_flag']);
export type EvalCaseKind = z.infer<typeof EvalCaseKind>;

export const EvalCaseStatus = z.enum(['draft', 'confirmed']);
export type EvalCaseStatus = z.infer<typeof EvalCaseStatus>;

export const EvalRunStatus = z.enum(['running', 'done', 'failed']);
export type EvalRunStatus = z.infer<typeof EvalRunStatus>;

/** Hard limits for pasted input (Case Editor). */
export const EVAL_DIFF_MAX_CHARS = 500_000;
export const EVAL_NAME_MAX_CHARS = 200;
export const EVAL_TRIALS_MAX = 5;

/** Metric value where `null` means "n/a" (undefined denominator), never 0. */
const Ratio = z.number().min(0).max(1).nullable();

/** How a case did in the latest done run (shown in the case list). */
export const EvalCaseLastResult = z.object({
  /** `run`: rolled up from the latest done eval run; `check`: a single-case run (S6 section G). */
  source: z.enum(['run', 'check']),
  /** The eval run the result comes from; null for a single-case check (it is not a run, D9). */
  run_id: z.string().nullable(),
  pass: z.boolean(),
  /** must_find: a grounded finding overlapped the expected range. */
  found: z.boolean().nullable(),
  /** must_not_flag: a grounded finding overlapped the forbidden range. */
  violated: z.boolean().nullable(),
  /** Grounded findings returned for this case (last trial). */
  got_findings: z.number().int(),
  /** AC-14: the case had no repo, so it was reviewed with prompt + skills + diff only. */
  no_repo_context: z.boolean(),
  error: z.string().nullable(),
  /** Single-case checks only; null for a result rolled up from a run. */
  duration_ms: z.number().int().nullable(),
  /** Single-case checks only; null = the provider reported no cost (or a run result). */
  cost_usd: z.number().nullable(),
  /** When the run / check started — the "newer wins" and "edited after" rules compare it. */
  started_at: z.string(),
});
export type EvalCaseLastResult = z.infer<typeof EvalCaseLastResult>;

/** A persisted eval case (regression-set member). */
export const EvalCaseRecord = z.object({
  id: z.string(),
  owner_kind: EvalOwnerKind,
  owner_id: z.string(),
  name: z.string(),
  kind: EvalCaseKind,
  status: EvalCaseStatus,
  source_finding_id: z.string().nullable(),
  pr_id: z.string().nullable(),
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  severity: Severity.nullable(),
  category: FindingCategory.nullable(),
  title: z.string().nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  last_result: EvalCaseLastResult.nullable(),
  /** A single-case run of this case is in progress (survives a page reload). */
  check_running: z.boolean(),
});
export type EvalCaseRecord = z.infer<typeof EvalCaseRecord>;

/** `POST /eval-cases/:id/check` — `host_agent_id` is only read for skill cases. */
export const EvalCaseCheckStart = z.object({ host_agent_id: z.string().uuid().optional() });
export type EvalCaseCheckStart = z.infer<typeof EvalCaseCheckStart>;

/** Who can own a case made from a finding: the agent that produced it, or a skill of that review. */
export const EvalOwnerOption = z.object({ kind: EvalOwnerKind, id: z.string(), name: z.string() });
export type EvalOwnerOption = z.infer<typeof EvalOwnerOption>;

/** Optional body of `POST /findings/:id/eval-case` — the owner choice (S7/AC-6); default = the agent. */
export const EvalCaseFromFinding = z.object({
  owner_kind: EvalOwnerKind.default('agent'),
  owner_id: z.string().uuid().optional(),
});
export type EvalCaseFromFinding = z.infer<typeof EvalCaseFromFinding>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type EvalCaseFromFindingBody = z.input<typeof EvalCaseFromFinding>;

/** The case-to-be shown before "Save case" (nothing is persisted). */
export const EvalCasePreview = z.object({
  name: z.string(),
  kind: EvalCaseKind,
  status: EvalCaseStatus,
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  severity: Severity.nullable(),
  category: FindingCategory.nullable(),
  diff_excerpt: z.string(),
  /** The agent first, then the skills that were in the review's prompt (name order). */
  owner_options: z.array(EvalOwnerOption),
});
export type EvalCasePreview = z.infer<typeof EvalCasePreview>;

/** Case Editor payload (`POST /agents/:id/eval-cases`) — saved as confirmed. */
export const EvalCaseCreate = z.object({
  name: z.string().trim().min(1).max(EVAL_NAME_MAX_CHARS),
  diff: z.string().min(1).max(EVAL_DIFF_MAX_CHARS),
  kind: EvalCaseKind,
  file: z.string().trim().min(1).max(1000),
  start_line: z.number().int().min(1),
  end_line: z.number().int().min(1),
  notes: z.string().max(2000).nullish(),
});
export type EvalCaseCreate = z.infer<typeof EvalCaseCreate>;

/** Field errors of a rejected Case Editor payload (400 body `fields`). */
export const EvalCaseFieldErrors = z.object({
  name: z.string().optional(),
  diff: z.string().optional(),
  file: z.string().optional(),
  lines: z.string().optional(),
});
export type EvalCaseFieldErrors = z.infer<typeof EvalCaseFieldErrors>;

/** `PATCH /eval-cases/:id` — edit fields and/or confirm a draft. */
export const EvalCasePatch = z
  .object({
    name: z.string().trim().min(1).max(EVAL_NAME_MAX_CHARS),
    kind: EvalCaseKind,
    status: z.literal('confirmed'),
    file: z.string().trim().min(1).max(1000),
    start_line: z.number().int().min(1),
    end_line: z.number().int().min(1),
    notes: z.string().max(2000).nullable(),
  })
  .partial();
export type EvalCasePatch = z.infer<typeof EvalCasePatch>;

/** `POST /agents/:id/eval-runs` */
export const EvalRunStart = z.object({
  trials: z.number().int().min(1).max(EVAL_TRIALS_MAX).default(1),
});
export type EvalRunStart = z.infer<typeof EvalRunStart>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type EvalRunStartBody = z.input<typeof EvalRunStart>;

/** `POST /skills/:id/eval-runs` — the skill runs inside this host agent (S7/AC-7). */
export const EvalSkillRunStart = EvalRunStart.extend({ host_agent_id: z.string().uuid() });
export type EvalSkillRunStart = z.infer<typeof EvalSkillRunStart>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type EvalSkillRunStartBody = z.input<typeof EvalSkillRunStart>;

/** Aggregate metrics of one run (mean over trials; counters averaged). */
export const EvalMetrics = z.object({
  recall: Ratio,
  precision: Ratio,
  grounding_pass_rate: Ratio,
  traces_passed: z.number().min(0),
  traces_total: z.number().int().min(0),
  unlabeled: z.number().min(0),
  invalid_citations: z.number().min(0),
});
export type EvalMetrics = z.infer<typeof EvalMetrics>;

/** Agent config frozen at run start (what the run actually used). */
export const EvalConfigSnapshot = z.object({
  system_prompt: z.string(),
  provider: Provider,
  model: z.string(),
  strategy: ReviewStrategy,
  repo_intel: z.boolean(),
  skills: z.array(z.object({ id: z.string(), name: z.string(), body: z.string() })),
});
export type EvalConfigSnapshot = z.infer<typeof EvalConfigSnapshot>;

/** One row of run history. Metrics are null while running / failed. */
export const EvalRunSummary = z.object({
  id: z.string(),
  /** `agent`: an agent's run; `skill`: a skill run inside a host agent (then `agent_id` is null). */
  owner_kind: EvalOwnerKind,
  agent_id: z.string().nullable(),
  agent_name: z.string().nullable(),
  /** Skill runs only (null for agent runs, or once the skill was deleted). */
  skill_id: z.string().nullable(),
  skill_name: z.string().nullable(),
  skill_version: z.number().int().nullable(),
  /** Skill runs only: the host agent as frozen at run start (name / version stay after deleting it). */
  host_agent_id: z.string().nullable(),
  host_agent_name: z.string().nullable(),
  host_agent_version: z.number().int().nullable(),
  status: EvalRunStatus,
  error: z.string().nullable(),
  trials: z.number().int(),
  agent_version: z.number().int().nullable(),
  model: z.string().nullable(),
  provider: Provider.nullable(),
  dataset_version: z.number().int(),
  dataset_hash: z.string().nullable(),
  metrics: EvalMetrics.nullable(),
  cost_usd: z.number().nullable(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
});
export type EvalRunSummary = z.infer<typeof EvalRunSummary>;

/** Per case (and trial) result of a run. */
export const EvalCaseResult = z.object({
  case_id: z.string(),
  case_name: z.string(),
  kind: EvalCaseKind,
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  trial: z.number().int(),
  pass: z.boolean(),
  found: z.boolean().nullable(),
  violated: z.boolean().nullable(),
  actual_findings: z.array(Finding),
  no_repo_context: z.boolean(),
  error: z.string().nullable(),
});
export type EvalCaseResult = z.infer<typeof EvalCaseResult>;

export const EvalRunDetail = EvalRunSummary.extend({
  config: EvalConfigSnapshot.nullable(),
  results: z.array(EvalCaseResult),
});
export type EvalRunDetail = z.infer<typeof EvalRunDetail>;

/** Change of one metric vs the previous done run (null = not comparable). */
export const EvalMetricDeltas = z.object({
  recall: z.number().nullable(),
  precision: z.number().nullable(),
  grounding_pass_rate: z.number().nullable(),
});
export type EvalMetricDeltas = z.infer<typeof EvalMetricDeltas>;

/** A metric that dropped vs the previous done run (AC-36). */
export const EvalMetricDrop = z.object({
  metric: z.enum(['recall', 'precision', 'grounding_pass_rate']),
  /** Drop size in percentage points (positive number). */
  points: z.number(),
});
export type EvalMetricDrop = z.infer<typeof EvalMetricDrop>;

/** Point of the trend chart (one done run). */
export const EvalTrendPoint = z.object({
  run_id: z.string(),
  started_at: z.string(),
  recall: Ratio,
  precision: Ratio,
  grounding_pass_rate: Ratio,
  model: z.string().nullable(),
  agent_version: z.number().int().nullable(),
  dataset_version: z.number().int(),
  cost_usd: z.number().nullable(),
  trials: z.number().int(),
});
export type EvalTrendPoint = z.infer<typeof EvalTrendPoint>;

/** Two dataset versions present in one trend (AC-35). */
export const EvalDatasetWarning = z.object({ a: z.number().int(), b: z.number().int() });
export type EvalDatasetWarning = z.infer<typeof EvalDatasetWarning>;

/** `GET /agents/:id/eval-dashboard` */
export const EvalAgentDashboard = z.object({
  agent_id: z.string(),
  agent_name: z.string(),
  cases_total: z.number().int(),
  cases_confirmed: z.number().int(),
  latest: EvalRunSummary.nullable(),
  deltas: EvalMetricDeltas.nullable(),
  drops: z.array(EvalMetricDrop),
  trend: z.array(EvalTrendPoint),
  runs: z.array(EvalRunSummary),
  dataset_warning: EvalDatasetWarning.nullable(),
});
export type EvalAgentDashboard = z.infer<typeof EvalAgentDashboard>;

/** An agent that can host a skill's eval run (name A→Z). */
export const EvalHostOption = z.object({ id: z.string(), name: z.string() });
export type EvalHostOption = z.infer<typeof EvalHostOption>;

/** `GET /skills/:id/eval-dashboard` */
export const EvalSkillDashboard = z.object({
  skill_id: z.string(),
  skill_name: z.string(),
  cases_total: z.number().int(),
  cases_confirmed: z.number().int(),
  latest: EvalRunSummary.nullable(),
  deltas: EvalMetricDeltas.nullable(),
  runs: z.array(EvalRunSummary),
  dataset_warning: EvalDatasetWarning.nullable(),
  hosts: z.array(EvalHostOption),
  /** First agent with this skill ticked and enabled, else the first host (S7/AC-19). */
  default_host_agent_id: z.string().nullable(),
});
export type EvalSkillDashboard = z.infer<typeof EvalSkillDashboard>;

/** One agent row of the Eval Dashboard overview. */
export const EvalOverviewAgent = z.object({
  agent_id: z.string(),
  agent_name: z.string(),
  model: z.string(),
  cases_confirmed: z.number().int(),
  latest: EvalRunSummary.nullable(),
});
export type EvalOverviewAgent = z.infer<typeof EvalOverviewAgent>;

/** One skill row of the Eval Dashboard overview (skills with at least one case). */
export const EvalOverviewSkill = z.object({
  skill_id: z.string(),
  skill_name: z.string(),
  cases_total: z.number().int(),
  cases_confirmed: z.number().int(),
  latest: EvalRunSummary.nullable(),
});
export type EvalOverviewSkill = z.infer<typeof EvalOverviewSkill>;

/** `GET /evals/overview` */
export const EvalOverview = z.object({
  agents: z.array(EvalOverviewAgent),
  skills: z.array(EvalOverviewSkill),
  recent_runs: z.array(EvalRunSummary),
});
export type EvalOverview = z.infer<typeof EvalOverview>;

/** `POST /evals/run-all` */
export const EvalRunAllResponse = z.object({
  started: z.array(z.object({ agent_id: z.string(), agent_name: z.string(), run_id: z.string() })),
  skipped: z.array(z.object({ agent_id: z.string(), agent_name: z.string(), reason: z.string() })),
});
export type EvalRunAllResponse = z.infer<typeof EvalRunAllResponse>;

/** `GET /eval-runs/compare?a=&b=` */
export const EvalCompare = z.object({
  a: EvalRunDetail,
  b: EvalRunDetail,
  deltas: EvalMetricDeltas,
  prompt_a: z.string(),
  prompt_b: z.string(),
  dataset_warning: EvalDatasetWarning.nullable(),
  /** Run `b` config differs from the agent's current config. */
  promotable: z.boolean(),
  promote_hint: z.string().nullable(),
});
export type EvalCompare = z.infer<typeof EvalCompare>;

/** `POST /eval-runs/:id/promote` */
export const EvalPromoteResponse = z.object({ version: z.number().int() });
export type EvalPromoteResponse = z.infer<typeof EvalPromoteResponse>;

// ===========================================================================
// Compose Review
// ===========================================================================

export const ComposeReviewInput = z.object({
  /** Finding ids to fold into the draft (optional — body may be hand-written). */
  finding_ids: z.array(z.string()).default([]),
  /** Editable markdown body. If omitted, the server composes one from findings. */
  body: z.string().nullish(),
  verdict: Verdict.default('comment'),
  /** When true, attach selected findings as inline comments (path+line+body). */
  inline_comments: z.boolean().default(false),
});
export type ComposeReviewInput = z.infer<typeof ComposeReviewInput>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type ComposeReviewInputBody = z.input<typeof ComposeReviewInput>;

/** A persisted composed review (mirrors the `composed_reviews` row). */
export const ComposedReview = z.object({
  id: z.string(),
  pr_id: z.string(),
  body: z.string(),
  verdict: Verdict.nullable(),
  posted_at: z.string().nullable(),
  github_review_id: z.string().nullable(),
});
export type ComposedReview = z.infer<typeof ComposedReview>;

/** A preview (no GitHub side-effect) of what would be posted. */
export const ComposeReviewPreview = z.object({
  body: z.string(),
  verdict: Verdict,
  inline_comments: z.array(
    z.object({ path: z.string(), line: z.number().int(), body: z.string() }),
  ),
});
export type ComposeReviewPreview = z.infer<typeof ComposeReviewPreview>;

// ===========================================================================
// Export-to-CI + CI Runs
// ===========================================================================

export const CiTarget = z.enum(['gha', 'circle', 'jenkins', 'cli']);
export type CiTarget = z.infer<typeof CiTarget>;

/** One generated file in the CI bundle (path + editable contents). */
export const CiFile = z.object({
  path: z.string(),
  contents: z.string(),
  editable: z.boolean().default(true),
});
export type CiFile = z.infer<typeof CiFile>;

/**
 * AgentManifest — the agent contract shared by the studio and the CI runner.
 *
 * The studio (`CiService.agentYaml`) WRITES this shape to
 * `.devdigest/agents/<slug>.yaml`; the agent-runner READS it. Keeping one Zod
 * schema for both ends guarantees the formats never drift. `skills` are slugs
 * resolved to `.devdigest/skills/<slug>.md`.
 */
export const AgentManifest = z.object({
  name: z.string().min(1),
  provider: Provider.default('openrouter'),
  model: z.string().min(1),
  system_prompt: z.string(),
  // Tolerate both a missing key and an explicit `null` (YAML `skills:` with no
  // value parses to null, which `.default([])` does NOT catch) — normalize both
  // to an empty array so manifests without skills validate cleanly.
  skills: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
  strategy: ReviewStrategy.default('auto'),
  // CI gate policy (see CiFailOn) — when the posted review should BLOCK
  // (REQUEST_CHANGES + fail the check) vs just comment. Default: block on critical.
  ci_fail_on: CiFailOn.default('critical'),
});
export type AgentManifest = z.infer<typeof AgentManifest>;
/** Caller-facing input type — `.default()` fields stay optional. */
export type AgentManifestInput = z.input<typeof AgentManifest>;

/** Request body for `POST /agents/:id/export-ci`. */
export const CiExportInput = z.object({
  repo: z.string().min(1), // "owner/name"
  target: CiTarget.default('gha'),
  /** "open_pr" opens a PR with the files; "files" just returns/persists them. */
  action: z.enum(['open_pr', 'files']).default('open_pr'),
  post_as: z.enum(['github_review', 'pr_comment', 'none']).default('github_review'),
  triggers: z.array(z.string()).default(['opened', 'synchronize', 'reopened']),
  base: z.string().default('main'),
});
export type CiExportInput = z.infer<typeof CiExportInput>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type CiExportInputBody = z.input<typeof CiExportInput>;

/** A persisted CI installation (mirrors `ci_installations`). */
export const CiInstallation = z.object({
  id: z.string(),
  agent_id: z.string(),
  repo: z.string(),
  target_type: CiTarget,
  installed_at: z.string(),
});
export type CiInstallation = z.infer<typeof CiInstallation>;

/** Response of `POST /agents/:id/export-ci`. */
export const CiExport = z.object({
  installation: CiInstallation,
  files: z.array(CiFile),
  pr_url: z.string().nullable(),
});
export type CiExport = z.infer<typeof CiExport>;

export const CiRunStatus = z.enum(['succeeded', 'failed', 'no_findings', 'running']);
export type CiRunStatus = z.infer<typeof CiRunStatus>;

/** A CI run row (mirrors `ci_runs`) — ingested from GitHub Actions artifacts. */
export const CiRun = z.object({
  id: z.string(),
  ci_installation_id: z.string().nullable(),
  pr_number: z.number().int().nullable(),
  ran_at: z.string().nullable(),
  status: z.string().nullable(),
  findings_count: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  github_url: z.string().nullable(),
  source: z.string().nullable(),
  agent: z.string().nullish(),
  duration_s: z.number().nullish(),
});
export type CiRun = z.infer<typeof CiRun>;

/**
 * The artifact shape uploaded by the CI action (`devdigest-result.json`).
 * Ingested back on refresh to populate `ci_runs` (L06).
 */
export const CiResultArtifact = z.object({
  findings_count: z.number().int(),
  critical: z.number().int().nullish(),
  warning: z.number().int().nullish(),
  suggestion: z.number().int().nullish(),
  cost_usd: z.number().nullable(),
  duration_ms: z.number().int().nullish(),
  agent: z.string(),
  /** Runner version. */
  version: z.string().nullish(),
  pr_number: z.number().int().nullish(),
  // Run provenance (PDF L07 p.24: manifest version, model, dependencies). Optional, so artifacts from runners
  // exported before these fields existed still validate.
  /** Model the runner actually called (from the manifest). */
  model: z.string().max(200).nullish(),
  /** sha256 (hex) of the manifest file the run used — identifies the manifest version. */
  manifest_sha: z.string().regex(/^[0-9a-f]{64}$/).nullish(),
  /** Node.js version of the CI job (`process.version`). */
  node_version: z.string().max(40).nullish(),
});
export type CiResultArtifact = z.infer<typeof CiResultArtifact>;

// --- Export to CI (SPEC-09): wizard / install / pull-ingest contracts -------

export const CiPostAs = z.enum(['github_review', 'pr_comment', 'none']);
export type CiPostAs = z.infer<typeof CiPostAs>;

export const CiOptions = z.object({
  repo_id: z.string().uuid(),
  post_as: CiPostAs.default('github_review'),
  include_reopened: z.boolean().default(false),
});
export type CiOptions = z.infer<typeof CiOptions>;
export type CiOptionsBody = z.input<typeof CiOptions>;

export const CiInstallInput = CiOptions.extend({ workflow: z.string().min(1).max(65_536) });
export type CiInstallInput = z.infer<typeof CiInstallInput>;
export type CiInstallInputBody = z.input<typeof CiInstallInput>;

export const CiPreview = z.object({
  /** Runner file: contents '' and editable false (not shipped to the browser). */
  files: z.array(CiFile),
  provider_ok: z.boolean(),
  runner_ok: z.boolean(),
});
export type CiPreview = z.infer<typeof CiPreview>;

export const CiInstallResult = z.object({ pr_url: z.string(), installation_id: z.string() });
export type CiInstallResult = z.infer<typeof CiInstallResult>;

export const CiZip = z.object({ filename: z.literal('devdigest-ci.zip'), base64: z.string() });
export type CiZip = z.infer<typeof CiZip>;

export const CiVerdict = z.enum(['no_findings', 'passed', 'blocked', 'no_result']);
export type CiVerdict = z.infer<typeof CiVerdict>;

export const CiInstallationRow = z.object({
  id: z.string(),
  repo: z.string(),
  repo_id: z.string().nullable(),
  target_type: CiTarget,
  workflow_version: z.number().int().nullable(),
  installed_at: z.string(),
  latest_verdict: CiVerdict.nullable(),
});
export type CiInstallationRow = z.infer<typeof CiInstallationRow>;

export const CiRunRow = z.object({
  id: z.string(),
  ran_at: z.string().nullable(),
  repo: z.string().nullable(),
  pr_number: z.number().int().nullable(),
  pr_title: z.string().nullable(),
  agent_id: z.string().nullable(),
  agent_name: z.string().nullable(),
  verdict: CiVerdict,
  critical: z.number().int().nullable(),
  warning: z.number().int().nullable(),
  suggestion: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  duration_ms: z.number().int().nullable(),
  job_url: z.string().nullable(),
  head_sha: z.string().nullable(),
  /** Run provenance from the artifact (PDF L07 p.24); null for runs stored before it or without a result. */
  model: z.string().nullable(),
  runner_version: z.string().nullable(),
  node_version: z.string().nullable(),
  manifest_sha: z.string().nullable(),
});
export type CiRunRow = z.infer<typeof CiRunRow>;

export const CiRunsQuery = z.object({
  agent_id: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
});
export type CiRunsQuery = z.infer<typeof CiRunsQuery>;

export const CiRefreshResult = z.object({
  ingested: z.number().int(),
  skipped: z.number().int(),
  /** "owner/name" per failed installation. */
  unreachable: z.array(z.string()),
});
export type CiRefreshResult = z.infer<typeof CiRefreshResult>;

// ===========================================================================
// Conformance (PRD ↔ PR) — API record (the analysis shape is `Conformance`)
// ===========================================================================

/** Request body for `POST /pulls/:id/conformance`. */
export const ConformanceInput = z.object({
  /** Spec path/id to compare against; if omitted, the first available spec. */
  spec: z.string().nullish(),
  provider: Provider.nullish(),
  model: z.string().nullish(),
});
export type ConformanceInput = z.infer<typeof ConformanceInput>;

/** A persisted conformance check (mirrors `conformance_checks` + the report). */
export const ConformanceReport = z.object({
  id: z.string(),
  pr_id: z.string(),
  report: Conformance,
});
export type ConformanceReport = z.infer<typeof ConformanceReport>;

// ===========================================================================
// Hooks (Secret-Leak + Phantom-API detectors) — emit grounding-exempt findings
// ===========================================================================

export const HookKind = z.enum(['secret_leak', 'phantom']);
export type HookKind = z.infer<typeof HookKind>;

/** Result of running the built-in detectors over a PR. */
export const HookScanResult = z.object({
  pr_id: z.string(),
  review_id: z.string().nullable(),
  findings: z.array(Finding),
});
export type HookScanResult = z.infer<typeof HookScanResult>;
