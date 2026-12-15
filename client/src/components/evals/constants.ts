/** Mirror of the server's `EVAL_TRIALS_MAX` (client code may only `import type` from shared). */
export const EVAL_TRIALS_MAX = 5;

/** Trial counts offered by the run controls of an agent and of a skill (1..EVAL_TRIALS_MAX). */
export const TRIAL_OPTIONS = Array.from({ length: EVAL_TRIALS_MAX }, (_, i) => String(i + 1));
