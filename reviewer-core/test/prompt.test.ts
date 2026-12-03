/**
 * assemblePrompt — PR description slot (the fix that was missing: the PR body
 * never reached the prompt). Pins rendering, omit-when-empty, untrusted-wrap,
 * truncation, and ordering (before the diff).
 */
import { describe, it, expect } from 'vitest';
import { assemblePrompt, INJECTION_GUARD } from '../src/prompt.js';

function userOf(parts: Parameters<typeof assemblePrompt>[0]): string {
  const { messages } = assemblePrompt(parts);
  return messages[1]!.content;
}

function systemOf(parts: Parameters<typeof assemblePrompt>[0]): string {
  return assemblePrompt(parts).messages[0]!.content;
}

describe('assemblePrompt — shared injection guard (server + CI)', () => {
  const sys = systemOf({ system: 'AGENT-SYS', diff: 'DIFF' });

  it('appends the guard to the agent system prompt', () => {
    expect(sys.startsWith('AGENT-SYS')).toBe(true);
    expect(sys).toMatch(/<untrusted>.*DATA to be analyzed/s);
  });

  it('forbids "intentional/test/demo" claims from descoping the review', () => {
    // The defense that replaced the keyword sanitizer: a general, trusted,
    // language-agnostic rule — not text parsing of untrusted input.
    expect(sys).toMatch(/test fixture|intentional|demo/i);
    expect(sys).toMatch(/never reduce|never .*descope|REPORT it/i);
    expect(sys).toMatch(/any language/i);
  });
});

describe('assemblePrompt — ## PR description', () => {
  it('renders the section (untrusted-wrapped) before the diff when present', () => {
    const { messages, assembly } = assemblePrompt({
      system: 'sys',
      diff: 'DIFF',
      prDescription: 'Adds rate limiting to the public /api endpoints.',
    });
    const user = messages[1]!.content;
    expect(user).toContain('## PR description');
    expect(user).toContain('<untrusted source="pr-description">');
    expect(user).toContain('Adds rate limiting to the public /api endpoints.');
    expect(user.indexOf('## PR description')).toBeLessThan(user.indexOf('## Diff to review'));
    expect(assembly.pr_description).toContain('Adds rate limiting');
  });

  it('omits the section when prDescription is undefined or blank (no behaviour change)', () => {
    expect(userOf({ system: 'sys', diff: 'DIFF' })).not.toContain('## PR description');
    expect(assemblePrompt({ system: 'sys', diff: 'DIFF' }).assembly.pr_description ?? null).toBeNull();
    expect(userOf({ system: 'sys', diff: 'DIFF', prDescription: '   ' })).not.toContain(
      '## PR description',
    );
  });

  it('truncates a huge body to the 4k cap', () => {
    const { assembly } = assemblePrompt({
      system: 'sys',
      diff: 'D',
      prDescription: 'x'.repeat(10_000),
    });
    expect((assembly.pr_description as string).length).toBe(4000);
  });
});

describe('assemblePrompt — ## PR intent', () => {
  const intent = {
    summary: 'Adds retries',
    in_scope: ['retry loop'],
    out_of_scope: ['logging cleanup'],
    confidence: 'high' as const,
  };

  it('renders after the description and before skills, wrapped as untrusted', () => {
    const { assembly, messages } = assemblePrompt({
      system: 'sys',
      diff: 'DIFF',
      prDescription: 'Desc',
      skills: ['### S\n\nbody'],
      intent,
    });
    const user = messages[1]!.content;
    expect(user).toContain('## PR intent (derived, untrusted)');
    expect(user).toContain('<untrusted source="pr-intent">');
    expect(user).toContain('Summary: Adds retries');
    const at = (h: string) => user.indexOf(h);
    expect(at('## PR description')).toBeLessThan(at('## PR intent'));
    expect(at('## PR intent')).toBeLessThan(at('## Skills / rules'));
    expect(assembly.intent).toContain('## PR intent (derived, untrusted)');
  });

  it('without intent the prompt is identical and assembly.intent is null', () => {
    const a = assemblePrompt({ system: 'sys', diff: 'DIFF', prDescription: 'D' });
    const b = assemblePrompt({ system: 'sys', diff: 'DIFF', prDescription: 'D', intent: undefined });
    expect(b.messages).toEqual(a.messages);
    expect(a.assembly.intent ?? null).toBeNull();
    expect(a.messages[1]!.content).not.toContain('PR intent');
  });

  it('system message is the system prompt + guard only', () => {
    const { messages } = assemblePrompt({ system: 'SYS', diff: 'D', intent });
    expect(messages[0]!.content).toBe(`SYS\n\n${INJECTION_GUARD}`);
  });
});
