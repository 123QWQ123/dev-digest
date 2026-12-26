/**
 * Pure multi-agent run logic (no I/O): totals, grouping of findings that
 * several agents reported on the same place, and per-agent takes.
 */
import type {
  AgentColumn,
  FindingGroup,
  GroupTake,
  MultiAgentRun,
  MultiRunFinding,
} from '@devdigest/shared';

type Severity = MultiRunFinding['severity'];

/** Higher = more severe. */
const SEVERITY_RANK: Record<Severity, number> = { SUGGESTION: 0, WARNING: 1, CRITICAL: 2 };

const STOPWORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'not',
  'are', 'was', 'has', 'may', 'can', 'into', 'when', 'use', 'used', 'missing',
]);
const MIN_TOKEN_LENGTH = 3;
/** Share of the shorter title's content words that must reappear in the other title. */
const MIN_TITLE_OVERLAP = 0.5;
/** Sharing this many content words is enough on its own, even when the overlap share is low. */
const MIN_SHARED_TITLE_WORDS = 2;

export interface MultiRunHeaderInput {
  id: string;
  pr_id: string;
  pr_number: number;
  pr_title: string;
  ran_at: string;
}

export function multiRunTotals(columns: AgentColumn[]): {
  total_duration_ms: number | null;
  total_cost_usd: number | null;
} {
  const durations = columns.flatMap((c) => (c.duration_ms === null ? [] : [c.duration_ms]));
  const costs = columns.flatMap((c) => (c.cost_usd === null ? [] : [c.cost_usd]));
  return {
    total_duration_ms: durations.length > 0 ? Math.max(...durations) : null,
    total_cost_usd: costs.length > 0 ? costs.reduce((a, b) => a + b, 0) : null,
  };
}

function hasLineRange(f: MultiRunFinding): boolean {
  return f.start_line >= 1 && f.end_line >= f.start_line;
}

function titleTokens(title: string): Set<string> {
  const tokens = title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= MIN_TOKEN_LENGTH && !STOPWORDS.has(tok));
  return new Set(tokens);
}

/**
 * Similar when the titles share at least MIN_SHARED_TITLE_WORDS content words, or the overlap
 * coefficient |A ∩ B| / min(|A|, |B|) is ≥ MIN_TITLE_OVERLAP (still needing ≥ 1 shared word).
 */
function titlesSimilar(a: string, b: string): boolean {
  const ta = titleTokens(a);
  const tb = titleTokens(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const tok of ta) if (tb.has(tok)) shared += 1;
  if (shared >= MIN_SHARED_TITLE_WORDS) return true;
  return shared >= 1 && shared / Math.min(ta.size, tb.size) >= MIN_TITLE_OVERLAP;
}

function rangesOverlap(a: MultiRunFinding, b: MultiRunFinding): boolean {
  return a.start_line <= b.end_line && b.start_line <= a.end_line;
}

function belongsToGroup(f: MultiRunFinding, members: MultiRunFinding[]): boolean {
  return members.some(
    (m) =>
      m.run_id !== f.run_id &&
      m.file === f.file &&
      hasLineRange(m) &&
      rangesOverlap(m, f) &&
      titlesSimilar(m.title, f.title),
  );
}

function takesFor(columns: AgentColumn[], members: MultiRunFinding[]): GroupTake[] {
  return columns.map((c): GroupTake => {
    const mine = members.filter((m) => m.run_id === c.run_id);
    let take: GroupTake['take'];
    if (mine.length > 0) {
      take = mine.reduce<Severity>(
        (best, m) => (SEVERITY_RANK[m.severity] > SEVERITY_RANK[best] ? m.severity : best),
        mine[0]!.severity,
      );
    } else if (c.status === 'done') {
      take = 'did_not_flag';
    } else {
      take = 'run_failed';
    }
    return { run_id: c.run_id, agent_id: c.agent_id, agent_name: c.agent_name, take };
  });
}

export function groupFindings(columns: AgentColumn[]): FindingGroup[] {
  const columnOrder = new Map(columns.map((c, i) => [c.run_id, i]));
  const flat = columns
    .flatMap((c) => c.findings)
    .sort(
      (a, b) =>
        a.file.localeCompare(b.file) ||
        a.start_line - b.start_line ||
        (columnOrder.get(a.run_id) ?? 0) - (columnOrder.get(b.run_id) ?? 0) ||
        a.id.localeCompare(b.id),
    );

  const buckets: MultiRunFinding[][] = [];
  for (const f of flat) {
    const target = hasLineRange(f) ? buckets.find((members) => belongsToGroup(f, members)) : undefined;
    if (target) target.push(f);
    else buckets.push([f]);
  }

  return buckets
    .map((members, creation) => ({ members, creation }))
    .map(({ members, creation }) => ({
      creation,
      group: {
        file: members[0]!.file,
        start_line: Math.min(...members.map((m) => m.start_line)),
        end_line: Math.max(...members.map((m) => m.end_line)),
        title: members[0]!.title,
        members,
        takes: takesFor(columns, members),
      } satisfies FindingGroup,
    }))
    .sort(
      (a, b) =>
        a.group.file.localeCompare(b.group.file) ||
        a.group.start_line - b.group.start_line ||
        a.creation - b.creation,
    )
    .map(({ group }) => group);
}

export function buildMultiRun(header: MultiRunHeaderInput, columns: AgentColumn[]): MultiAgentRun {
  return {
    ...header,
    agent_count: columns.length,
    ...multiRunTotals(columns),
    columns,
    groups: groupFindings(columns),
  };
}
