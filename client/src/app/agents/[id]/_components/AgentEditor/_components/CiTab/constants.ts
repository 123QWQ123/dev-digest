import type { CiFailOn } from "@devdigest/shared";

/** CI gate policy options (labels: `agents:config.ciFailOnOptions.*`). */
export const CI_FAIL_ON_VALUES: readonly CiFailOn[] = ["never", "critical", "warning", "any"];

/** Rows of CI run history shown for the agent (AC-43). */
export const HISTORY_LIMIT = 20;
