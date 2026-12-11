import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { OpenAIProvider } from '../src/adapters/llm/openai.js';
import { AnthropicProvider } from '../src/adapters/llm/anthropic.js';
import { MockLLMProvider } from '../src/adapters/mocks.js';

const Schema = z.object({ ok: z.boolean() });
const base = {
  model: 'm',
  schema: Schema,
  schemaName: 'Out',
  messages: [{ role: 'user' as const, content: 'hi' }],
  timeoutMs: 5_000,
};

function openai(create: ReturnType<typeof vi.fn>): OpenAIProvider {
  const p = new OpenAIProvider('k');
  (p as unknown as { client: unknown }).client = { chat: { completions: { create } } };
  return p;
}
function anthropic(create: ReturnType<typeof vi.fn>): AnthropicProvider {
  const p = new AnthropicProvider('k');
  (p as unknown as { client: unknown }).client = { messages: { create } };
  return p;
}
const okOpenAI = {
  choices: [{ message: { content: '{"ok":true}' } }],
  usage: { prompt_tokens: 1, completion_tokens: 1 },
};
const okAnthropic = {
  content: [{ type: 'text', text: '{"ok":true}' }],
  usage: { input_tokens: 1, output_tokens: 1 },
};

describe('AC-44: LLM adapters honour StructuredRequest.signal', () => {
  it('openai: passes the signal to the SDK request options', async () => {
    const create = vi.fn().mockResolvedValue(okOpenAI);
    const ac = new AbortController();
    await openai(create).completeStructured({ ...base, signal: ac.signal });
    expect(create.mock.calls[0]![1]).toEqual({ signal: ac.signal });
  });

  it('openai: already aborted signal -> no request is started', async () => {
    const create = vi.fn().mockResolvedValue(okOpenAI);
    const ac = new AbortController();
    ac.abort();
    await expect(openai(create).completeStructured({ ...base, signal: ac.signal })).rejects.toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('openai: 429 then abort -> exactly one request (abort is not retried)', async () => {
    const ac = new AbortController();
    const create = vi.fn().mockImplementation(async () => {
      ac.abort();
      throw Object.assign(new Error('rate'), { status: 429 });
    });
    await expect(openai(create).completeStructured({ ...base, signal: ac.signal })).rejects.toBeDefined();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('openai: maxRetries 0 and invalid output -> one request, no repair request', async () => {
    const create = vi
      .fn()
      .mockResolvedValue({ ...okOpenAI, choices: [{ message: { content: '{"nope":1}' } }] });
    await expect(openai(create).completeStructured({ ...base, maxRetries: 0 })).rejects.toBeDefined();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('anthropic: passes the signal and stops after 429 + abort', async () => {
    const ok = vi.fn().mockResolvedValue(okAnthropic);
    const ac = new AbortController();
    await anthropic(ok).completeStructured({ ...base, signal: ac.signal });
    expect(ok.mock.calls[0]![1]).toEqual({ signal: ac.signal });

    const ac2 = new AbortController();
    const create = vi.fn().mockImplementation(async () => {
      ac2.abort();
      throw Object.assign(new Error('rate'), { status: 429 });
    });
    await expect(anthropic(create).completeStructured({ ...base, signal: ac2.signal })).rejects.toBeDefined();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('mock: rejects when the signal aborts while the call is parked', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const mock = new MockLLMProvider('openai', { structured: { ok: true }, gate });
    const ac = new AbortController();
    const p = mock.completeStructured({ ...base, signal: ac.signal });
    ac.abort(new Error('deadline'));
    await expect(p).rejects.toThrow('deadline');
    release();
  });
});

describe('anthropic adapter: request shape accepted by Claude 5.x', () => {
  it('completeStructured uses structured outputs, no forced tool_choice and no temperature', async () => {
    const create = vi.fn().mockResolvedValue(okAnthropic);
    const out = await anthropic(create).completeStructured({ ...base, temperature: 0.3 });
    expect(out.data).toEqual({ ok: true });
    const body = create.mock.calls[0]![0] as Record<string, unknown>;
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('tool_choice');
    expect(body).not.toHaveProperty('tools');
    expect(body.output_config).toMatchObject({ format: { type: 'json_schema' } });
  });

  it('complete sends no temperature', async () => {
    const create = vi.fn().mockResolvedValue(okAnthropic);
    await anthropic(create).complete({ model: 'm', messages: base.messages, temperature: 0.7 });
    expect(create.mock.calls[0]![0]).not.toHaveProperty('temperature');
  });

  it('repair turn replays the invalid output as assistant text, never a tool_use without tool_result', async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({ ...okAnthropic, content: [{ type: 'text', text: '{"nope":1}' }] })
      .mockResolvedValueOnce(okAnthropic);
    const out = await anthropic(create).completeStructured({ ...base, maxRetries: 1 });
    expect(out.attempts).toBe(2);
    const second = create.mock.calls[1]![0] as { messages: Array<{ role: string; content: unknown }> };
    expect(second.messages.at(-2)).toEqual({ role: 'assistant', content: '{"nope":1}' });
    expect(second.messages.at(-1)!.role).toBe('user');
  });
});
