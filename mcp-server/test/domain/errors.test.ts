import { describe, expect, it } from 'vitest';
import {
  ToolError,
  apiTimeout,
  apiUnreachable,
  badApiResponse,
  formatToolError,
  fromApiFailure,
  routeNotAllowed,
  toToolResult,
} from '../../src/domain/errors.js';

describe('errors', () => {
  const cases: [string, ToolError][] = [
    ['403 forbidden_host', fromApiFailure(403, 'forbidden_host', 'Host not allowed')],
    ['403 other', fromApiFailure(403, 'x', null)],
    ['404', fromApiFailure(404, 'not_found', 'nope')],
    ['422', fromApiFailure(422, 'validation_error', 'bad')],
    ['429', fromApiFailure(429, null, null)],
    ['500', fromApiFailure(500, null, null)],
    ['503', fromApiFailure(503, null, null)],
    ['unreachable', apiUnreachable()],
    ['timeout', apiTimeout()],
    ['bad response', badApiResponse()],
    ['blocked route', routeNotAllowed()],
  ];

  it.each(cases)('%s has a non-empty next step and formats with "Next step:"', (_n, err) => {
    expect(err.nextStep.trim().length).toBeGreaterThan(0);
    expect(formatToolError(err)).toMatch(/\. Next step: .+\.$/);
  });

  it('maps the key scenarios to the right next step', () => {
    expect(fromApiFailure(403, 'forbidden_host', null).nextStep).toContain('DEVDIGEST_API_URL');
    expect(apiUnreachable().nextStep).toContain('./scripts/dev.sh --no-client');
    expect(fromApiFailure(429, null, null).nextStep).toContain('~1 minute');
    expect(fromApiFailure(429, null, null).retryable).toBe(true);
    expect(fromApiFailure(404, null, null).retryable).toBe(false);
    expect(badApiResponse().nextStep).toContain('npm install');
  });

  it('refuses a ToolError without a next step', () => {
    expect(() => new ToolError('internal', 'x', '  ')).toThrow();
  });

  it('toToolResult is isError without structuredContent', () => {
    const r = toToolResult(apiUnreachable());
    expect(r.isError).toBe(true);
    expect(r).not.toHaveProperty('structuredContent');
    expect(r.content[0]?.text).toContain('Next step:');
  });
});
