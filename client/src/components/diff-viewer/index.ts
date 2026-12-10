/* diff-viewer — unified-diff viewer with optional inline GitHub comments and
   Smart Diff (role groups + review findings on the diff).
   Public surface: the DiffViewer component, its API contracts and the pure helpers
   the Files changed tab composes. */
export { DiffViewer } from "./DiffViewer";
export type { DiffCommentApi } from "./comments";
export type { DiffFindingsApi } from "./findings";
export { roundFindings, reviewRanFor } from "./findings";
export { diffSummary } from "./helpers";
export type { DiffTarget } from "./helpers";
export { alignGroups, fileFindingLines } from "./smart-diff";
export type { AlignedGroup } from "./smart-diff";
