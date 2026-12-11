import { constants as fsConstants } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { MAX_CHECKOUT_FILE_BYTES } from '../../platform/contained-read.js';
import {
  PROJECT_DOCS_EXCLUDED_DIRS,
  type ProjectDocFileInfo,
  type ProjectDocsSource,
} from '../../modules/context/ports.js';

/** Upper bound of simultaneous readdir/lstat calls during a listing. */
const FS_CONCURRENCY = 24;

/**
 * Minimal counting semaphore: `limit(fn)` runs `fn` once a slot is free. Only wrap leaf calls (never a recursion).
 * A released slot is handed straight to the next waiter (`active` stays put), so no caller can slip in between.
 */
export function createLimiter(max: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => waiting.push(r));
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

/** Filesystem-backed `ProjectDocsSource` over a repository clone. */
export class FsProjectDocsSource implements ProjectDocsSource {
  async listMarkdown(cloneRoot: string): Promise<ProjectDocFileInfo[]> {
    const limit = createLimiter(FS_CONCURRENCY);
    const out: ProjectDocFileInfo[] = [];
    const walk = async (relDir: string): Promise<void> => {
      let entries;
      try {
        entries = await limit(() => readdir(join(cloneRoot, relDir), { withFileTypes: true }));
      } catch (err) {
        // The clone root must be readable; an unreadable subfolder is skipped, not fatal.
        if (relDir === '') throw err;
        return;
      }
      const tasks: Promise<void>[] = [];
      for (const e of entries) {
        const rel = relDir ? `${relDir}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!PROJECT_DOCS_EXCLUDED_DIRS.includes(e.name)) tasks.push(walk(rel));
        } else if (e.isFile() && e.name.endsWith('.md')) {
          // Dirent.isFile() is false for symlinks, so links are never listed.
          tasks.push(
            limit(() => lstat(join(cloneRoot, rel))).then(
              (info) => {
                out.push({ path: rel, size: info.size, mtimeMs: info.mtimeMs });
              },
              () => {
                // vanished or unreadable between readdir and stat: skip it
              },
            ),
          );
        }
      }
      await Promise.all(tasks);
    };
    await walk('');
    return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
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
    // Same rules as listing/preview: no symlink anywhere on the path, a regular file, within the size cap.
    const info = await this.statMarkdown(cloneRoot, rel);
    if (!info || info.size > MAX_CHECKOUT_FILE_BYTES) return null;
    const bytes = await this.readNoFollow(cloneRoot, rel);
    if (bytes === null || bytes.includes(0)) return null;
    try {
      // Strict decoding rejects invalid UTF-8; a literal U+FFFD in valid text is fine.
      // ignoreBOM keeps a leading BOM as part of the text (as readFile 'utf8' does).
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      return null;
    }
  }

  async write(cloneRoot: string, rel: string, content: string): Promise<boolean> {
    // Only a file the listing would show: inside the clone, no symlink on the path, regular file.
    if (!(await this.statMarkdown(cloneRoot, rel))) return false;
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    try {
      const target = join(await realpath(cloneRoot), rel);
      // No O_CREAT: a file removed since the stat is not re-created. O_NOFOLLOW refuses a swapped-in link.
      handle = await open(target, fsConstants.O_WRONLY | fsConstants.O_NOFOLLOW);
      if (!(await handle.stat()).isFile()) return false;
      await handle.truncate(0);
      await handle.write(content, 0, 'utf8');
      return true;
    } catch {
      return false;
    } finally {
      await handle?.close().catch(() => undefined);
    }
  }

  /**
   * Read through one handle opened with O_NOFOLLOW so a file swapped for a symlink after
   * `statMarkdown` is refused (ELOOP) instead of followed; the size/type check is made on
   * the handle itself (fstat), not on the path. Never throws: any failure is `null`.
   */
  private async readNoFollow(cloneRoot: string, rel: string): Promise<Buffer | null> {
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    try {
      const target = join(await realpath(cloneRoot), rel);
      handle = await open(target, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
      const info = await handle.stat();
      if (!info.isFile() || info.size > MAX_CHECKOUT_FILE_BYTES) return null;
      return await handle.readFile();
    } catch {
      return null;
    } finally {
      await handle?.close().catch(() => undefined);
    }
  }
}
