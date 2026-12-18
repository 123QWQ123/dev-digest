import type { MemoryKind, MemoryOrigin, MemoryScope, MemoryStatus } from '@devdigest/shared';

/** A memory record as the CI export reads it. */
export interface CiMemoryRecord {
  id: string;
  content: string;
  scope: MemoryScope;
  kind: MemoryKind;
  status: MemoryStatus;
  origin: MemoryOrigin | null;
  originRef: string | null;
  author: string | null;
  createdAt: Date;
}

/** `.devdigest/memory.jsonl` (SPEC-09 AC-8): one JSON object per line; no records → empty file. */
export function memoryJsonl(records: CiMemoryRecord[]): string {
  return records
    .map(
      (r) =>
        JSON.stringify({
          id: r.id,
          content: r.content,
          scope: r.scope,
          kind: r.kind,
          status: r.status,
          origin: r.origin,
          origin_ref: r.originRef,
          author: r.author,
          created_at: r.createdAt.toISOString(),
        }) + '\n',
    )
    .join('');
}
