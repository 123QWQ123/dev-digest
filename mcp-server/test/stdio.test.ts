import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..');
const repoRoot = path.resolve(pkg, '..');
const TSX = path.join(pkg, 'node_modules/.bin/tsx');
const ARGS = ['--tsconfig', path.join(pkg, 'tsconfig.json'), path.join(pkg, 'src/index.ts')];

function launch(apiUrl: string) {
  const child = spawn(TSX, ARGS, {
    cwd: repoRoot,
    env: { ...process.env, DEVDIGEST_API_URL: apiUrl },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d));
  child.stderr.setEncoding('utf8').on('data', (d: string) => (stderr += d));
  const exited = new Promise<number | null>((resolve) => child.on('close', (code) => resolve(code)));
  return {
    child,
    exited,
    out: () => stdout,
    err: () => stderr,
    send: (msg: object) => child.stdin.write(`${JSON.stringify(msg)}\n`),
  };
}

async function until(cond: () => boolean, ms: number): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for output');
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe('stdio entrypoint', () => {
  it('speaks only JSON-RPC on stdout and reports a closed API port with a next step', async () => {
    // Port 1 is closed on loopback: connection refused.
    const p = launch('http://127.0.0.1:1');
    try {
      p.send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } },
      });
      await until(() => p.out().includes('"id":1'), 20_000);
      p.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      p.send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_agents', arguments: {} } });
      await until(() => p.out().includes('"id":2'), 20_000);

      const lines = p.out().split('\n').filter((l) => l.trim() !== '');
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines) {
        const msg = JSON.parse(line) as { jsonrpc?: string };
        expect(msg.jsonrpc).toBe('2.0');
      }
      const call = lines.map((l) => JSON.parse(l) as { id?: number; result?: { isError?: boolean; content: { text: string }[] } }).find((m) => m.id === 2);
      expect(call?.result?.isError).toBe(true);
      expect(call?.result?.content[0]?.text).toContain('./scripts/dev.sh --no-client');
      expect(call?.result?.content[0]?.text).toContain('Next step:');
    } finally {
      p.child.kill();
      await p.exited;
    }
  }, 40_000);

  it('refuses a non-loopback DEVDIGEST_API_URL: exit != 0, empty stdout, reason on stderr', async () => {
    const p = launch('http://example.com:3001');
    const code = await p.exited;
    expect(code).not.toBe(0);
    expect(p.out()).toBe('');
    expect(p.err()).toContain('loopback');
  }, 30_000);
});
