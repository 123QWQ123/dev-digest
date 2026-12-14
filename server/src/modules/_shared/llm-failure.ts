/**
 * Fixed category of a failed LLM call, safe to log, store and show (SPEC-04 AC-47, SPEC-06 AC-16):
 * it is derived from the error's class, status or a known adapter phrase, and never contains any
 * part of the provider's message, the upstream body or the model output.
 */
export type LlmFailureReason =
  | 'schema_validation'
  | 'no_choices'
  | 'input_too_large'
  | 'timeout'
  | 'connection'
  | `http_${number}`
  | 'unknown';

const TIMEOUT_NAMES = new Set(['APIConnectionTimeoutError', 'APIUserAbortError', 'AbortError', 'TimeoutError']);

export function failureReason(err: unknown): LlmFailureReason {
  if (!(err instanceof Error)) return 'unknown';
  // The brief deadline (brief/service.ts) or an SDK timeout / abort.
  if (err.message === 'brief deadline' || TIMEOUT_NAMES.has(err.name)) return 'timeout';
  if (err.name === 'APIConnectionError') return 'connection';
  // The adapters' own fixed phrases (reviewer-core openrouter.ts, server adapters/llm/*).
  if (err.message.includes('structured output failed schema validation')) return 'schema_validation';
  if (err.message.includes('returned no choices')) return 'no_choices';
  const status = (err as { status?: unknown }).status;
  if (typeof status === 'number' && Number.isInteger(status)) return `http_${status}`;
  return 'unknown';
}
