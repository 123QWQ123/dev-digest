import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { OpenRouterProvider, acceptsTemperature, DEFAULT_MAX_TOKENS } from '../src/llm/openrouter.js';

const Out = z.object({ ok: z.boolean() });

type CreateFn = (body: Record<string, unknown>) => Promise<unknown>;

/** Replace the OpenAI SDK call with a recorder; returns the request bodies it saw. */
function stubCreate(p: OpenRouterProvider): { bodies: Record<string, unknown>[] } {
  const bodies: Record<string, unknown>[] = [];
  const create: CreateFn = async (body) => {
    bodies.push(body);
    return {
      choices: [{ message: { content: '{"ok":true}' } }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    };
  };
  const client = (p as unknown as { client: { chat: { completions: { create: CreateFn } } } }).client;
  client.chat.completions.create = create;
  return { bodies };
}

const base = { model: 'm', schema: Out, schemaName: 'Out', messages: [{ role: 'user' as const, content: 'hi' }] };

describe('OpenRouterProvider.completeStructured requireParameters', () => {
  it('sends provider.require_parameters only when the flag is set', async () => {
    const p = new OpenRouterProvider('k');
    const { bodies } = stubCreate(p);
    await p.completeStructured({ ...base, requireParameters: true });
    await p.completeStructured(base);
    expect(bodies[0]?.provider).toEqual({ require_parameters: true });
    expect(bodies[1]).not.toHaveProperty('provider');
  });

  it('ignores the flag for non-openrouter ids', async () => {
    const p = new OpenRouterProvider('k', { id: 'openai' });
    const { bodies } = stubCreate(p);
    await p.completeStructured({ ...base, requireParameters: true });
    expect(bodies[0]).not.toHaveProperty('provider');
  });
});

describe('OpenRouterProvider.completeStructured signal', () => {
  it('AC-44: passes signal and per-request timeout as request options', async () => {
    const p = new OpenRouterProvider('k');
    const seen: unknown[] = [];
    const client = (p as unknown as { client: { chat: { completions: { create: (b: unknown, o: unknown) => Promise<unknown> } } } }).client;
    client.chat.completions.create = async (_b, o) => {
      seen.push(o);
      return { choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
    };
    const ac = new AbortController();
    await p.completeStructured({ ...base, signal: ac.signal, timeoutMs: 1234 });
    expect(seen[0]).toEqual({ signal: ac.signal, timeout: 1234 });
  });

  it('AC-44: an aborted signal rejects before any request', async () => {
    const p = new OpenRouterProvider('k');
    const { bodies } = stubCreate(p);
    const ac = new AbortController();
    ac.abort();
    await expect(p.completeStructured({ ...base, signal: ac.signal })).rejects.toBeDefined();
    expect(bodies).toHaveLength(0);
  });

  it('AC-44: abort during an invalid first answer starts no schema-repair request', async () => {
    const p = new OpenRouterProvider('k');
    const ac = new AbortController();
    let calls = 0;
    const client = (p as unknown as { client: { chat: { completions: { create: CreateFn } } } }).client;
    client.chat.completions.create = async () => {
      calls++;
      ac.abort();
      return { choices: [{ message: { content: 'not json' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
    };
    await expect(p.completeStructured({ ...base, signal: ac.signal, maxRetries: 2 })).rejects.toBeDefined();
    expect(calls).toBe(1);
  });
});

describe('OpenRouterProvider.completeStructured temperature (Claude 4.7+ rejects it)', () => {
  it.each([
    ['anthropic/claude-sonnet-5.5', false],
    ['anthropic/claude-opus-4.7', false],
    ['anthropic/claude-haiku-5.5', false],
    ['anthropic/claude-fable-5.2', false],
    ['anthropic/claude-sonnet-4.6', true],
    ['anthropic/claude-haiku-4.5', true],
    ['deepseek/deepseek-v4-flash', true],
  ])('%s → temperature sent: %s', async (model, sent) => {
    const p = new OpenRouterProvider('k');
    const { bodies } = stubCreate(p);
    await p.completeStructured({ ...base, model, temperature: 0.2, requireParameters: true });
    if (sent) expect(bodies[0]?.temperature).toBe(0.2);
    else expect(bodies[0]).not.toHaveProperty('temperature');
  });

  it('acceptsTemperature: only Anthropic Claude 4.7 and later are excluded', () => {
    expect(acceptsTemperature('anthropic/claude-opus-5')).toBe(false);
    expect(acceptsTemperature('anthropic/claude-opus-4.6')).toBe(true);
    expect(acceptsTemperature('anthropic/claude-3.7-sonnet')).toBe(true);
    expect(acceptsTemperature('openai/gpt-4.1')).toBe(true);
  });
});

describe('OpenRouterProvider.completeStructured max_tokens', () => {
  it('sends a default cap when the request sets none (OpenRouter would reserve credits for the model max)', async () => {
    const p = new OpenRouterProvider('k');
    const { bodies } = stubCreate(p);
    await p.completeStructured(base);
    expect(bodies[0]?.max_tokens).toBe(DEFAULT_MAX_TOKENS);
    expect(DEFAULT_MAX_TOKENS).toBe(16_000);
  });

  it('keeps an explicit maxTokens', async () => {
    const p = new OpenRouterProvider('k');
    const { bodies } = stubCreate(p);
    await p.completeStructured({ ...base, maxTokens: 2_000 });
    expect(bodies[0]?.max_tokens).toBe(2_000);
  });
});
