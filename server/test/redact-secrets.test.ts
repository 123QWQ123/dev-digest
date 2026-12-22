import { describe, expect, it } from 'vitest';
import { REDACTED, redactSecrets } from '../src/modules/reviews/redact.js';

// Fake credentials built at runtime so the source holds no secret-shaped literal.
const stripe = ['sk', 'live', 'a'.repeat(24)].join('_');
const github = 'ghp_' + 'b'.repeat(36);
const aws = 'AKIA' + 'C'.repeat(16);
const openai = 'sk-proj-' + 'd'.repeat(32);
const pem = ['-----BEGIN RSA PRIVATE KEY-----', 'MIIEow', 'abc', '-----END RSA PRIVATE KEY-----'].join('\n');

describe('redactSecrets (trace telemetry, PDF p.11 / p.35)', () => {
  it('replaces known credential formats inside a string', () => {
    const out = redactSecrets(`+const KEY = "${stripe}"; // ${github} ${aws} ${openai}`);
    // Expected: every credential is gone and the surrounding code text is kept.
    expect(out).toBe(`+const KEY = "${REDACTED}"; // ${REDACTED} ${REDACTED} ${REDACTED}`);
  });

  it('replaces a Stripe-prefixed key whose body contains underscores', () => {
    const placeholder = ['sk', 'live', 'DEMO', 'NOT', 'A', 'REAL', 'KEY', '51HxQ2eLkd9'].join('_');
    // Expected: the whole key is replaced, not only its alphanumeric head (seen in the L07 demo repo).
    expect(redactSecrets(`A payment API key (\`${placeholder}\`) is hardcoded`)).toBe(
      `A payment API key (\`${REDACTED}\`) is hardcoded`,
    );
  });

  it('replaces a whole private key block', () => {
    // Expected: the PEM block, headers and body, becomes one marker.
    expect(redactSecrets(`key:\n${pem}\nend`)).toBe(`key:\n${REDACTED}\nend`);
  });

  it('walks nested objects and arrays without changing other values', () => {
    const trace = {
      raw_output: `found ${stripe}`,
      stats: { tokens: 12, cost: 0.01, ok: true, none: null },
      log: [{ msg: `diff ${github}`, seq: 1 }],
    };
    // Expected: strings at any depth are redacted; numbers, booleans and null stay as they are.
    expect(redactSecrets(trace)).toEqual({
      raw_output: `found ${REDACTED}`,
      stats: { tokens: 12, cost: 0.01, ok: true, none: null },
      log: [{ msg: `diff ${REDACTED}`, seq: 1 }],
    });
  });

  it('redacts a credential used as an object key, keeping its value', () => {
    const trace = { usage: { [github]: { calls: 3 } }, note: 'ok' };
    // Expected: the key itself is replaced; the nested value and the other fields are untouched.
    expect(redactSecrets(trace)).toEqual({ usage: { [REDACTED]: { calls: 3 } }, note: 'ok' });
  });

  it('leaves text without credentials unchanged', () => {
    const text = 'sk-short and task_live_ notes, AKIA-like but lowercase akiaxxxxxxxxxxxxxxxx';
    // Expected: near-misses are not treated as secrets (no false positives on ordinary text).
    expect(redactSecrets(text)).toBe(text);
  });

  it('redacts a quoted literal assigned to a credential-named key, keeping the key', () => {
    const pw = 'hunter2' + 'x'.repeat(6);
    const text = [`password = "${pw}"`, `DB_PASSWORD: '${pw}'`, `"api_key": "${pw}"`].join('\n');
    // Expected: only the values are replaced, so the finding still says which setting leaked.
    expect(redactSecrets(text)).toBe(
      [`password = "${REDACTED}"`, `DB_PASSWORD: '${REDACTED}'`, `"api_key": "${REDACTED}"`].join('\n'),
    );
  });

  it('redacts unquoted .env and YAML credential values, keeping the key', () => {
    const pw = 'hunter2' + 'x'.repeat(6);
    const text = [
      `+DB_PASSWORD=${pw}`,
      `export API_KEY=${pw}`,
      `  api_key: ${pw}`,
      `-secret_token: ${pw}  `,
    ].join('\n');
    // Expected: each value becomes the marker; keys, diff markers and indentation stay readable.
    expect(redactSecrets(text)).toBe(
      [
        `+DB_PASSWORD=${REDACTED}`,
        `export API_KEY=${REDACTED}`,
        `  api_key: ${REDACTED}`,
        `-secret_token: ${REDACTED}`,
      ].join('\n'),
    );
  });

  it('leaves unquoted references and short values alone', () => {
    const text = [
      'DB_PASSWORD=',
      'API_TOKEN=short',
      'token: ${{ secrets.GITHUB_TOKEN }}',
      'apiKey: process.env.API_KEY',
      'password: z.string().min(8)',
      'tokens: 12',
      'secret = process.env.SECRET',
    ].join('\n');
    // Expected: empty and short values, CI expressions, env reads, code and numbers are not secrets.
    expect(redactSecrets(text)).toBe(text);
  });

  it('leaves credential-named code that is not a hardcoded value alone', () => {
    const text = [
      'const tokenCount = 12;',
      'password: z.string().min(8),',
      'secret = "short"',
      'const token = "${TOKEN_FROM_ENV}"',
      'apiKey = process.env.API_KEY',
    ].join('\n');
    // Expected: numbers, schemas, short strings, interpolation and env reads are not secrets.
    expect(redactSecrets(text)).toBe(text);
  });
});
