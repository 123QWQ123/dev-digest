import { parseRepoArg } from '../domain/resolve.js';
import type { GetBlastRadiusArgs, GetBlastRadiusOutput } from '../domain/schemas.js';

/** Honest stub: no API call, not an error. The real implementation will read repo-intel. */
export function getBlastRadius(args: GetBlastRadiusArgs): GetBlastRadiusOutput {
  parseRepoArg(args.repo);
  return {
    status: 'not_implemented',
    blast_radius: null,
    message:
      'Blast radius is not implemented yet. Use get_findings for the review result and `git diff` / grep for callers.',
  };
}
