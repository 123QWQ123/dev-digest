import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readContainedFile } from '../../platform/contained-read.js';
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
      const entries = await readdir(join(cloneRoot, relDir), { withFileTypes: true });
      for (const e of entries) {
        const rel = relDir ? `${relDir}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!PROJECT_DOCS_EXCLUDED_DIRS.includes(e.name)) await walk(rel);
        } else if (e.isFile() && e.name.endsWith('.md')) {
          // Dirent.isFile() is false for symlinks, so links are never listed.
          const info = await stat(join(cloneRoot, rel));
          out.push({ path: rel, size: info.size, mtimeMs: info.mtimeMs });
        }
      }
    };
    await walk('');
    return out;
  }

  async read(cloneRoot: string, rel: string): Promise<string | null> {
    // readContainedFile decodes lossily: invalid UTF-8 shows up as U+FFFD, which (like a NUL
    // byte) marks the file as binary / not UTF-8.
    const text = await readContainedFile(cloneRoot, rel);
    if (text === null || text.includes('\0') || text.includes('�')) return null;
    return text;
  }
}
