import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { OpenRouterProvider } from '../src/llm/openrouter.js';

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
