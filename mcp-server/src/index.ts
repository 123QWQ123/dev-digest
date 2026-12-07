// stdio entrypoint. stdout is reserved for JSON-RPC: every diagnostic goes to stderr.
// Run it directly with the tsx binary (not via `npm start`: npm's banner would corrupt stdout).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ConfigError, loadConfig } from './infra/config.js';
import { systemClock } from './infra/clock.js';
import { HttpDevDigestApi } from './infra/http-api.js';
import { createServer } from './server.js';

function log(message: string): void {
  process.stderr.write(`[devdigest-mcp] ${message}\n`);
}

async function main(): Promise<void> {
  let apiUrl: string;
  try {
    apiUrl = loadConfig(process.env).apiUrl;
  } catch (err) {
    log(err instanceof ConfigError ? err.message : 'invalid configuration');
    process.exit(1);
  }

  // The API is not called at startup: the server stays usable while DevDigest is down
  // and tools report api_unreachable with a next step instead.
  const api = new HttpDevDigestApi({ baseUrl: apiUrl });
  const server = createServer({ api, clock: systemClock }, log);
  await server.connect(new StdioServerTransport());
  log(`ready (API ${apiUrl})`);
}

main().catch((err: unknown) => {
  log(`fatal: ${err instanceof Error ? err.message : 'unknown error'}`);
  process.exit(1);
});
