/**
 * Learn → memory (SPEC-08 AC-35): pure builders for the memory record a finding becomes.
 * No I/O; `findings.ts` reads the finding and persists the record.
 */

/** What a Learn record is (SPEC-08 AC-35): a draft, repo-scoped learning whose origin is a finding. */
export const LEARNED_RECORD = {
  scope: 'repo',
  kind: 'learning',
  status: 'draft',
  origin: 'finding',
} as const;

export interface LearnFinding {
  id: string;
  title: string;
  rationale: string;
  file: string;
  startLine: number;
  endLine: number;
}

/** The memory text: trimmed title, a blank line, trimmed rationale. */
export function learnContent(f: Pick<LearnFinding, 'title' | 'rationale'>): string {
  return `${f.title.trim()}\n\n${f.rationale.trim()}`;
}

export interface LearnSources {
  finding_id: string;
  run_id: string | null;
  agent_id: string | null;
  pr_id: string;
  pr_number: number;
  /** `file:start` or `file:start-end`. */
  location: string;
}

/** Where the record came from, stored in `memory.sources`. */
export function learnSources(
  f: LearnFinding,
  review: { runId: string | null; agentId: string | null },
  pull: { id: string; number: number },
): LearnSources {
  const lines = f.endLine > f.startLine ? `${f.startLine}-${f.endLine}` : `${f.startLine}`;
  return {
    finding_id: f.id,
    run_id: review.runId,
    agent_id: review.agentId,
    pr_id: pull.id,
    pr_number: pull.number,
    location: `${f.file}:${lines}`,
  };
}
