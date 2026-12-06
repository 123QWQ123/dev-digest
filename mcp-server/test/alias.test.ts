import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Agent } from '@devdigest/shared';

describe('@devdigest/shared alias', () => {
  it('resolves the shared contracts', () => {
    expect(typeof Agent.safeParse).toBe('function');
    expect(Agent.shape).toHaveProperty('id');
  });

  it('uses the same zod instance as this package', () => {
    // If shared resolved a second zod (e.g. server/node_modules/zod), these would be false.
    expect(Agent instanceof z.ZodObject).toBe(true);
    expect(Agent.constructor === z.ZodObject).toBe(true);
  });
});
