import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../src');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.ts') ? [full] : [];
  });
}

const files = walk(src).map((f) => ({ rel: path.relative(src, f), text: readFileSync(f, 'utf8') }));

function importsOf(text: string): string[] {
  const out: string[] = [];
  const re = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;
  for (const m of text.matchAll(re)) out.push((m[1] ?? m[2] ?? m[3])!);
  return out;
}

describe('boundaries', () => {
  it('finds the source files', () => expect(files.length).toBeGreaterThan(10));

  it('never writes to stdout (it carries JSON-RPC only)', () => {
    for (const f of files) {
      expect(f.text, f.rel).not.toMatch(/console\.(log|info|debug)\s*\(/);
      expect(f.text, f.rel).not.toMatch(/process\.stdout/);
    }
  });

  it('imports nothing from the server tree, not even @devdigest/shared (HTTP only)', () => {
    const forbidden = [/@devdigest\//, /server\/src\//, /drizzle-orm/, /reviewer-core/, /\.\.\/server\//, /^pg$/, /^fastify/];
    for (const f of files) {
      for (const spec of importsOf(f.text)) {
        for (const re of forbidden) expect(spec, `${f.rel} imports ${spec}`).not.toMatch(re);
        if (!spec.startsWith('.')) {
          expect(
            spec === 'zod' ||
              spec.startsWith('@modelcontextprotocol/sdk/') ||
              spec.startsWith('node:'),
            `${f.rel}: unexpected import ${spec}`,
          ).toBe(true);
        }
      }
    }
  });

  it('domain is free of the SDK, node:* and network access', () => {
    for (const f of files.filter((x) => x.rel.startsWith('domain/'))) {
      for (const spec of importsOf(f.text)) {
        expect(spec, `${f.rel} imports ${spec}`).not.toMatch(/^node:|^@modelcontextprotocol/);
        expect(spec, f.rel).not.toMatch(/\.\.\/(infra|tools|server|index)/);
      }
      expect(f.text, f.rel).not.toMatch(/\bfetch\s*\(/);
      expect(f.text, f.rel).not.toMatch(/process\./);
    }
  });

  it('tools (app ring) do not import infra or the SDK', () => {
    for (const f of files.filter((x) => x.rel.startsWith('tools/'))) {
      for (const spec of importsOf(f.text)) {
        expect(spec, `${f.rel} imports ${spec}`).not.toMatch(/infra|@modelcontextprotocol|^node:/);
      }
    }
  });

  it('only infra touches fetch or env', () => {
    for (const f of files.filter((x) => !x.rel.startsWith('infra/') && x.rel !== 'index.ts')) {
      expect(f.text, f.rel).not.toMatch(/\bfetch\s*\(|process\.env/);
    }
  });

  it('builds on its own: no path aliases or includes outside the package', () => {
    const pkg = path.resolve(here, '..');
    for (const file of ['tsconfig.json', 'tsconfig.build.json', 'vitest.config.ts', 'package.json']) {
      const text = readFileSync(path.join(pkg, file), 'utf8');
      expect(text, file).not.toMatch(/\.\.\/server|@devdigest\/shared|"paths"/);
    }
  });
});
