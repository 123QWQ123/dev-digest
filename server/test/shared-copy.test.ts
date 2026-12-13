import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const serverCopy = join(here, '../src/vendor/shared');
const clientCopy = join(here, '../../client/src/vendor/shared');

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? listFiles(p, base) : [p.slice(base.length + 1)];
  }).sort();
}

describe('shared contract copies', () => {
  it('AC-41: server and client contract copies identical', () => {
    const serverFiles = listFiles(serverCopy);
    expect(listFiles(clientCopy)).toEqual(serverFiles);
    for (const f of serverFiles) {
      expect(readFileSync(join(clientCopy, f)).equals(readFileSync(join(serverCopy, f))), f).toBe(true);
    }
  });
});
