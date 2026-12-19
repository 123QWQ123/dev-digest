/**
 * Secret redaction for persisted run traces and Learn memory text (pure, no I/O).
 *
 * A trace keeps the assembled prompt (with the PR diff) and the raw model output, so a credential committed in a
 * PR would otherwise be stored and shown again. Known credential formats are replaced before the trace is saved.
 * The patterns are deliberately narrow (fixed prefixes + minimum lengths) so ordinary code text is left alone;
 * besides them, a literal assigned to a credential-named key loses its value: quoted (`password = "…"`) or
 * unquoted in `.env` / YAML form (`DB_PASSWORD=…`, `api_key: …`).
 */

export const REDACTED = '[REDACTED]';

const SECRET_PATTERNS: readonly RegExp[] = [
  // PEM private key blocks (RSA, EC, OPENSSH, plain PRIVATE KEY …), header to footer.
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  // OpenAI / Anthropic / OpenRouter style keys: sk-…, sk-proj-…, sk-ant-…, sk-or-v1-….
  /\bsk-(?:proj-|ant-[a-z0-9]+-|or-v1-)?[A-Za-z0-9_-]{20,}/g,
  // Stripe secret and restricted keys; the body may hold underscores (placeholder keys such as sk_live_DEMO_…).
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{16,}/g,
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

/**
 * A quoted literal (8+ chars, no whitespace or interpolation) assigned to a credential-named key:
 * `password = "…"`, `DB_PASSWORD: '…'`, `"api_key": "…"`. Only the value is replaced; the key stays readable.
 */
const CREDENTIAL_ASSIGNMENT =
  /\b([A-Za-z0-9_]*(?:password|passwd|secret|token|api[_-]?key)[A-Za-z0-9_]*["']?\s*[:=]\s*)(["'`])([^"'`\s${}]{8,})\2/gi;

/** Credential-named key, shared by the unquoted patterns below. */
const CREDENTIAL_KEY = String.raw`[A-Za-z0-9_]*(?:password|passwd|secret|token|api[_-]?key)[A-Za-z0-9_]*`;

/**
 * Unquoted values, one assignment per line (a diff marker `+`/`-` may lead):
 * - `.env` style `DB_PASSWORD=…` / `export API_KEY=…` (no spaces around `=`);
 * - YAML style `password: …`, where the value is the last token on the line.
 * The value has 8+ chars and holds no quote, `$`, bracket, comma or semicolon, so code such as
 * `password: z.string().min(8),`, `apiKey = process.env.API_KEY` and `token: ${{ secrets.TOKEN }}` is left alone.
 */
const UNQUOTED_ENV_ASSIGNMENT = new RegExp(
  String.raw`^([+\- ]?[ \t]*(?:export[ \t]+)?${CREDENTIAL_KEY}=)([^\s"'\`$#()[\]{},;]{8,})[ \t]*$`,
  'gim',
);
const UNQUOTED_YAML_ASSIGNMENT = new RegExp(
  String.raw`^([+\- ]?[ \t]*${CREDENTIAL_KEY}:[ \t]+)(?!process\.env\.)([^\s"'\`$#()[\]{},;]{8,})[ \t]*$`,
  'gim',
);

function redactString(text: string): string {
  const known = SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, REDACTED), text);
  return known
    .replace(CREDENTIAL_ASSIGNMENT, (_m, key: string, q: string) => `${key}${q}${REDACTED}${q}`)
    .replace(UNQUOTED_ENV_ASSIGNMENT, (_m, key: string) => `${key}${REDACTED}`)
    .replace(UNQUOTED_YAML_ASSIGNMENT, (_m, key: string) => `${key}${REDACTED}`);
}

/**
 * Returns a copy of `value` with every known credential in its strings (at any depth) replaced by REDACTED.
 * Object keys are redacted too: model output or a parsed config can use a credential as a property name.
 */
export function redactSecrets<T>(value: T): T {
  if (typeof value === 'string') return redactString(value) as T;
  if (Array.isArray(value)) return value.map((v) => redactSecrets(v)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [redactString(k), redactSecrets(v)])) as T;
  }
  return value;
}
