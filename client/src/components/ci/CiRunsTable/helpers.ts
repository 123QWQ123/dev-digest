import type { CiVerdict } from "@devdigest/shared";

/** Message key suffix of a verdict (`runs.verdict.<key>`); an unknown value from a newer server reads as no result. */
export function verdictKey(v: string | null | undefined): CiVerdict {
  return v === "no_findings" || v === "passed" || v === "blocked" ? v : "no_result";
}

/** Whole seconds of a duration in ms; null / invalid → null (the cell shows "—"). */
export function formatDuration(ms: number | null | undefined): number | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  return Math.round(ms / 1000);
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];
const RTF = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "3 hours ago" style label; the absolute time goes in the cell's `title`. Null / invalid → null. */
export function relativeTimeLabel(iso: string | null | undefined, now: number = Date.now()): string | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return null;
  const diff = then - now;
  const [unit, ms] = UNITS.find(([, size]) => Math.abs(diff) >= size) ?? ["minute", 60_000];
  return RTF.format(Math.round(diff / ms), unit);
}

/** Only http(s) URLs are rendered as links (the job URL comes from GitHub data). */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}
