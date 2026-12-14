import { describe, it, expect } from 'vitest';
import { runFailureReason } from '../src/modules/evals/helpers.js';
import { ConfigError, ExternalServiceError } from '../src/platform/errors.js';

// The stored/shown reason of a failed case-trial or run must be user-readable (AC-16) but never echo
// provider text (same rule as SPEC-04 AC-47): our own AppError messages pass, provider errors map to
// fixed sentences.
describe('runFailureReason', () => {
  it('AC-16: our own configuration error keeps its (first-line) message', () => {
    // "not configured" is text we wrote, so it is safe and more useful than a generic sentence.
    expect(runFailureReason(new ConfigError('OPENROUTER_API_KEY is not configured\n    at stack'))).toBe(
      'OPENROUTER_API_KEY is not configured',
    );
  });

  it('AC-16: a schema-validation failure -> fixed sentence, no provider text', () => {
    // The model answered but not in the review schema.
    expect(runFailureReason(new Error('OpenRouter structured output failed schema validation for Review'))).toBe(
      "The model's answer did not match the review schema",
    );
  });

  it('AC-16: an ExternalServiceError (provider-originated) never shows its message', () => {
    const err = new ExternalServiceError('UPSTREAM-LEAK raw body', { raw: 'RAW-LEAK' });
    // A provider error with no known category falls back to the generic sentence.
    expect(runFailureReason(err)).toBe('The model call failed');
  });

  it('AC-16: an HTTP status is named, its body is not', () => {
    const err = Object.assign(new Error('402 UPSTREAM-LEAK'), { status: 402 });
    // The status code is the useful, safe part (e.g. 402 = out of credits).
    expect(runFailureReason(err)).toBe('The LLM provider returned HTTP 402');
  });

  it('AC-16: timeout, connection and missing answer have their own sentences', () => {
    // A stalled call is reported as a timeout.
    expect(runFailureReason(Object.assign(new Error('x'), { name: 'APIConnectionTimeoutError' }))).toBe(
      'The model call timed out',
    );
    // A network failure before any response.
    expect(runFailureReason(Object.assign(new Error('x'), { name: 'APIConnectionError' }))).toBe(
      'Could not reach the LLM provider',
    );
    // HTTP 200 without an answer; the upstream text after the colon is dropped.
    expect(runFailureReason(new Error('OpenRouter returned no choices for Review: UPSTREAM-LEAK'))).toBe(
      'The LLM provider returned no answer',
    );
  });
});
