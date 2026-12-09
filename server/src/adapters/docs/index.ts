import { lstat, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { readContainedBytes } from '../../platform/contained-read.js';
import {
  PROJECT_DOCS_EXCLUDED_DIRS,
  type ProjectDocFileInfo,
  type ProjectDocsSource,
} from '../../modules/context/ports.js';

/** Filesystem-backed `ProjectDocsSource` over a repository clone. */
export class FsProjectDocsSource implements ProjectDocsSource {
  async listMarkdown(cloneRoot: string): Promise<ProjectDocFileInfo[]> {
    const out: ProjectDocFileInfo[] = [];
    const walk = async (relDir: string): Promise<void> => {
      let entries;
      try {
        entries = await readdir(join(cloneRoot, relDir), { withFileTypes: true });
      } catch (err) {
        // The clone root must be readable; an unreadable subfolder is skipped, not fatal.
        if (relDir === '') throw err;
        return;
      }
      for (const e of entries) {
        const rel = relDir ? `${relDir}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!PROJECT_DOCS_EXCLUDED_DIRS.includes(e.name)) await walk(rel);
        } else if (e.isFile() && e.name.endsWith('.md')) {
          // Dirent.isFile() is false for symlinks, so links are never listed.
          try {
            const info = await lstat(join(cloneRoot, rel));
            out.push({ path: rel, size: info.size, mtimeMs: info.mtimeMs });
          } catch {
            // vanished or unreadable between readdir and stat: skip it
          }
        }
      }
    };
    await walk('');
    return out;
  }

  async statMarkdown(cloneRoot: string, rel: string): Promise<ProjectDocFileInfo | null> {
    if (!rel || isAbsolute(rel) || rel.includes('\0') || !rel.endsWith('.md')) return null;
    try {
      const realRoot = await realpath(cloneRoot);
      const target = resolve(realRoot, rel);
      const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
      // Same rules as the listing: inside the clone and no symlink anywhere on the path.
      if (!target.startsWith(prefix) || (await realpath(target)) !== target) return null;
      // The resolved target must be exactly `rel` under the root (no `..`/`.`/`//` detours).
      if (relative(realRoot, target).split(sep).join('/') !== rel) return null;
      const info = await lstat(target);
      return info.isFile() ? { path: rel, size: info.size, mtimeMs: info.mtimeMs } : null;
    } catch {
      return null;
    }
  }

  async read(cloneRoot: string, rel: string): Promise<string | null> {
    const bytes = await readContainedBytes(cloneRoot, rel);
    if (bytes === null || bytes.includes(0)) return null;
    try {
      // Strict decoding rejects invalid UTF-8; a literal U+FFFD in valid text is fine.
      // ignoreBOM keeps a leading BOM as part of the text (as readFile 'utf8' does).
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      return null;
    }
  }
}
