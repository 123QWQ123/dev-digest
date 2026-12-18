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

  it('leaves text without credentials unchanged', () => {
    const text = 'sk-short and task_live_ notes, AKIA-like but lowercase akiaxxxxxxxxxxxxxxxx';
    // Expected: near-misses are not treated as secrets (no false positives on ordinary text).
    expect(redactSecrets(text)).toBe(text);
  });
});
