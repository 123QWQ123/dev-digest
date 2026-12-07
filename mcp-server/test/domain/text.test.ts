import { describe, expect, it } from 'vitest';
import { clip, sanitize, stripControl } from '../../src/domain/text.js';

describe('text', () => {
  it('stripControl removes ANSI and control chars but keeps newlines and tabs', () => {
    expect(stripControl('\u001b[31mred\u001b[0m\u0007 ok\n\tx\u0000\u007f')).toBe('red ok\n\tx');
    expect(stripControl('a\u001b]0;title\u0007b')).toBe('ab');
  });

  it('clip truncates with an ellipsis and leaves short text alone', () => {
    expect(clip('abc', 5)).toBe('abc');
    expect(clip('abcdef', 4)).toBe('abc…');
    expect(clip('abcdef', 4)).toHaveLength(4);
  });

  it('sanitize does both', () => {
    expect(sanitize('\u001b[1mabcdef', 4)).toBe('abc…');
  });
});
