/** Blast-radius limits (domain ring: pure data). */

/** Max changed symbols listed in the report; `stats.symbols` keeps the full count. */
export const MAX_LISTED_SYMBOLS = 100;

/** Prior PRs: changed files considered per PR (highest churn first). */
export const HISTORY_MAX_FILES = 20;
/** Prior PRs: latest default-branch commits inspected per file. */
export const HISTORY_COMMITS_PER_FILE = 10;
/** Prior PRs: items returned. */
export const HISTORY_MAX_ITEMS = 10;
/** Prior PRs: in-memory cache TTL per `(prId, headSha)`. */
export const HISTORY_TTL_MS = 10 * 60 * 1000;
/** Prior PRs: max cached entries (oldest evicted). */
export const HISTORY_CACHE_MAX = 200;
