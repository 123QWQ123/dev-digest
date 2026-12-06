import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/domain/errors.js';
import { ALLOWED_ROUTES, HttpDevDigestApi, PULLS_TIMEOUT_MS, isAllowedRoute } from '../../src/infra/http-api.js';
import { ids, makeAgent, makeBlast, makePr, makeRepo, makeReview, makeRun } from '../support.js';

interface Seen {
  url: string;
  init: RequestInit;
}

function setup(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const seen: Seen[] = [];
  const api = new HttpDevDigestApi({
    baseUrl: 'http://127.0.0.1:3001/',
    fetch: async (url, init) => {
      seen.push({ url, init });
      return respond(url, init);
    },
  });
  return { api, seen };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function errorOf(p: Promise<unknown>): Promise<ToolError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ToolError) return e;
    throw e;
  }
  throw new Error('expected a ToolError');
}

describe('getBlastRadius', () => {
  it('GETs /pulls/:id/blast and validates the body with the shared contract', async () => {
    const { api, seen } = setup(() => json(makeBlast(3)));
    expect((await api.getBlastRadius(ids.pr)).stats.callers).toBe(3);
    expect(seen[0]?.url).toBe(`http://127.0.0.1:3001/pulls/${ids.pr}/blast`);
    expect(seen[0]?.init.method).toBe('GET');
    const bad = setup(() => json({ nope: true }));
    expect((await errorOf(bad.api.getBlastRadius(ids.pr))).code).toBe('bad_api_response');
  });
});

describe('allowlist', () => {
  it('has exactly 9 routes', () => expect(ALLOWED_ROUTES).toHaveLength(9));

  it.each([
    ['GET', '/agents'],
    ['GET', '/repos'],
    ['GET', `/repos/${ids.repo}/pulls`],
    ['GET', `/pulls/${ids.pr}`],
    ['POST', `/pulls/${ids.pr}/review`],
    ['GET', `/pulls/${ids.pr}/runs`],
    ['GET', `/pulls/${ids.pr}/reviews`],
    ['GET', `/repos/${ids.repo}/conventions`],
    ['GET', `/pulls/${ids.pr}/blast`],
  ])('allows %s %s', (m, p) => expect(isAllowedRoute(m, p)).toBe(true));

  it.each([
    ['GET', `/runs/${ids.run}/trace`],
    ['POST', `/runs/${ids.run}/cancel`],
    ['DELETE', `/pulls/${ids.pr}`],
    ['PUT', '/agents'],
    ['PATCH', `/pulls/${ids.pr}`],
    ['POST', '/agents'],
    ['POST', `/pulls/${ids.pr}/runs`],
    ['GET', `/pulls/${ids.pr}/runs/extra`],
    ['GET', `/pulls/${ids.pr}/../agents`],
    ['GET', '/pulls/not-a-uuid'],
    ['GET', `/pulls/${ids.pr}?x=1`],
    ['GET', '/agents/'],
    ['POST', `/pulls/${ids.pr}/blast`],
    ['GET', `/pulls/${ids.pr}/history`],
  ])('blocks %s %s before fetch', async (m, p) => {
    expect(isAllowedRoute(m, p)).toBe(false);
    const { api, seen } = setup(() => json([]));
    const err = await errorOf(api.request(m, p, makeAgent as never));
    expect(err.code).toBe('route_not_allowed');
    expect(seen).toHaveLength(0);
  });

  it('rejects non-uuid ids on public methods without calling fetch', async () => {
    const { api, seen } = setup(() => json([]));
    expect((await errorOf(api.listPulls('../../runs'))).code).toBe('route_not_allowed');
    expect((await errorOf(api.listRuns('1'))).code).toBe('route_not_allowed');
    expect((await errorOf(api.refreshPull('x/y'))).code).toBe('route_not_allowed');
    expect(seen).toHaveLength(0);
  });
});

describe('requests', () => {
  it('POST body is exactly {agentId} and there is no Origin header', async () => {
    const { api, seen } = setup(() => json({ pr_id: ids.pr, runs: [{ run_id: ids.run, agent_id: ids.agent, agent_name: 'A' }], reviews: [] }));
    const res = await api.startReview(ids.pr, ids.agent);
    expect(res.runs[0]?.run_id).toBe(ids.run);
    const { url, init } = seen[0]!;
    expect(url).toBe(`http://127.0.0.1:3001/pulls/${ids.pr}/review`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ agentId: ids.agent });
    const headers = Object.keys(init.headers as Record<string, string>).map((h) => h.toLowerCase());
    expect(headers).not.toContain('origin');
  });

  it('GETs carry no body and no Origin; timeouts are 15s, 60s for pulls', async () => {
    const { api, seen } = setup((url) => json(url.endsWith('/pulls') ? [makePr()] : [makeRepo()]));
    await api.listRepos();
    await api.listPulls(ids.repo);
    for (const s of seen) {
      expect(s.init.body).toBeUndefined();
      expect(Object.keys(s.init.headers as object).map((h) => h.toLowerCase())).not.toContain('origin');
      expect(s.init.signal).toBeInstanceOf(AbortSignal);
    }
    expect(PULLS_TIMEOUT_MS).toBe(60_000);
  });

  it('parses responses with the shared schemas', async () => {
    const { api } = setup((url) => {
      if (url.endsWith('/agents')) return json([makeAgent()]);
      if (url.endsWith('/runs')) return json([makeRun()]);
      return json([makeReview()]);
    });
    expect((await api.listAgents())[0]?.name).toBe('Security Reviewer');
    expect((await api.listRuns(ids.pr))[0]?.run_id).toBe(ids.run);
    expect((await api.listReviews(ids.pr))[0]?.kind).toBe('review');
  });

  it('bad shape or non-JSON is bad_api_response', async () => {
    expect((await errorOf(setup(() => json([{ nope: 1 }])).api.listAgents())).code).toBe('bad_api_response');
    expect((await errorOf(setup(() => new Response('<html>')).api.listAgents())).code).toBe('bad_api_response');
  });

  it('refreshPull accepts any 2xx body', async () => {
    await expect(setup(() => json({ whatever: true })).api.refreshPull(ids.pr)).resolves.toBeUndefined();
  });
});

describe('error mapping', () => {
  const body = (code: string) => ({ error: { code, message: 'm\u001b[31m' } });
  it.each([
    [403, 'forbidden_host', 'api_forbidden_host', 'DEVDIGEST_API_URL'],
    [404, 'not_found', 'api_not_found', 'imported'],
    [422, 'validation_error', 'api_validation', 'arguments'],
    [429, 'rate_limited', 'api_rate_limited', '~1 minute'],
    [500, 'internal', 'api_server_error', 'dev.sh'],
    [502, 'external_service_error', 'api_server_error', 'dev.sh'],
  ])('HTTP %i %s -> %s', async (status, code, expected, next) => {
    const err = await errorOf(setup(() => json(body(code), status)).api.listAgents());
    expect(err.code).toBe(expected);
    expect(err.nextStep).toContain(next);
    expect(err.message).not.toContain('\u001b');
  });

  it('non-JSON error body still maps by status', async () => {
    const err = await errorOf(setup(() => new Response('boom', { status: 503 })).api.listAgents());
    expect(err.code).toBe('api_server_error');
    expect(err.message).not.toContain('boom');
  });

  it('network failure is api_unreachable with the dev.sh next step', async () => {
    const { api } = setup(() => {
      throw new TypeError('fetch failed');
    });
    const err = await errorOf(api.listAgents());
    expect(err.code).toBe('api_unreachable');
    expect(err.nextStep).toContain('./scripts/dev.sh --no-client');
    expect(err.retryable).toBe(true);
  });

  it('timeout is api_timeout', async () => {
    const { api } = setup(() => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    expect((await errorOf(api.listAgents())).code).toBe('api_timeout');
  });
});
