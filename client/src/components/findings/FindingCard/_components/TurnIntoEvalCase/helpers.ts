import type { EvalCaseFromFindingBody, EvalOwnerOption } from "@devdigest/shared";

/** Select value of one owner option (kind + id are unique together). */
export const ownerKey = (o: EvalOwnerOption): string => `${o.kind}:${o.id}`;

/** The chosen option; unknown / no choice → the first one (the agent). */
export function selectedOwner(options: readonly EvalOwnerOption[], chosen: string | null): EvalOwnerOption | null {
  return options.find((o) => ownerKey(o) === chosen) ?? options[0] ?? null;
}

/** Request body of "Save case": only sent when the dialog offered a choice (more than one owner). */
export function ownerBody(
  options: readonly EvalOwnerOption[],
  owner: EvalOwnerOption | null,
): EvalCaseFromFindingBody | undefined {
  if (options.length < 2 || !owner) return undefined;
  return owner.kind === "skill" ? { owner_kind: "skill", owner_id: owner.id } : { owner_kind: "agent" };
}
