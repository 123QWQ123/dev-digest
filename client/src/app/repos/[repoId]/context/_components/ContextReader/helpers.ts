import type { SpecFile } from "@/lib/types";

/** Case-insensitive path-substring filter (SPEC-01); an empty needle keeps everything. */
export function filterDocs(docs: SpecFile[], filter: string): SpecFile[] {
  const needle = filter.trim().toLowerCase();
  return needle ? docs.filter((d) => d.path.toLowerCase().includes(needle)) : docs;
}

export function sumTokens(docs: SpecFile[]): number {
  return docs.reduce((n, d) => n + d.tokens, 0);
}

/** Document currently shown: `?path=` wins, else the first listed one. `null` = nothing to show. */
export function resolveSelection(requested: string | null, docs: SpecFile[]): { path: string | null; found: boolean } {
  if (requested === null) return { path: docs[0]?.path ?? null, found: docs.length > 0 };
  return { path: requested, found: docs.some((d) => d.path === requested) };
}

/** `?path=` URL written by a selection (relative, so the route and other params are kept). */
export function selectionUrl(path: string): string {
  return `?path=${encodeURIComponent(path)}`;
}

/** File name and its folder (with a trailing slash), e.g. "docs/adr/b.md" → { name: "b.md", dir: "docs/adr/" }. */
export function splitDocPath(path: string): { name: string; dir: string } {
  const i = path.lastIndexOf("/");
  return i < 0 ? { name: path, dir: "" } : { name: path.slice(i + 1), dir: path.slice(0, i + 1) };
}
