import { parseRepoArg, pickRepo } from '../domain/resolve.js';
import { LIMITS, type GetConventionsArgs, type GetConventionsOutput } from '../domain/schemas.js';
import { sanitize } from '../domain/text.js';
import type { ToolDeps } from './types.js';

export async function getConventions(
  deps: ToolDeps,
  args: GetConventionsArgs,
): Promise<GetConventionsOutput> {
  const fullName = parseRepoArg(args.repo);
  const repo = pickRepo(await deps.api.listRepos(), fullName);
  const list = await deps.api.getConventions(repo.id);

  const accepted = list.items.filter((c) => c.accepted);
  const chosen = args.include_candidates ? list.items : accepted;
  // evidence_snippet (code) is deliberately dropped; rules are untrusted text.
  const conventions = chosen.slice(0, args.limit).map((c) => ({
    rule: sanitize(c.rule, LIMITS.rule),
    evidence_path: sanitize(c.evidence_path, LIMITS.evidencePath),
    evidence_lines: c.evidence_lines ?? null,
    confidence: c.confidence,
    accepted: c.accepted,
  }));

  const out: GetConventionsOutput = {
    repo: repo.full_name,
    last_scan_at: list.last_scan_at,
    conventions,
    total: chosen.length,
    truncated: conventions.length < chosen.length,
  };
  if (list.last_scan_at === null && list.items.length === 0) {
    out.next_step = 'Run the Conventions scan for this repo in the DevDigest studio, then call get_conventions again';
  } else if (!args.include_candidates && accepted.length === 0 && list.items.length > 0) {
    out.next_step = 'Call get_conventions with include_candidates:true, or accept rules in the DevDigest studio';
  }
  return out;
}
