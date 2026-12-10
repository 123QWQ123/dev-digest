/** Public surface of the intent module for other modules. */
export { createIntentService } from './compose.js';
export type { IntentService, IntentOutcome, IntentLogger } from './service.js';
/** Pure parsing of linked-issue refs in a PR body (no I/O). */
export { parseIssueRefs } from './domain/refs.js';
