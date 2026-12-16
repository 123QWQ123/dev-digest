import { zipSync, strToU8 } from 'fflate';
import type { CiFile } from '@devdigest/shared';
import { AGENTS_DIR, MEMORY_PATH, RUNNER_PATH, SKILLS_DIR, WORKFLOW_PATH } from '../constants.js';

export interface CiFileInput {
  manifestText: string;
  agentSlug: string;
  skills: { slug: string; body: string }[];
  workflow: string;
  runner: string;
}

/** The bundle in a fixed order: manifest, one file per effective skill, empty memory, runner, workflow. */
export function buildCiFiles(input: CiFileInput): CiFile[] {
  return [
    { path: `${AGENTS_DIR}${input.agentSlug}.yaml`, contents: input.manifestText, editable: false },
    ...input.skills.map((s) => ({
      path: `${SKILLS_DIR}${s.slug}.md`,
      contents: s.body,
      editable: false,
    })),
    { path: MEMORY_PATH, contents: '', editable: false },
    { path: RUNNER_PATH, contents: input.runner, editable: false },
    { path: WORKFLOW_PATH, contents: input.workflow, editable: true },
  ];
}

/** Zip of the files (pure). */
export function buildZip(files: CiFile[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.path] = strToU8(f.contents);
  return zipSync(entries);
}
