/* Pure helpers of the PR detail route (search-param state). */
import type { PrFile } from "@devdigest/shared";
import type { DiffTarget } from "@/components/diff-viewer";

/** `?line=` → a positive integer, anything else → null. */
export function parseLineParam(raw: string | null): number | null {
  if (raw == null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** The Files changed target from `?file=&line=`; only a file of this PR's own diff counts. */
export function diffTargetFrom(
  file: string | null,
  line: string | null,
  files: Pick<PrFile, "path">[] | undefined,
): DiffTarget | null {
  if (!file || !files?.some((f) => f.path === file)) return null;
  return { file, line: parseLineParam(line) };
}
