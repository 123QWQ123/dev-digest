import type { CiFailOn, Provider, ReviewStrategy } from '@devdigest/shared';

/** The agent fields the export reads. */
export interface CiAgent {
  id: string;
  name: string;
  provider: Provider;
  model: string;
  systemPrompt: string;
  strategy: ReviewStrategy;
  ciFailOn: CiFailOn;
  version: number;
}

/** The slice of the agents module the ci service needs (handed in by compose.ts). */
export interface CiAgentsPort {
  getById(workspaceId: string, id: string): Promise<CiAgent | undefined>;
  effectiveSkills(agentId: string): Promise<{ skill: { name: string; body: string } }[]>;
}

export interface CiLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

/** An imported repo as the export needs it. */
export interface CiRepoInfo {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
}

/** A `gha` installation selected for pull ingest. */
export interface GhaInstallation {
  id: string;
  repo: string;
  githubRepoId: number | null;
  agentId: string;
  agentName: string;
  agentModel: string;
}
