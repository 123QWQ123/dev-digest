import { describe, it, expect } from 'vitest';
import { formatRunDuration } from '../src/platform/duration.js';

describe('formatRunDuration', () => {
  const start = new Date('2026-01-01T00:00:00Z');

  it('formats a finished run', () => {
    expect(formatRunDuration(start, new Date('2026-01-01T00:01:12Z'))).toBe('1m 12s');
  });

  it('formats hours', () => {
    expect(formatRunDuration(start, new Date('2026-01-01T02:00:05Z'))).toBe('2h 5s');
  });
});
