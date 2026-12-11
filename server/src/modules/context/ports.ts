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
  /**
   * One document's size / mtime without walking the clone; `null` unless `rel` is a regular `.md` file
   * inside the clone reached without a symlink (the same files `listMarkdown` would list).
   */
  statMarkdown(cloneRoot: string, rel: string): Promise<ProjectDocFileInfo | null>;
  /** Full UTF-8 text, or `null` when unreadable (escape, missing, > 2 MB, binary, not UTF-8). */
  read(cloneRoot: string, rel: string): Promise<string | null>;
  /**
   * Replace the text of an EXISTING document (never creates a file). Same path rules as `statMarkdown`,
   * no symlink followed. `false` when the path is not such a file or the write fails.
   */
  write(cloneRoot: string, rel: string, content: string): Promise<boolean>;
}

/** Directories never searched for project documents (VCS / vendored / build output). */
export const PROJECT_DOCS_EXCLUDED_DIRS: readonly string[] = [
  '.git',
  'node_modules',
  'vendor',
  'dist',
  'build',
  '.next',
];
