import type { CiFile } from '@devdigest/shared';
import { AGENTS_DIR, MEMORY_PATH, RUNNER_PATH, SKILLS_DIR, WORKFLOW_PATH } from '../constants.js';

export interface CiFileInput {
  manifestText: string;
  agentSlug: string;
  skills: { slug: string; body: string }[];
  workflow: string;
  runner: string;
  /** `memory.jsonl` text (see `memoryJsonl`); empty when the repo has no records. */
  memory: string;
}

/** The bundle in a fixed order: manifest, one file per effective skill, memory, runner, workflow. */
export function buildCiFiles(input: CiFileInput): CiFile[] {
  return [
    { path: `${AGENTS_DIR}${input.agentSlug}.yaml`, contents: input.manifestText, editable: false },
    ...input.skills.map((s) => ({
      path: `${SKILLS_DIR}${s.slug}.md`,
      contents: s.body,
      editable: false,
    })),
    { path: MEMORY_PATH, contents: input.memory, editable: false },
    { path: RUNNER_PATH, contents: input.runner, editable: false },
    { path: WORKFLOW_PATH, contents: input.workflow, editable: true },
  ];
}
