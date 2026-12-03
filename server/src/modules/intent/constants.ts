/** Caps and knobs of the intent layer. Pure constants (domain ring). */

export const MAX_ISSUES = 3;
export const MAX_DOCS = 3;
export const MAX_EXTERNAL_HOSTS = 5;
/** Per issue body / plan / spec text sent to the classifier. */
export const MAX_SOURCE_CHARS = 8_000;
export const MAX_DESCRIPTION_CHARS = 4_000;
export const MAX_COMMITS = 30;
export const MAX_COMMITS_CHARS = 3_000;
export const OUTLINE_MAX_FILES = 40;
export const OUTLINE_MAX_HUNKS_PER_FILE = 6;
export const INTENT_MAX_TOKENS = 700;
export const INTENT_TEMPERATURE = 0;

/** One in-flight derivation per PR head. */
export const inFlightKey = (prId: string, headSha: string): string => `${prId}:${headSha}`;
