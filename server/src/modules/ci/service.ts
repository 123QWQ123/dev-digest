import type {
  CiInstallInput,
  CiInstallResult,
  CiInstallationRow,
  CiOptions,
  CiPreview,
  CiRefreshResult,
  CiRunRow,
  CiResultArtifact,
  CiZip,
  GitHubClient,
  RepoRef,
  WorkflowRunMeta,
} from '@devdigest/shared';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import { TimeoutError, withTimeout } from '../../platform/resilience.js';
import {
  ARTIFACT_NAME,
  CI_BRANCH,
  COMMIT_MESSAGE,
  INSTALLATION_DEADLINE_MS,
  MAX_ARTIFACT_BYTES,
  PR_TITLE,
  RESULT_FILE,
  RUNNER_PATH,
  RUNS_PER_INSTALLATION,
  WORKFLOW_FILE,
} from './constants.js';
import { buildCiFiles } from './domain/files.js';
import { memoryJsonl } from './domain/memory.js';
import { runProvenance, safeJobUrl, validateRun } from './domain/ingest.js';
import { buildManifest } from './domain/manifest.js';
import { toSlug, uniqueSlugs } from './domain/slug.js';
import { deriveCiVerdict, isIngestableConclusion } from './domain/verdict.js';
import { buildWorkflow } from './domain/workflow.js';
import { buildZip } from './zip.js';
import type { CiAgentsPort, CiLogger, GhaInstallation } from './ports.js';
import type { CiRepository } from './repository.js';

/** Collaborators of the service: no secrets and no LLM (the key stays in GitHub Secrets). */
export interface CiDeps {
  agents: CiAgentsPort;
  github: () => Promise<GitHubClient>;
  /** Contents of the bundled runner, or null when it has not been built. */
  readRunnerBundle: () => Promise<string | null>;
  log: CiLogger;
}

export type CiRepo = Pick<
  CiRepository,
  | 'getRepo'
  | 'memoryForExport'
  | 'upsertInstallation'
  | 'listGhaInstallations'
  | 'knownRunIds'
  | 'findPullId'
  | 'insertCiRun'
  | 'listRuns'
  | 'listInstallations'
>;

const PR_BODY = [
  'Adds the DevDigest review agent as a GitHub Actions workflow.',
  '',
  '- The agent definition lives in `.devdigest/`.',
  '- Add the `OPENROUTER_API_KEY` secret in Settings > Secrets and variables > Actions before merging.',
  '- `GITHUB_TOKEN` is provided by Actions.',
].join('\n');

/** Covers every install step (repo lookup, commit, PR), so it names none of them. */
const INSTALL_FAILED = 'Could not install the CI workflow on GitHub.';

/** A fixed, provider-text-free reason for a failed GitHub call (safe to log). */
function failureReason(err: unknown): string {
  if (err instanceof ConfigError) return 'no_token';
  if (err instanceof TimeoutError) return 'timeout';
  const status = (err as { status?: unknown })?.status;
  if (typeof status === 'number' && Number.isInteger(status)) return `http_${status}`;
  return 'network';
}

export class CiService {
  constructor(
    private deps: CiDeps,
    private repo: CiRepo,
  ) {}

  /** The file set for one agent + options; shared by preview, install and zip. */
  private async buildFiles(workspaceId: string, agentId: string, opts: CiOptions, workflow?: string) {
    const agent = await this.deps.agents.getById(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const repo = await this.repo.getRepo(workspaceId, opts.repo_id);
    if (!repo) throw new NotFoundError('Repository not found');
    const linked = await this.deps.agents.effectiveSkills(agent.id);
    const slugs = uniqueSlugs(
      linked.map((l) => l.skill.name),
      'skill',
    );
    const bundle = await this.deps.readRunnerBundle();
    const files = buildCiFiles({
      manifestText: buildManifest(agent, slugs),
      agentSlug: toSlug(agent.name, 'agent'),
      skills: linked.map((l, i) => ({ slug: slugs[i]!, body: l.skill.body })),
      workflow:
        workflow ?? buildWorkflow({ postAs: opts.post_as, includeReopened: opts.include_reopened }),
      runner: bundle ?? '',
      memory: memoryJsonl(await this.repo.memoryForExport(workspaceId, repo.id)),
    });
    return { agent, repo, files, providerOk: agent.provider === 'openrouter', runnerOk: bundle !== null };
  }

  /** Blockers shared by install and zip. */
  private assertExportable(b: { providerOk: boolean; runnerOk: boolean }): void {
    if (!b.providerOk) {
      throw new AppError(
        'ci_provider_not_openrouter',
        'CI runs only through OpenRouter; switch the agent to an OpenRouter model.',
        400,
      );
    }
    if (!b.runnerOk) {
      throw new AppError('ci_runner_missing', 'The bundled runner is not built on this server.', 400);
    }
  }

  async preview(workspaceId: string, agentId: string, opts: CiOptions): Promise<CiPreview> {
    const built = await this.buildFiles(workspaceId, agentId, opts);
    return {
      // The runner bundle is not shipped to the browser.
      files: built.files.map((f) => (f.path === RUNNER_PATH ? { ...f, contents: '' } : f)),
      provider_ok: built.providerOk,
      runner_ok: built.runnerOk,
    };
  }

  async install(workspaceId: string, agentId: string, input: CiInstallInput): Promise<CiInstallResult> {
    const built = await this.buildFiles(workspaceId, agentId, input, input.workflow);
    this.assertExportable(built);
    const { agent, repo, files } = built;
    // Never write the default branch.
    if (repo.defaultBranch === CI_BRANCH) throw new AppError('ci_install_failed', INSTALL_FAILED, 502);
    const ref: RepoRef = { owner: repo.owner, name: repo.name };
    try {
      const client = await this.deps.github();
      const githubRepoId = await client.getRepositoryId(ref);
      // An open PR keeps its branch (AC-21); otherwise the branch starts again from the default branch.
      const openPr = await client.findOpenPr(ref, CI_BRANCH);
      await client.commitFiles(ref, {
        branch: CI_BRANCH,
        base: repo.defaultBranch,
        stackOnBranch: openPr !== null,
        message: COMMIT_MESSAGE,
        files: files.map((f) => ({ path: f.path, contents: f.contents })),
      });
      const pr =
        openPr ??
        (await client.openPullRequest(ref, {
          title: PR_TITLE,
          head: CI_BRANCH,
          base: repo.defaultBranch,
          body: PR_BODY,
        }));
      // Recorded only after GitHub accepted the commit and the PR exists.
      const installationId = await this.repo.upsertInstallation({
        agentId: agent.id,
        repo: repo.fullName,
        githubRepoId,
        workflowVersion: agent.version,
      });
      return { pr_url: pr.url, installation_id: installationId };
    } catch (err) {
      this.deps.log.warn({ agentId, reason: failureReason(err) }, 'ci install failed');
      throw new AppError('ci_install_failed', INSTALL_FAILED, 502);
    }
  }

  async zip(workspaceId: string, agentId: string, input: CiInstallInput): Promise<CiZip> {
    const built = await this.buildFiles(workspaceId, agentId, input, input.workflow);
    this.assertExportable(built);
    return {
      filename: 'devdigest-ci.zip',
      base64: Buffer.from(buildZip(built.files)).toString('base64'),
    };
  }

  async listRuns(workspaceId: string, opts: { agentId?: string; limit: number }): Promise<CiRunRow[]> {
    return this.repo.listRuns(workspaceId, opts);
  }

  async listInstallations(workspaceId: string, agentId: string): Promise<CiInstallationRow[]> {
    const agent = await this.deps.agents.getById(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    return this.repo.listInstallations(workspaceId, agentId);
  }

  /** Pull ingest: finished runs of every `gha` installation; one failing installation never stops the rest. */
  async refresh(workspaceId: string): Promise<CiRefreshResult> {
    const installations = await this.repo.listGhaInstallations(workspaceId);
    const result: CiRefreshResult = { ingested: 0, skipped: 0, unreachable: [] };
    if (installations.length === 0) return result;
    let client: GitHubClient;
    try {
      client = await this.deps.github();
    } catch (err) {
      this.deps.log.warn({ reason: failureReason(err) }, 'ci refresh failed');
      result.unreachable = installations.map((i) => i.repo);
      return result;
    }
    for (const inst of installations) {
      try {
        const r = await withTimeout(this.ingestOne(client, workspaceId, inst), INSTALLATION_DEADLINE_MS);
        result.ingested += r.ingested;
        result.skipped += r.skipped;
      } catch (err) {
        this.deps.log.warn({ installationId: inst.id, reason: failureReason(err) }, 'ci refresh failed');
        result.unreachable.push(inst.repo);
      }
    }
    return result;
  }

  private async ingestOne(
    client: GitHubClient,
    workspaceId: string,
    inst: GhaInstallation,
  ): Promise<{ ingested: number; skipped: number }> {
    const [owner, name] = inst.repo.split('/');
    if (!owner || !name) return { ingested: 0, skipped: 0 };
    const ref: RepoRef = { owner, name };
    const runs = await client.listCompletedWorkflowRuns(ref, WORKFLOW_FILE, RUNS_PER_INSTALLATION);
    const known = await this.repo.knownRunIds(inst.id);
    let ingested = 0;
    let skipped = 0;
    for (const run of runs) {
      if (!isIngestableConclusion(run.conclusion) || known.has(run.id)) continue;
      const artifactText = await client.readRunArtifactFile(
        ref,
        run.id,
        ARTIFACT_NAME,
        RESULT_FILE,
        MAX_ARTIFACT_BYTES,
      );
      const decision = validateRun({ run, artifactText, installation: inst, agentName: inst.agentName });
      if (decision.kind === 'skip') {
        skipped += 1;
        continue;
      }
      const { artifact } = decision;
      // One run that fails to store is skipped (and retried on the next refresh, as it
      // is not recorded) instead of blocking every older run of this installation.
      let stored: boolean;
      try {
        stored = await this.storeRun(workspaceId, inst, run, artifact);
      } catch (err) {
        this.deps.log.warn({ installationId: inst.id, reason: failureReason(err) }, 'ci run not stored');
        skipped += 1;
        continue;
      }
      if (stored) ingested += 1;
    }
    return { ingested, skipped };
  }

  private async storeRun(
    workspaceId: string,
    inst: GhaInstallation,
    run: WorkflowRunMeta,
    artifact: CiResultArtifact | null,
  ): Promise<boolean> {
    const prId =
      run.prNumber === null ? null : await this.repo.findPullId(workspaceId, inst.repo, run.prNumber);
    return this.repo.insertCiRun({
      installationId: inst.id,
      workspaceId,
      agentId: inst.agentId,
      ...runProvenance(artifact, inst.agentModel),
      githubRunId: run.id,
      prNumber: run.prNumber,
      prId,
      headSha: run.headSha,
      githubUrl: safeJobUrl(run.htmlUrl),
      verdict: deriveCiVerdict(run.conclusion, artifact),
      critical: artifact?.critical ?? null,
      warning: artifact?.warning ?? null,
      suggestion: artifact?.suggestion ?? null,
      findingsCount: artifact?.findings_count ?? null,
      costUsd: artifact?.cost_usd ?? null,
      durationMs: artifact?.duration_ms ?? null,
      ranAt: new Date(run.createdAt),
    });
  }
}
