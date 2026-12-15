/** A run that has not finished after this long ends `failed` (checked between model calls). */
export const EVAL_RUN_DEADLINE_MS = 30 * 60 * 1000;

/** How many runs the history / overview lists return. */
export const EVAL_RUN_LIST_LIMIT = 50;
export const EVAL_OVERVIEW_RECENT_RUNS = 20;

/** Fixed, client-visible messages. */
export const MSG_RUN_IN_PROGRESS = 'Run already in progress';
export const MSG_NOT_DECIDED = 'Finding is neither accepted nor dismissed';
export const MSG_DIFF_UNAVAILABLE = 'Diff not available for this finding';
export const MSG_ALREADY_CURRENT = 'Already the current config';
export const MSG_AGENT_DELETED = 'Agent was deleted';
export const MSG_DEADLINE = 'Run exceeded the 30-minute deadline';
export const MSG_SERVER_RESTARTED = 'Server restarted while the run was in progress';

export const MSG_BAD_TRIALS = 'trials must be an integer from 1 to 5';

/** A single-case run (SPEC-06 section G) is already running for this case. */
export const MSG_CASE_RUN_IN_PROGRESS = 'Case run already in progress';
export const MSG_BAD_CASE_CHECK = 'Invalid case run request';

/** Skill evals (SPEC-07). */
export const MSG_SKILL_DELETED = 'Skill was deleted';
export const MSG_HOST_DELETED = 'Host agent was deleted';
export const MSG_HOST_NOT_FOUND = 'Host agent not found';
export const MSG_BAD_HOST = 'Select a host agent';
export const MSG_BAD_OWNER_CHOICE = 'Choose the agent or a skill of this review';
