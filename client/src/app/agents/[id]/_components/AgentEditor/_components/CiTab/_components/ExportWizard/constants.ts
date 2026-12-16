import type { CiPostAs, CiTarget } from "@devdigest/shared";

/** Wizard steps in order; labels: `ci:exportWizard.steps.*`. */
export const STEP_KEYS = ["target", "preview", "configure", "install"] as const;
export const STEP_TARGET = 0;
export const STEP_PREVIEW = 1;
export const STEP_CONFIGURE = 2;
export const STEP_INSTALL = 3;

/** Target cards; only GitHub Actions is available (AC-3). */
export const TARGETS: readonly { key: CiTarget; labelKey: string; descKey: string; enabled: boolean }[] = [
  { key: "gha", labelKey: "gha", descKey: "ghaDesc", enabled: true },
  { key: "circle", labelKey: "circle", descKey: "circleDesc", enabled: false },
  { key: "jenkins", labelKey: "jenkins", descKey: "jenkinsDesc", enabled: false },
  { key: "cli", labelKey: "cli", descKey: "cliDesc", enabled: false },
];

/** "Post results as" options (AC-15); labels: `ci:exportWizard.postAs.*`. */
export const POST_AS_OPTIONS: readonly { value: CiPostAs; labelKey: string }[] = [
  { value: "github_review", labelKey: "githubReview" },
  { value: "pr_comment", labelKey: "prComment" },
  { value: "none", labelKey: "none" },
];

/** Secret names the workflow expects (names only, never values; AC-18). */
export const SECRETS = [
  { name: "OPENROUTER_API_KEY", hintKey: "secretOpenRouter" },
  { name: "GITHUB_TOKEN", hintKey: "secretGithubToken" },
] as const;

export type InstallMethod = "pr" | "zip";
export const ZIP_FILENAME = "devdigest-ci.zip";
