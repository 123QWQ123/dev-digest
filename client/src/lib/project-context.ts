/* Mirrors of server-side Project Context values. The client may only `import type`
   from @devdigest/shared, so these are copied; the server stays the source of truth. */

/** Workspace budget (tokens) when the setting is unset. */
export const PROJECT_CONTEXT_BUDGET_DEFAULT = 8000;
/** Upper bound accepted by PUT /settings. */
export const PROJECT_CONTEXT_BUDGET_MAX = 100000;
