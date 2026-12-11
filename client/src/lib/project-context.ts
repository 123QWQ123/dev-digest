/* Client-side Project Context thresholds. The server applies no token cap (SPEC-01 rev 6). */

/**
 * Effective total (tokens) above which a Context tab shows the soft "large context" notice.
 * Only a hint: every attached document is still injected into the prompt.
 */
export const PROJECT_CONTEXT_LARGE_TOKENS = 20000;
