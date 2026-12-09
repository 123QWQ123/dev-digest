/**
 * Port for reading project documents (markdown) out of a repository clone.
 * Implemented by `adapters/docs` (fs) and `MockProjectDocsSource` (tests).
 */
export interface ProjectDocFileInfo {
  /** Clone-relative path, forward slashes. */
  path: string;
  size: number;
  mtimeMs: number;
}

export interface ProjectDocsSource {
  /** Every regular `.md` file in the clone (excluded directories skipped, symlinks never listed). */
  listMarkdown(cloneRoot: string): Promise<ProjectDocFileInfo[]>;
  /** Full UTF-8 text, or `null` when unreadable (escape, missing, > 2 MB, binary, not UTF-8). */
  read(cloneRoot: string, rel: string): Promise<string | null>;
}

/** Directories never searched for project documents (vendored / generated / VCS). */
export const PROJECT_DOCS_EXCLUDED_DIRS: readonly string[] = ['.git', 'node_modules', 'vendor'];
