// TEMPORARY placeholder for the T1 alias/zod check. Replaced by the real stdio
// entrypoint in T6. stdout is reserved for JSON-RPC: diagnostics go to stderr only.
import { z } from 'zod';
import { Agent } from '@devdigest/shared';

const sharedResolves = typeof Agent.safeParse === 'function';
const singleZod = Agent instanceof z.ZodObject && Agent.constructor === z.ZodObject;

process.stderr.write(
  `[mcp-server] shared resolves: ${sharedResolves}; single zod instance: ${singleZod}\n`,
);

if (!sharedResolves || !singleZod) {
  process.exitCode = 1;
}
