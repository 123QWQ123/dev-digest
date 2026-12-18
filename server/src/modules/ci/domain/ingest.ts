import { CiResultArtifact, type WorkflowRunMeta } from '@devdigest/shared';

/** Largest value a Postgres `integer` column holds; artifact counts go into such columns. */
const PG_INT_MAX = 2_147_483_647;

/** Artifact counts / duration must fit the 32-bit columns they are stored in (and not be negative). */
function countsInRange(a: CiResultArtifact): boolean {
  const ints = [a.findings_count, a.critical, a.warning, a.suggestion, a.duration_ms];
  return ints.every((n) => n == null || (n >= 0 && n <= PG_INT_MAX));
}

export type IngestDecision = { kind: 'skip' } | { kind: 'store'; artifact: CiResultArtifact | null };

/**
 * Decide whether a finished run is stored. No artifact text → stored with no
 * result. Otherwise the artifact must parse and agree with the installation
 * (repo id, PR number, agent name); head SHA / repo id / PR always come from the
 * run metadata, never from the artifact.
 */
export function validateRun(input: {
  run: Pick<WorkflowRunMeta, 'repositoryId' | 'prNumber'>;
  artifactText: string | null;
  installation: { githubRepoId: number | null };
  agentName: string;
}): IngestDecision {
  const { run, artifactText, installation, agentName } = input;
  if (artifactText === null) return { kind: 'store', artifact: null };
  let raw: unknown;
  try {
    raw = JSON.parse(artifactText);
  } catch {
    return { kind: 'skip' };
  }
  const parsed = CiResultArtifact.safeParse(raw);
  if (!parsed.success) return { kind: 'skip' };
  const artifact = parsed.data;
  if (!countsInRange(artifact)) return { kind: 'skip' };
  if (installation.githubRepoId === null || run.repositoryId !== installation.githubRepoId) {
    return { kind: 'skip' };
  }
  if (artifact.pr_number !== run.prNumber || artifact.agent !== agentName) return { kind: 'skip' };
  return { kind: 'store', artifact };
}

/** The run URL only when it is a github.com link (it is rendered as a link in the UI). */
export function safeJobUrl(url: string): string | null {
  return url.startsWith('https://github.com/') ? url : null;
}

/** What a CI run used (PDF L07 p.24: manifest version, model, dependencies; the commit SHA comes from run metadata). */
export interface RunProvenance {
  model: string;
  manifestSha: string | null;
  runnerVersion: string | null;
  nodeVersion: string | null;
}

/**
 * Provenance of a CI run from its artifact. The model the runner reported wins over `agentModel` (the studio's
 * current config, which may have changed since export); artifacts from older runners carry none of these fields.
 */
export function runProvenance(artifact: CiResultArtifact | null, agentModel: string): RunProvenance {
  return {
    model: artifact?.model ?? agentModel,
    manifestSha: artifact?.manifest_sha ?? null,
    runnerVersion: artifact?.version ?? null,
    nodeVersion: artifact?.node_version ?? null,
  };
}
