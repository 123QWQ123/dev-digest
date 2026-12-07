import type { z } from 'zod';
import {
  Agent,
  ApiErrorBody,
  BlastRadiusReport,
  ConventionList,
  PrMeta,
  Repo,
  ReviewRecord,
  ReviewRunResponse,
  RunSummary,
} from '../contracts/api.js';
import {
  apiTimeout,
  apiUnreachable,
  badApiResponse,
  fromApiFailure,
  routeNotAllowed,
} from '../domain/errors.js';
import type { DevDigestApi } from '../domain/ports.js';
import { sanitize } from '../domain/text.js';

export const DEFAULT_TIMEOUT_MS = 15_000;
export const PULLS_TIMEOUT_MS = 60_000; // GET /repos/:id/pulls syncs with GitHub

const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

interface AllowedRoute {
  method: 'GET' | 'POST';
  path: RegExp;
}

/** Deny by default: exactly these 9 (method, path) pairs may leave this process. */
export const ALLOWED_ROUTES: readonly AllowedRoute[] = [
  { method: 'GET', path: /^\/agents$/ },
  { method: 'GET', path: /^\/repos$/ },
  { method: 'GET', path: new RegExp(`^/repos/${UUID}/pulls$`) },
  { method: 'GET', path: new RegExp(`^/pulls/${UUID}$`) },
  { method: 'POST', path: new RegExp(`^/pulls/${UUID}/review$`) },
  { method: 'GET', path: new RegExp(`^/pulls/${UUID}/runs$`) },
  { method: 'GET', path: new RegExp(`^/pulls/${UUID}/reviews$`) },
  { method: 'GET', path: new RegExp(`^/repos/${UUID}/conventions$`) },
  { method: 'GET', path: new RegExp(`^/pulls/${UUID}/blast$`) },
];

export function isAllowedRoute(method: string, path: string): boolean {
  return ALLOWED_ROUTES.some((r) => r.method === method && r.path.test(path));
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface HttpApiOptions {
  baseUrl: string;
  fetch?: FetchLike;
}

interface RequestOptions {
  body?: unknown;
  timeoutMs?: number;
}

export class HttpDevDigestApi implements DevDigestApi {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(opts: HttpApiOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
  }

  listAgents(): Promise<Agent[]> {
    return this.request('GET', '/agents', Agent.array());
  }

  listRepos(): Promise<Repo[]> {
    return this.request('GET', '/repos', Repo.array());
  }

  listPulls(repoId: string): Promise<PrMeta[]> {
    return this.request('GET', `/repos/${repoId}/pulls`, PrMeta.array(), { timeoutMs: PULLS_TIMEOUT_MS });
  }

  async refreshPull(prId: string): Promise<void> {
    await this.send('GET', `/pulls/${prId}`, {});
  }

  startReview(prId: string, agentId: string): Promise<ReviewRunResponse> {
    // Body is always exactly {agentId}: never {all:true}.
    return this.request('POST', `/pulls/${prId}/review`, ReviewRunResponse, { body: { agentId } });
  }

  listRuns(prId: string): Promise<RunSummary[]> {
    return this.request('GET', `/pulls/${prId}/runs`, RunSummary.array());
  }

  listReviews(prId: string): Promise<ReviewRecord[]> {
    return this.request('GET', `/pulls/${prId}/reviews`, ReviewRecord.array());
  }

  getConventions(repoId: string): Promise<ConventionList> {
    return this.request('GET', `/repos/${repoId}/conventions`, ConventionList);
  }

  getBlastRadius(prId: string): Promise<BlastRadiusReport> {
    return this.request('GET', `/pulls/${prId}/blast`, BlastRadiusReport);
  }

  /** Allowlisted, timed, schema-checked request. Public so tests can probe the allowlist. */
  async request<S extends z.ZodTypeAny>(
    method: string,
    path: string,
    schema: S,
    opts: RequestOptions = {},
  ): Promise<z.infer<S>> {
    const json = await this.send(method, path, opts);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw badApiResponse();
    return parsed.data as z.infer<S>;
  }

  private async send(method: string, path: string, opts: RequestOptions): Promise<unknown> {
    if (!isAllowedRoute(method, path)) throw routeNotAllowed();

    const headers: Record<string, string> = { accept: 'application/json' };
    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    };
    if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }

    let res: Response;
    let text: string;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, init);
      text = await res.text();
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw apiTimeout();
      }
      throw apiUnreachable();
    }

    if (!res.ok) throw this.failure(res.status, text);

    if (text.trim() === '') return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw badApiResponse();
    }
  }

  private failure(status: number, text: string): Error {
    let code: string | null = null;
    let message: string | null = null;
    try {
      const body = ApiErrorBody.safeParse(JSON.parse(text));
      if (body.success) {
        code = body.data.error.code;
        message = sanitize(body.data.error.message, 200);
      }
    } catch {
      // Not JSON: fall through with status only. Bodies are never logged.
    }
    return fromApiFailure(status, code, message);
  }
}
