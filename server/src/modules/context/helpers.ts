import type { ContextDocType, ContextOwnerRef, ContextAttachment, ProjectContextEntry } from '@devdigest/shared';
import type { AttachedToRow, AttachmentRow } from './repository.js';
import type { OwnerDocs } from './domain.js';

/** Group the "attached to" rows by document path into owner refs. */
export function groupAttachedTo(rows: readonly AttachedToRow[]): Map<string, ContextOwnerRef[]> {
  const out = new Map<string, ContextOwnerRef[]>();
  for (const r of rows) {
    const list = out.get(r.path) ?? [];
    list.push({ kind: r.kind, id: r.id, name: r.name });
    out.set(r.path, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/** Paths of one skill (or the agent when `skillId` is null), in saved order. */
export function pathsOf(rows: readonly AttachmentRow[], owner: { agentId: string } | { skillId: string }): string[] {
  return rows
    .filter((r) => ('agentId' in owner ? r.agentId === owner.agentId : r.skillId === owner.skillId))
    .sort((a, b) => a.position - b.position)
    .map((r) => r.path);
}

/** Skills in effective order, each with its attached paths (skills without attachments are dropped). */
export function skillsWithPaths(
  skills: readonly { id: string; name: string }[],
  rows: readonly AttachmentRow[],
): OwnerDocs[] {
  return skills
    .map((s) => ({ name: s.name, paths: pathsOf(rows, { skillId: s.id }) }))
    .filter((s) => s.paths.length > 0);
}

export interface RunContextResult {
  included: { path: string; content: string; type: ContextDocType }[];
  entries: ProjectContextEntry[];
  totalTokens: number;
  /** Set when resolution failed and the run continues without context (logged by the caller). */
  error?: string;
}

export const EMPTY_RUN_CONTEXT: RunContextResult = { included: [], entries: [], totalTokens: 0 };

export type { ContextAttachment };
