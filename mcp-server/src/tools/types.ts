import type { Clock, DevDigestApi } from '../domain/ports.js';

export interface ToolDeps {
  api: DevDigestApi;
  clock: Clock;
}

export interface ProgressUpdate {
  progress: number;
  total: number;
  message: string;
}

/** Per-call context supplied by the MCP edge. */
export interface RunContext {
  /** Aborts the wait only; the server-side review keeps running. */
  signal?: AbortSignal;
  /** Present only when the client sent a progressToken. */
  notify?: (update: ProgressUpdate) => Promise<void> | void;
}
