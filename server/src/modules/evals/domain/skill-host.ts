import type { EvalConfigSnapshot } from '@devdigest/shared';

/** An agent that could host a skill's eval run. */
export interface HostCandidate {
  id: string;
  name: string;
  version: number;
  /** The skill is in this agent's effective set: link ticked AND skill enabled (as reviews apply it). */
  hasSkillEffective: boolean;
}

/** The host-agent fields a skill run freezes (structurally an agent row). */
export interface HostConfig {
  systemPrompt: string;
  provider: EvalConfigSnapshot['provider'];
  model: string;
  strategy: EvalConfigSnapshot['strategy'];
  repoIntel: boolean;
}

/** The skill fields a skill run freezes. */
export interface SkillForRun {
  id: string;
  name: string;
  body: string;
}

/** Hosts in selector order: name A→Z (ties by id), disabled agents included (S7/AC-19). */
export function hostOptions(candidates: readonly HostCandidate[]): HostCandidate[] {
  return [...candidates].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** Preselected host: the first with the skill effective, else the first, else none. */
export function defaultHostId(candidates: readonly HostCandidate[]): string | null {
  const ordered = hostOptions(candidates);
  return (ordered.find((h) => h.hasSkillEffective) ?? ordered[0])?.id ?? null;
}

/**
 * What a skill run (or a skill case check) reviews with: the host's prompt, model, provider, strategy
 * and repo-intel, and ONLY this skill — the host's own skills are left out (S7/AC-8). The skill's own
 * `enabled` flag is ignored on purpose: a globally disabled skill can still be evaluated (S7/AC-20).
 */
export function skillRunConfig(host: HostConfig, skill: SkillForRun): EvalConfigSnapshot {
  return {
    system_prompt: host.systemPrompt,
    provider: host.provider,
    model: host.model,
    strategy: host.strategy,
    repo_intel: host.repoIntel,
    skills: [{ id: skill.id, name: skill.name, body: skill.body }],
  };
}
