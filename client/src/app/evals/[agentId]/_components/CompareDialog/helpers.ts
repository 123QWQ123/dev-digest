import type { EvalCompare } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { ApiError } from "@/lib/api-error";
import { formatDeltaPoints, formatRatio } from "@/lib/eval-format";

export interface DiffLine {
  type: "same" | "add" | "del";
  text: string;
}

/** Gutter mark of a prompt diff line. */
export const DIFF_PREFIX: Record<DiffLine["type"], string> = { add: "+ ", del: "− ", same: "  " };

/** The server's message for an API error, the fallback text for any other failure, nothing when there is none. */
export function errorText(error: unknown, fallback: string): string | null {
  if (error instanceof ApiError) return error.message;
  return error ? fallback : null;
}

/** Line diff via longest common subsequence (no dependency). Prompts are small, O(n·m) is fine. */
export function lineDiff(a: string, b: string): DiffLine[] {
  const x = a === "" ? [] : a.split("\n");
  const y = b === "" ? [] : b.split("\n");
  const at = (arr: readonly string[], k: number) => arr[k] ?? "";
  const table: number[][] = Array.from({ length: x.length + 2 }, () => new Array<number>(y.length + 2).fill(0));
  const cell = (i: number, j: number) => table[i]?.[j] ?? 0;
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      const row = table[i];
      if (row) row[j] = at(x, i) === at(y, j) ? cell(i + 1, j + 1) + 1 : Math.max(cell(i + 1, j), cell(i, j + 1));
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (at(x, i) === at(y, j)) {
      out.push({ type: "same", text: at(x, i) });
      i++;
      j++;
    } else if (cell(i + 1, j) >= cell(i, j + 1)) {
      out.push({ type: "del", text: at(x, i++) });
    } else {
      out.push({ type: "add", text: at(y, j++) });
    }
  }
  while (i < x.length) out.push({ type: "del", text: at(x, i++) });
  while (j < y.length) out.push({ type: "add", text: at(y, j++) });
  return out;
}

export interface ComparisonRow {
  key: "recall" | "precision" | "citation" | "cost";
  a: string;
  b: string;
  d: string;
}

/** The metric table of Compare: run a, run b and the delta (b − a) per metric. */
export function comparisonRows(data: EvalCompare): ComparisonRow[] {
  return [
    { key: "recall", a: formatRatio(data.a.metrics?.recall), b: formatRatio(data.b.metrics?.recall), d: formatDeltaPoints(data.deltas.recall) },
    { key: "precision", a: formatRatio(data.a.metrics?.precision), b: formatRatio(data.b.metrics?.precision), d: formatDeltaPoints(data.deltas.precision) },
    { key: "citation", a: formatRatio(data.a.metrics?.grounding_pass_rate), b: formatRatio(data.b.metrics?.grounding_pass_rate), d: formatDeltaPoints(data.deltas.grounding_pass_rate) },
    { key: "cost", a: formatCost(data.a.cost_usd), b: formatCost(data.b.cost_usd), d: "" },
  ];
}
