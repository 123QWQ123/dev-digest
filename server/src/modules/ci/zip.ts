import { strToU8, zipSync } from 'fflate';
import type { CiFile } from '@devdigest/shared';

/** Zip of the bundle files (library call kept outside the pure domain ring). */
export function buildZip(files: CiFile[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.path] = strToU8(f.contents);
  return zipSync(entries);
}
