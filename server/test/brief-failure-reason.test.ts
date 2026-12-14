import { describe, it, expect } from 'vitest';
import { failureReason } from '../src/modules/brief/domain/failure-reason.js';

// The log may carry a failure CATEGORY but never the provider's text (SPEC-04 AC-47), so every
// expected value below is one of the fixed reason strings — never a fragment of the message.
describe('failureReason', () => {
  it('AC-47: schema validation failure of any provider -> schema_validation', () => {
    // OpenRouter, OpenAI and Anthropic all phrase it as "structured output failed schema validation".
    expect(failureReason(new Error('OpenRouter structured output failed schema validation for PrBrief'))).toBe(
      'schema_validation',
    );
    // Same category for the server-side adapters, whose message has no schema name.
    expect(failureReason(new Error('Anthropic structured output failed schema validation'))).toBe('schema_validation');
  });

  it('AC-47: HTTP 200 without choices -> no_choices, the upstream text after the colon is dropped', () => {
    const reason = failureReason(new Error('OpenRouter returned no choices for PrBrief: UPSTREAM-LEAK'));
    // The category alone: the upstream message must not survive into the log value.
    expect(reason).toBe('no_choices');
  });

  it('AC-47: our deadline and SDK timeouts / aborts -> timeout', () => {
    // The brief deadline aborts with this exact error (service.ts).
    expect(failureReason(new Error('brief deadline'))).toBe('timeout');
    const sdkTimeout = Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' });
    // The OpenAI SDK's own timeout is the same situation for the reader of the log.
    expect(failureReason(sdkTimeout)).toBe('timeout');
  });

  it('AC-47: an HTTP error with a status -> http_<status>, without its body', () => {
    const err = Object.assign(new Error('402 UPSTREAM-LEAK insufficient credits'), { status: 402 });
    // Only the numeric status is safe to log; the body is upstream text.
    expect(failureReason(err)).toBe('http_402');
  });

  it('AC-47: a connection error -> connection', () => {
    const err = Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' });
    // A network failure before any response is its own category.
    expect(failureReason(err)).toBe('connection');
  });

  it('AC-47: anything else (incl. non-Error throws) -> unknown', () => {
    // An unclassified message must not be echoed: it falls back to the fixed "unknown".
    expect(failureReason(new Error('DB-RAW-LEAK'))).toBe('unknown');
    // A thrown string is not an Error at all.
    expect(failureReason('LEAK')).toBe('unknown');
  });
});
