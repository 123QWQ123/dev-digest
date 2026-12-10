import { PROJECT_DOCS_EXCLUDED_DIRS } from './ports.js';

/** Directories never searched for project documents (shared with the fs adapter via ports). */
export const EXCLUDED_DIRS = PROJECT_DOCS_EXCLUDED_DIRS;

/** At most one reindex start per repo within this window (SPEC-05 AC-23). */
export const REINDEX_THROTTLE_MS = 30_000;

/**
 * Total characters of attached docs read for one PR brief. The brief's input budget is a few thousand
 * tokens (~tens of KB), so anything far beyond this can never be used; the doc that crosses the cap is
 * still included so the budget fit trims (and reports) the documents instead of silently dropping them.
 */
export const BRIEF_DOCS_MAX_CHARS = 256_000;
