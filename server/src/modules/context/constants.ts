import { PROJECT_DOCS_EXCLUDED_DIRS } from './ports.js';

/** Directories never searched for project documents (shared with the fs adapter via ports). */
export const EXCLUDED_DIRS = PROJECT_DOCS_EXCLUDED_DIRS;

/** At most one reindex start per repo within this window (SPEC-05 AC-23). */
export const REINDEX_THROTTLE_MS = 30_000;
