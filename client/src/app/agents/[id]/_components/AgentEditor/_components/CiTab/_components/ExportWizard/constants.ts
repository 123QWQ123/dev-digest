import type { CiPostAs, CiTarget } from "@devdigest/shared";

/** Wizard steps in order; labels: `ci:exportWizard.steps.*`. */
export const STEP_KEYS = ["target", "preview", "configure", "install"] as const;
export const STEP_TARGET = 0;
export const STEP_PREVIEW = 1;
export const STEP_CONFIGURE = 2;
export const STEP_INSTALL = 3;

/** The CI target. Only GitHub Actions has a generator, so it is the only one offered (AC-3, PDF p.29). */
export const TARGET = { key: "gha", labelKey: "gha", descKey: "ghaDesc" } as const satisfies {
  key: CiTarget;
  labelKey: string;
  descKey: string;
};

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
