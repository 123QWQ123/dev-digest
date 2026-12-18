/**
 * Secret redaction for persisted run traces (pure, no I/O).
 *
 * A trace keeps the assembled prompt (with the PR diff) and the raw model output, so a credential committed in a
 * PR would otherwise be stored and shown again. Known credential formats are replaced before the trace is saved.
 * The patterns are deliberately narrow (fixed prefixes + minimum lengths) so ordinary code text is left alone.
 */

export const REDACTED = '[REDACTED]';

const SECRET_PATTERNS: readonly RegExp[] = [
  // PEM private key blocks (RSA, EC, OPENSSH, plain PRIVATE KEY …), header to footer.
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  // OpenAI / Anthropic / OpenRouter style keys: sk-…, sk-proj-…, sk-ant-…, sk-or-v1-….
  /\bsk-(?:proj-|ant-[a-z0-9]+-|or-v1-)?[A-Za-z0-9_-]{20,}/g,
  // Stripe secret and restricted keys.
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  // GitHub tokens (classic, OAuth, app, refresh) and fine-grained PATs.
  /\bgh[pousr]_[A-Za-z0-9]{36,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{22,}/g,
  // AWS access key ids.
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  // Slack tokens.
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
  // Google API keys.
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
];

function redactString(text: string): string {
  return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, REDACTED), text);
}

/** Returns a copy of `value` with every known credential in its strings (at any depth) replaced by REDACTED. */
export function redactSecrets<T>(value: T): T {
  if (typeof value === 'string') return redactString(value) as T;
  if (Array.isArray(value)) return value.map((v) => redactSecrets(v)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactSecrets(v)])) as T;
  }
  return value;
}
