import type { BlastDegradedReason, BlastRadiusReport, DownstreamImpactReport } from '@devdigest/shared';
import { MAX_LISTED_SYMBOLS } from '../constants.js';

/**
 * Pure builder of the `GET /pulls/:id/blast` report from the repo-intel facade result.
 * No LLM, no I/O. Input types are structural (a subset of the facade's `BlastResult`), so the
 * domain imports nothing from other modules.
 */

export interface BlastSourceCaller {
  file: string;
  symbol: string;
  viaSymbol: string;
  /** File that declares `viaSymbol`. */
  viaFile: string;
  line: number;
  rank: number;
}

export interface BlastSourceResult {
  changedSymbols: ReadonlyArray<{ file: string; name: string; kind: string }>;
  callers: readonly BlastSourceCaller[];
  factsByFile?: Readonly<Record<string, { endpoints: readonly string[]; crons: readonly string[] }>>;
  /** Group keys (`viaFile::viaSymbol`) already capped by the facade. */
  truncated?: readonly string[];
  degraded?: boolean;
  reason?: BlastDegradedReason;
  indexedSha?: string;
}

export interface BuildBlastReportInput {
  result: BlastSourceResult;
  changedFileCount: number;
  maxCallersPerSymbol: number;
}

interface Group {
  key: string;
  file: string;
  symbol: string;
  callers: Map<string, BlastSourceCaller>; // dedup by `file::name`
}

const groupKey = (file: string, symbol: string) => `${file}::${symbol}`;
const sortedUnique = (xs: Iterable<string>) => [...new Set(xs)].sort();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function compareCallers(a: BlastSourceCaller, b: BlastSourceCaller): number {
  return b.rank - a.rank || a.file.localeCompare(b.file) || a.line - b.line;
}

export function buildBlastReport(input: BuildBlastReportInput): BlastRadiusReport {
  const { result, changedFileCount, maxCallersPerSymbol } = input;
  const degraded = result.degraded ?? false;
  const reason = result.reason ?? null;
  const facts = result.factsByFile ?? {};
  const facadeTruncated = new Set(result.truncated ?? []);

  // 1-3. Group by (viaFile, viaSymbol); drop self-references; dedup by (file, name) keeping min line.
  const groups = new Map<string, Group>();
  for (const c of result.callers) {
    if (c.file === c.viaFile) continue;
    const key = groupKey(c.viaFile, c.viaSymbol);
    let g = groups.get(key);
    if (!g) {
      g = { key, file: c.viaFile, symbol: c.viaSymbol, callers: new Map() };
      groups.set(key, g);
    }
    const ck = groupKey(c.file, c.symbol);
    const prev = g.callers.get(ck);
    g.callers.set(
      ck,
      prev ? { ...prev, line: Math.min(prev.line, c.line), rank: Math.max(prev.rank, c.rank) } : c,
    );
  }

  // 5-7. Sort, cap, attribute endpoints/crons per group.
  const built: Array<{ impact: DownstreamImpactReport; bestRank: number }> = [];
  for (const g of groups.values()) {
    const sorted = [...g.callers.values()].sort(compareCallers);
    if (sorted.length === 0) continue;
    const kept = sorted.slice(0, Math.max(0, maxCallersPerSymbol));
    const truncated = sorted.length > kept.length || facadeTruncated.has(g.key);
    built.push({
      bestRank: sorted[0]!.rank,
      impact: {
        symbol: g.symbol,
        file: g.file,
        callers: kept.map((c) => ({ name: c.symbol, file: c.file, line: c.line })),
        endpoints_affected: sortedUnique(kept.flatMap((c) => facts[c.file]?.endpoints ?? [])),
        crons_affected: sortedUnique(kept.flatMap((c) => facts[c.file]?.crons ?? [])),
        truncated,
      },
    });
  }
  built.sort(
    (a, b) =>
      b.bestRank - a.bestRank ||
      b.impact.callers.length - a.impact.callers.length ||
      a.impact.symbol.localeCompare(b.impact.symbol) ||
      a.impact.file.localeCompare(b.impact.file),
  );
  const downstream = built.map((b) => b.impact);

  // 8. Changed symbols: those with downstream first, then the rest; capped.
  const withDownstream = new Set(downstream.map((d) => groupKey(d.file, d.symbol)));
  const ordered = [...result.changedSymbols].sort(
    (a, b) =>
      Number(withDownstream.has(groupKey(b.file, b.name))) -
        Number(withDownstream.has(groupKey(a.file, a.name))) ||
      a.file.localeCompare(b.file) ||
      a.name.localeCompare(b.name),
  );
  const changed_symbols = ordered
    .slice(0, MAX_LISTED_SYMBOLS)
    .map((s) => ({ name: s.name, file: s.file, kind: s.kind }));

  // 4, 9. Stats: a caller of two symbols counts once (by file::name).
  const uniqueCallers = new Set<string>();
  const endpoints = new Set<string>();
  const crons = new Set<string>();
  for (const d of downstream) {
    for (const c of d.callers) uniqueCallers.add(groupKey(c.file, c.name));
    d.endpoints_affected.forEach((e) => endpoints.add(e));
    d.crons_affected.forEach((e) => crons.add(e));
  }
  const stats = {
    symbols: result.changedSymbols.length,
    callers: uniqueCallers.size,
    endpoints: endpoints.size,
    crons: crons.size,
    files: changedFileCount,
  };

  return {
    changed_symbols,
    downstream,
    summary: summarize(stats, degraded, reason),
    degraded,
    reason,
    indexed_sha: result.indexedSha ?? null,
    stats,
    limits: { max_callers_per_symbol: maxCallersPerSymbol, depth: 1 },
  };
}

/** 10. Numbers only, no model. Degraded and empty cases have their own wording. */
function summarize(
  s: { symbols: number; callers: number; endpoints: number; crons: number; files: number },
  degraded: boolean,
  reason: BlastDegradedReason | null,
): string {
  const files = plural(s.files, 'changed file');
  if (degraded && reason !== 'index_partial') {
    return `Blast radius unavailable (${reason ?? 'no_data'}): ${files}, the code index cannot answer.`;
  }
  const partial = degraded ? ' The index is partial, so the numbers may be incomplete.' : '';
  if (s.files === 0) return `No changed files, nothing to analyse.${partial}`;
  if (s.symbols === 0) return `No indexed symbols in ${files}.${partial}`;
  if (s.callers === 0) {
    return `${plural(s.symbols, 'changed symbol')} in ${files}; no callers found in the index.${partial}`;
  }
  return (
    `${plural(s.symbols, 'changed symbol')} in ${files} reach ${plural(s.callers, 'caller')}, ` +
    `${plural(s.endpoints, 'endpoint')} and ${plural(s.crons, 'cron/job', 'crons/jobs')}.${partial}`
  );
}
