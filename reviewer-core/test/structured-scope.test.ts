import { describe, it, expect } from 'vitest';
import { Review } from '@devdigest/shared';
import { IntentResult, parseWithRepair, toJsonSchema } from '../src/index.js';

type Obj = { properties?: Record<string, unknown>; required?: string[]; items?: Obj };

describe('strict json_schema shape for scope', () => {
  const schema = toJsonSchema(Review, 'Review').schema as Obj;
  const finding = (schema.properties?.findings as Obj).items as Obj;

  it('lists scope as required with anyOf [enum, null]', () => {
    expect(finding.required).toContain('scope');
    expect(finding.properties?.scope).toMatchObject({
      anyOf: [{ type: 'string', enum: ['in', 'out'] }, { type: 'null' }],
    });
  });

  it('intent schema requires every field', () => {
    const s = toJsonSchema(IntentResult, 'Intent').schema as Obj;
    expect(s.required).toEqual(['summary', 'in_scope', 'out_of_scope', 'confidence', 'confidence_note']);
  });
});

describe('Finding.scope parsing is tolerant', () => {
  const base = {
    id: 'f1', severity: 'WARNING', category: 'bug', title: 't', file: 'a.ts',
    start_line: 1, end_line: 1, rationale: 'r', confidence: 0.5,
  };
  const wrap = (f: object) => JSON.stringify({ verdict: 'comment', summary: 's', score: 80, findings: [f] });

  it.each([
    ['missing', base],
    ['invalid', { ...base, scope: 'maybe' }],
    ['null', { ...base, scope: null }],
  ])('%s scope -> null, finding kept', (_n, f) => {
    const r = parseWithRepair(Review, wrap(f));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.findings[0]?.scope).toBeNull();
  });

  it('keeps a valid scope', () => {
    const r = parseWithRepair(Review, wrap({ ...base, scope: 'out' }));
    expect(r.ok && r.data.findings[0]?.scope).toBe('out');
  });
});
