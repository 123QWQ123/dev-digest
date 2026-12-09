import { PROJECT_CONTEXT_BUDGET_MAX } from "@/lib/project-context";

/**
 * UX pre-check for the budget field: a whole number 0–100 000, else null. The server
 * stays the source of truth (PUT /settings validates the same bounds).
 */
export function parseBudget(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n <= PROJECT_CONTEXT_BUDGET_MAX ? n : null;
}
