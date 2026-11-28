import { describe, it, expect, vi, afterEach } from 'vitest';
import { OpenRouterProvider, isBatchOnly, isNonTextOutput } from '../src/llm/openrouter.js';

afterEach(() => vi.unstubAllGlobals());

describe('OpenRouterProvider.listModels', () => {
  it('drops :batch-only variants (unusable via chat/completions)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [
              { id: 'anthropic/claude-haiku-5.5', pricing: { prompt: '0.0000001', completion: '0.0000005' } },
              { id: 'anthropic/claude-haiku-5.5:batch', pricing: { prompt: '0.00000005', completion: '0.00000025' } },
              { id: 'deepseek/deepseek-v4-flash:free', pricing: { prompt: '0', completion: '0' } },
            ],
          }),
        ),
      ),
    );
    const ids = (await new OpenRouterProvider('k').listModels()).map((m) => m.id);
    expect(ids).toEqual(['deepseek/deepseek-v4-flash:free', 'anthropic/claude-haiku-5.5']);
  });

  it('isBatchOnly matches only the :batch suffix', () => {
    expect(isBatchOnly('openai/gpt-5.6-luna:batch')).toBe(true);
    expect(isBatchOnly('openai/gpt-5.6-luna')).toBe(false);
    expect(isBatchOnly('x/batch-model')).toBe(false);
  });

  it('drops models that generate audio/image/video, keeps text-only, routers and unknown', async () => {
    const text = { output_modalities: ['text'] };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [
              { id: 'google/lyria-3-pro-preview', pricing: { prompt: '0', completion: '0' }, architecture: { output_modalities: ['text', 'audio'] } },
              { id: 'openai/gpt-5-image', pricing: { prompt: '0.00001', completion: '0.00001' }, architecture: { output_modalities: ['image', 'text'] } },
              { id: 'nvidia/nemotron-3.5-lightning:free', pricing: { prompt: '0', completion: '0' }, architecture: text },
              { id: 'openrouter/auto-code', pricing: { prompt: '-1', completion: '-1' }, architecture: { output_modalities: ['text', 'image'] } },
              { id: 'acme/no-arch', pricing: { prompt: '0.000001', completion: '0.000001' } },
            ],
          }),
        ),
      ),
    );
    const ids = (await new OpenRouterProvider('k').listModels()).map((m) => m.id);
    expect(ids).toEqual(['nvidia/nemotron-3.5-lightning:free', 'acme/no-arch', 'openrouter/auto-code']);
  });

  it('isNonTextOutput flags any non-text output modality', () => {
    expect(isNonTextOutput('google/lyria-3-clip-preview', ['text', 'audio'])).toBe(true);
    expect(isNonTextOutput('google/gemini-omni-1.2-flash', ['text', 'video'])).toBe(true);
    expect(isNonTextOutput('deepseek/deepseek-v4-flash', ['text'])).toBe(false);
    expect(isNonTextOutput('openrouter/auto', ['text', 'image'])).toBe(false);
    expect(isNonTextOutput('acme/x', undefined)).toBe(false);
  });
});
