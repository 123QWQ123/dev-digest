import type { BlastDegradedReason, BlastRadiusReport } from '../contracts/api.js';
import { parseRepoArg, pickPr, pickRepo } from '../domain/resolve.js';
import { LIMITS, type GetBlastRadiusArgs, type GetBlastRadiusOutput } from '../domain/schemas.js';
import { sanitize } from '../domain/text.js';
import type { ToolDeps } from './types.js';

const REASON_STEP: Record<BlastDegradedReason, string> = {
  index_partial:
    'The code index is partial, so callers may be missing: press Resync in the PR\'s Blast radius block in the DevDigest studio, then call get_blast_radius again',
  index_failed:
    'The last index run failed: press Resync in the PR\'s Blast radius block in the DevDigest studio, then call get_blast_radius again',
  no_data:
    'This repo has not been indexed yet: press Resync in the PR\'s Blast radius block in the DevDigest studio, then call get_blast_radius again',
  flag_off:
    'Repo intelligence is turned off: set REPO_INTEL_ENABLED=true for the API, restart ./scripts/dev.sh, then call get_blast_radius again',
  repo_too_large:
    'The repo is too large to index fully, so the map covers only the indexed files: check the callers with grep for anything important',
};

const TRUNCATED_STEP =
  'The map was shortened to fit the output budget: open the PR\'s Blast radius block in the DevDigest studio for the full map';

/**
 * Returns the studio's map as the route returned it: no recomputation and no caps lower than the
 * server's (callers per group are whatever `limits.max_callers_per_symbol` allowed). Only a safety
 * net applies: ≤50 groups, ≤100 changed symbols and an overall size budget.
 */
export async function getBlastRadius(deps: ToolDeps, args: GetBlastRadiusArgs): Promise<GetBlastRadiusOutput> {
  const { api } = deps;
  const fullName = parseRepoArg(args.repo);
  const repo = pickRepo(await api.listRepos(), fullName);
  const { id: prId } = pickPr(await api.listPulls(repo.id), args.pr);
  await api.refreshPull(prId);
  const report = await api.getBlastRadius(prId);

  const out = project(report, repo.full_name, args.pr);
  const steps: string[] = [];
  if (report.reason) steps.push(REASON_STEP[report.reason]);

  let truncated = report.downstream.length > LIMITS.maxBlastGroups || report.changed_symbols.length > LIMITS.maxBlastSymbols;
  out.downstream = out.downstream.slice(0, LIMITS.maxBlastGroups);
  out.changed_symbols = out.changed_symbols.slice(0, LIMITS.maxBlastSymbols);
  while (JSON.stringify(out).length >= LIMITS.blastBudgetChars && (out.downstream.length > 0 || out.changed_symbols.length > 0)) {
    truncated = true;
    if (out.downstream.length > 0) out.downstream.pop();
    else out.changed_symbols.pop();
  }
  out.truncated = truncated;
  if (truncated) steps.push(TRUNCATED_STEP);
  if (steps.length > 0) out.next_step = steps.join('. ');
  return out;
}

/** Same data as the route; every free-text field (names come from repository code) is sanitised. */
function project(report: BlastRadiusReport, repo: string, pr: number): GetBlastRadiusOutput {
  return {
    repo,
    pr,
    summary: sanitize(report.summary, LIMITS.summary),
    degraded: report.degraded,
    reason: report.reason,
    indexed_sha: report.indexed_sha,
    stats: report.stats,
    limits: report.limits,
    changed_symbols: report.changed_symbols.map((c) => ({
      name: sanitize(c.name, LIMITS.symbolName),
      file: sanitize(c.file, LIMITS.file),
      kind: sanitize(c.kind, LIMITS.symbolName),
    })),
    downstream: report.downstream.map((g) => ({
      symbol: sanitize(g.symbol, LIMITS.symbolName),
      file: sanitize(g.file, LIMITS.file),
      callers: g.callers.map((c) => ({
        name: sanitize(c.name, LIMITS.symbolName),
        file: sanitize(c.file, LIMITS.file),
        line: c.line,
      })),
      endpoints_affected: g.endpoints_affected.map((e) => sanitize(e, LIMITS.endpoint)),
      crons_affected: g.crons_affected.map((e) => sanitize(e, LIMITS.endpoint)),
      truncated: g.truncated,
    })),
    truncated: false,
  };
}
