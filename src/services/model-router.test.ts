import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildGeminiThinkingConfig, callRoutedAI, resolveModelChain } from './model-router';
import { Provider } from '../types';

const geminiProvider: Provider = {
  id: 'gem-1',
  name: 'Google Gemini',
  kind: 'gemini-live',
  baseUrl: 'https://generativelanguage.googleapis.com',
  model: 'gemini-2.5-flash-native-audio-latest',
  reportModel: 'gemini-3.5-flash-lite',
  keys: ['AIzaSyTestKey1', 'AIzaSyTestKey2'],
  keyIndex: 0,
};

const groqProvider: Provider = {
  id: 'groq-1',
  name: 'Groq',
  kind: 'openai-chat',
  baseUrl: 'https://api.groq.com/openai/v1',
  model: 'llama-3.3-70b-versatile',
  reportModel: 'llama-3.3-70b-versatile',
  keys: ['gsk_test_key'],
  keyIndex: 0,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('model-router', () => {
  it('resolves deep chain starting with analytical models and falling back to flash', () => {
    const chain = resolveModelChain(geminiProvider, 'deep', 'AIzaSyTestKey1');
    expect(chain).toContain('gemini-4-hydrogen');
    expect(chain).toContain('gemini-3.8-flash');
    expect(chain).toContain('gemini-3.5-flash-lite');
    expect(chain.some((m) => m.includes('native-audio'))).toBe(false);
  });

  it('resolves fast chain starting with flash models only', () => {
    const chain = resolveModelChain(geminiProvider, 'fast', 'AIzaSyTestKey1');
    expect(chain[0]).toBe('gemini-3.5-flash-lite');
    expect(chain).not.toContain('gemini-4-hydrogen');
  });

  it('silently downgrades from deep (429/404) to fast fallback without crashing', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('gemini-4-hydrogen') || url.includes('gemini-3.8-flash')) {
        return new Response('rate limited', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'internal reasoning' },
                  { text: '{"ok":true}' },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await callRoutedAI({
      tier: 'deep',
      prompt: 'Analyze transcript',
      provider: { ...geminiProvider, reportModel: 'gemini-4-hydrogen' },
      expectJson: true,
    });

    expect(res.text).toBe('{"ok":true}');
    expect(res.modelUsed).toBe('gemini-3.6-flash');
    expect(res.tierUsed).toBe('fast');
  });

  it('falls back to secondary OpenAI-compatible provider (Groq) when Gemini keys all 429', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response('quota exceeded', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Groq fallback answer' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await callRoutedAI({
      tier: 'fast',
      prompt: 'Translate sentence',
      provider: geminiProvider,
      fallbackProviders: [groqProvider],
    });

    expect(res.text).toBe('Groq fallback answer');
    expect(res.providerId).toBe('groq-1');
  });

  it('builds safe thinkingConfig per Gemini model generation to avoid slow MEDIUM default', () => {
    expect(buildGeminiThinkingConfig('gemini-3.5-flash-lite', 'fast')).toEqual({
      thinkingLevel: 'MINIMAL',
    });
    expect(buildGeminiThinkingConfig('gemini-3.8-flash', 'fast')).toEqual({
      thinkingLevel: 'LOW',
    });
    expect(buildGeminiThinkingConfig('gemini-4-hydrogen', 'deep')).toEqual({
      thinkingLevel: 'LOW',
    });
    expect(buildGeminiThinkingConfig('gemini-2.5-flash-lite', 'fast')).toEqual({
      thinkingBudget: 0,
    });
  });
});
