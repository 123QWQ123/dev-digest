import type { SmartDiffRole } from "@devdigest/shared";

/** Per-role presentation of a Smart Diff group. Exhaustive: a new role breaks typecheck. */
export const ROLE_META: Record<
  SmartDiffRole,
  { labelKey: string; hintKey: string; color: string; defaultOpen: boolean }
> = {
  core: {
    labelKey: "smartDiff.coreLabel",
    hintKey: "smartDiff.coreHint",
    color: "var(--accent)",
    defaultOpen: true,
  },
  tests: {
    labelKey: "smartDiff.testsLabel",
    hintKey: "smartDiff.testsHint",
    color: "var(--sugg)",
    defaultOpen: true,
  },
  wiring: {
    labelKey: "smartDiff.wiringLabel",
    hintKey: "smartDiff.wiringHint",
    color: "var(--info)",
    defaultOpen: true,
  },
  docs: {
    labelKey: "smartDiff.docsLabel",
    hintKey: "smartDiff.docsHint",
    color: "var(--text-secondary)",
    defaultOpen: false,
  },
  boilerplate: {
    labelKey: "smartDiff.boilerplateLabel",
    hintKey: "smartDiff.boilerplateHint",
    color: "var(--text-muted)",
    defaultOpen: false,
  },
};
