/** Start of a run in local time, e.g. "Dec 24, 01:00 PM". */
export function formatRunTime(iso: string): string {
  return new Date(iso).toLocaleString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
