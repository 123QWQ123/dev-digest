import type {
  EvalConfigSnapshot,
  EvalDatasetWarning,
  EvalMetricDeltas,
  EvalMetricDrop,
  EvalMetrics,
} from '@devdigest/shared';

type RatioKey = 'recall' | 'precision' | 'grounding_pass_rate';
const RATIO_KEYS: RatioKey[] = ['recall', 'precision', 'grounding_pass_rate'];

/** Max lines of a diff excerpt shown in the preview. */
export const DIFF_EXCERPT_MAX_LINES = 60;

/** latest − previous per metric; null when either side is n/a or there is no previous run. */
export function deltas(latest: EvalMetrics, previous: EvalMetrics | null): EvalMetricDeltas {
  const out: EvalMetricDeltas = { recall: null, precision: null, grounding_pass_rate: null };
  if (!previous) return out;
  for (const k of RATIO_KEYS) {
    const a = latest[k];
    const b = previous[k];
    out[k] = a === null || b === null ? null : a - b;
  }
  return out;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Metrics that fell vs the previous done run, in percentage points (AC-36). */
export function metricDrops(latest: EvalMetrics, previous: EvalMetrics | null): EvalMetricDrop[] {
  if (!previous) return [];
  const drops: EvalMetricDrop[] = [];
  for (const k of RATIO_KEYS) {
    const a = latest[k];
    const b = previous[k];
    if (a === null || b === null) continue;
    const points = round1((b - a) * 100);
    if (points > 0) drops.push({ metric: k, points });
  }
  return drops;
}

/** Lowest and highest dataset version when the points mix versions (AC-35). */
export function datasetWarning(points: { dataset_version: number }[]): EvalDatasetWarning | null {
  if (points.length === 0) return null;
  const versions = points.map((p) => p.dataset_version);
  const a = Math.min(...versions);
  const b = Math.max(...versions);
  return a === b ? null : { a, b };
}

/** Is the run's frozen config identical to the agent's current one (AC-39)? Skill order and names don't matter. */
export function isSameConfig(snapshot: EvalConfigSnapshot, current: EvalConfigSnapshot): boolean {
  if (
    snapshot.system_prompt !== current.system_prompt ||
    snapshot.provider !== current.provider ||
    snapshot.model !== current.model ||
    snapshot.strategy !== current.strategy ||
    snapshot.repo_intel !== current.repo_intel ||
    snapshot.skills.length !== current.skills.length
  ) {
    return false;
  }
  const byId = new Map(current.skills.map((s) => [s.id, s.body]));
  return snapshot.skills.every((s) => byId.get(s.id) === s.body);
}

const bare = (p: string): string => p.replace(/^[ab]\//, '');
const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * The diff lines of `file` that cover new-side lines `start..end` (AC-4): context and added lines inside the
 * range, plus removed lines sitting at that position. Empty string when the file or range is not in the diff.
 */
export function diffExcerpt(diff: string, file: string, start: number, end: number): string {
  const out: string[] = [];
  let inFile = false;
  let cursor = 0; // next new-side line number
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git')) {
      inFile = false;
      continue;
    }
    if (line.startsWith('+++ ')) {
      inFile = bare(line.slice(4).trim()) === bare(file);
      continue;
    }
    if (!inFile || line.startsWith('--- ')) continue;
    const hunk = HUNK.exec(line);
    if (hunk) {
      cursor = Number(hunk[1]);
      continue;
    }
    if (cursor === 0) continue;
    const mark = line[0];
    if (mark === '-') {
      if (cursor >= start && cursor <= end) out.push(line);
    } else if (mark === '+' || mark === ' ') {
      if (cursor >= start && cursor <= end) out.push(line);
      cursor += 1;
    }
  }
  return out.slice(0, DIFF_EXCERPT_MAX_LINES).join('\n');
}
