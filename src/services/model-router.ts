import { Provider } from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';

export type ModelTier = 'fast' | 'deep';

export interface RoutedPromptOptions {
  tier: ModelTier;
  prompt: string;
  systemInstruction?: string;
  provider?: Provider | null;
  fallbackProviders?: Provider[];
  expectJson?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RoutedPromptResult {
  text: string;
  modelUsed: string;
  providerId: string;
  tierUsed: ModelTier;
  usedKeyIndex: number;
}

const GEMINI_FAST_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash-lite',
];

const GEMINI_DEEP_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
];

function isAudioOnlyModel(model: string): boolean {
  return /native-audio|live|tts|whisper/i.test(model);
}

export function isGeminiProvider(provider: Provider, apiKey: string): boolean {
  return (
    provider.kind === 'gemini-live' ||
    /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(provider.baseUrl || '') ||
    isGoogleApiKey(apiKey)
  );
}

/**
 * Returns the optimal REST `thinkingConfig` for a given Gemini model and tier.
 * Gemini 3.x/4.x default to MEDIUM thinking which causes >6s latency on mobile;
 * setting MINIMAL/LOW makes sidecar translation & suggestions return in ~0.8-1.5s.
 */
export function buildGeminiThinkingConfig(
  model: string,
  tier: ModelTier,
): Record<string, unknown> | undefined {
  const m = model.toLowerCase();
  if (/^gemini-(3|4)/i.test(m)) {
    if (tier === 'fast') {
      // Gemini 3.8 Flash and Gemini 4 do not support MINIMAL; use LOW there
      if (/gemini-3\.8|gemini-4/i.test(m)) {
        return { thinkingLevel: 'LOW' };
      }
      return { thinkingLevel: 'MINIMAL' };
    }
    return { thinkingLevel: 'LOW' };
  }
  if (/^gemini-2\.5/i.test(m)) {
    return tier === 'fast' ? { thinkingBudget: 0 } : { thinkingBudget: 1024 };
  }
  return undefined;
}

/**
 * Returns the ordered list of models to try for a provider & tier.
 * Guarantees graceful downgrade from `deep` -> `fast` on Free Tier 429/404.
 */
export function resolveModelChain(provider: Provider, tier: ModelTier, apiKey = ''): string[] {
  const configured = (provider.reportModel || provider.model || '').trim().replace(/^models\//, '');
  const chain: string[] = [];

  if (isGeminiProvider(provider, apiKey)) {
    const isRetired = /^gemini-(2\.0|2\.5-flash$|2\.5-pro$)/i.test(configured);
    if (configured && !isRetired && !isAudioOnlyModel(configured)) {
      if (tier === 'deep' || /flash/i.test(configured)) {
        chain.push(configured);
      }
    }
    const defaults = tier === 'deep' ? GEMINI_DEEP_CHAIN : GEMINI_FAST_CHAIN;
    for (const m of defaults) {
      if (!chain.includes(m)) chain.push(m);
    }
    return chain;
  }

  // OpenAI-compatible providers (Groq, OpenRouter, Cerebras, OpenAI, etc.)
  if (configured && !isAudioOnlyModel(configured)) {
    chain.push(configured);
  } else if (provider.model && !isAudioOnlyModel(provider.model)) {
    chain.push(provider.model);
  }

  // Smart fallback for Groq rate limits on 70b -> 8b-instant
  if (/api\.groq\.com/i.test(provider.baseUrl || '')) {
    if (tier === 'deep' && !chain.includes('llama-3.3-70b-versatile')) {
      chain.unshift('llama-3.3-70b-versatile');
    }
    if (!chain.includes('llama-3.1-8b-instant')) {
      chain.push('llama-3.1-8b-instant');
    }
  }

  if (chain.length === 0) {
    chain.push('gpt-4o-mini');
  }
  return chain;
}

function classifyTierUsed(model: string, requested: ModelTier): ModelTier {
  if (requested === 'fast') return 'fast';
  if (/hydrogen|neon|argon|carbon|pro|3\.8|70b|120b|gpt-4o(?!-mini)|deepseek/i.test(model)) return 'deep';
  return 'fast';
}

function isRetryableStatus(status: number): boolean {
  return (
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

async function callGeminiModel(
  baseUrl: string,
  model: string,
  apiKey: string,
  options: RoutedPromptOptions,
  signal: AbortSignal,
): Promise<{ text: string; status: number }> {
  const cleanKey = cleanApiKey(apiKey);
  const rawBase = normalizeBaseUrl(baseUrl);
  const base = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(rawBase)
    ? rawBase
    : 'https://generativelanguage.googleapis.com';

  const thinkingConfig = buildGeminiThinkingConfig(model, options.tier);
  const bodyObj: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: options.prompt }] }],
    generationConfig: {
      temperature: options.temperature ?? (options.tier === 'deep' ? 0.25 : 0.35),
      ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
      ...(options.expectJson ? { responseMimeType: 'application/json' } : {}),
      ...(thinkingConfig ? { thinkingConfig } : {}),
    },
  };

  if (options.systemInstruction?.trim()) {
    bodyObj.systemInstruction = {
      parts: [{ text: options.systemInstruction.trim() }],
    };
  }

  const payload = JSON.stringify(bodyObj);
  const endpoint = /aiplatform\.googleapis\.com/i.test(base)
    ? `${base}/v1beta1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`
    : `${base}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    signal,
  });

  // Support AQ.* Vertex Express keys if standard AI Studio endpoint rejects
  if (
    !res.ok &&
    (res.status === 401 || res.status === 403) &&
    /^AQ\./i.test(cleanKey) &&
    !/aiplatform\.googleapis\.com/i.test(base)
  ) {
    const vRes = await fetch(
      `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal,
      },
    );
    if (vRes.ok) res = vRes;
  }

  if (!res.ok) {
    return { text: '', status: res.status };
  }

  const data = await res.json();
  const text = (
    data?.candidates?.[0]?.content?.parts
      ?.filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
      .map((p: { text?: string }) => p.text || '')
      .join('') || ''
  ).trim();

  return { text, status: 200 };
}

async function callOpenAICompatibleModel(
  baseUrl: string,
  model: string,
  apiKey: string,
  options: RoutedPromptOptions,
  signal: AbortSignal,
): Promise<{ text: string; status: number }> {
  const cleanKey = cleanApiKey(apiKey);
  const base = normalizeBaseUrl(baseUrl) || 'https://api.openai.com/v1';

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (options.systemInstruction?.trim()) {
    messages.push({ role: 'system', content: options.systemInstruction.trim() });
  } else if (options.expectJson) {
    messages.push({ role: 'system', content: 'Respond with valid JSON only.' });
  }
  messages.push({ role: 'user', content: options.prompt });

  const bodyObj: Record<string, unknown> = {
    model,
    temperature: options.temperature ?? (options.tier === 'deep' ? 0.25 : 0.35),
    messages,
    ...(options.maxOutputTokens ? { max_tokens: options.maxOutputTokens } : {}),
  };

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify(bodyObj),
    signal,
  });

  if (!res.ok) {
    return { text: '', status: res.status };
  }

  const data = await res.json();
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  return { text, status: 200 };
}

/**
 * 2-Tier AI Router (`fast` vs `deep`) with automatic key rotation,
 * model-chain downgrade (Pro -> Flash -> Flash-Lite), and cross-provider fallback.
 */
export async function callRoutedAI(options: RoutedPromptOptions): Promise<RoutedPromptResult> {
  const candidates: Provider[] = [];
  const seen = new Set<string>();
  const addCandidate = (p?: Provider | null) => {
    if (!p || !p.keys || p.keys.length === 0 || seen.has(p.id)) return;
    seen.add(p.id);
    candidates.push(p);
  };

  addCandidate(options.provider);
  for (const fb of options.fallbackProviders || []) {
    addCandidate(fb);
  }

  if (candidates.length === 0) {
    throw new Error('No AI provider with API keys configured.');
  }

  const timeoutMs = options.timeoutMs ?? (options.tier === 'deep' ? 38000 : 14000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onExternalAbort = () => ctrl.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      throw new Error('Request aborted.');
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let lastError = 'All AI providers and models failed.';

  try {
    for (const provider of candidates) {
      const totalKeys = provider.keys.length;
      const startKeyIdx = Math.max(0, Math.min(provider.keyIndex || 0, totalKeys - 1));

      for (let keyOffset = 0; keyOffset < totalKeys; keyOffset++) {
        const keyIndex = (startKeyIdx + keyOffset) % totalKeys;
        const apiKey = cleanApiKey(provider.keys[keyIndex] || '');
        if (!apiKey) continue;

        const isGemini = isGeminiProvider(provider, apiKey);
        const models = resolveModelChain(provider, options.tier, apiKey);

        for (const model of models) {
          if (ctrl.signal.aborted) {
            throw new Error('Request aborted or timed out.');
          }
          try {
            const res = isGemini
              ? await callGeminiModel(provider.baseUrl, model, apiKey, options, ctrl.signal)
              : await callOpenAICompatibleModel(provider.baseUrl, model, apiKey, options, ctrl.signal);

            if (res.status === 200 && res.text) {
              return {
                text: res.text,
                modelUsed: model,
                providerId: provider.id,
                tierUsed: classifyTierUsed(model, options.tier),
                usedKeyIndex: keyIndex,
              };
            }

            lastError = `${provider.name} (${model}) returned HTTP ${res.status}`;
            // On 401/403 (bad key), break out of model loop to try next key immediately
            if (res.status === 401 || res.status === 403) {
              break;
            }
            // On 429/404/5xx, continue to next fallback model in chain
            if (!isRetryableStatus(res.status)) {
              break;
            }
          } catch (err) {
            if (ctrl.signal.aborted) {
              throw new Error('Request timed out.');
            }
            lastError = err instanceof Error ? err.message : String(err);
          }
        }
      }
    }

    throw new Error(lastError);
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
