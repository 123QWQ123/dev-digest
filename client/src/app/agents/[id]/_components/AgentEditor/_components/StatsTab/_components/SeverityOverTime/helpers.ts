import type { AgentStats } from "@devdigest/shared";
import { SEVERITY_ROWS } from "../../constants";

type Bucket = AgentStats["severity_buckets"][number];

/** Findings of one interval, all severities together. */
export function bucketTotal(bucket: Bucket): number {
  return SEVERITY_ROWS.reduce((sum, r) => sum + bucket[r.key], 0);
}
