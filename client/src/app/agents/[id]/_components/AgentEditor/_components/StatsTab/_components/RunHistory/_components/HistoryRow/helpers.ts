import { formatClockTime, formatDay } from "@/components/stats";

/** Start of a run in local time, e.g. "Dec 24, 14:20". */
export function formatRunTime(iso: string): string {
  return `${formatDay(iso)}, ${formatClockTime(iso)}`;
}
