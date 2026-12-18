import { CoachRole, Provider, SupportLevel } from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';
import { buildContextualSuggestions } from './level-support';

export interface CallAssistSuggestion {
  en: string;
  vi: string;
}

export interface CallAssistResult {
  viTranslation: string;
  suggestions: CallAssistSuggestion[];
  source: 'api' | 'cache' | 'fallback';
}

export interface FetchCallAssistOptions {
  aiText: string;
  role: CoachRole;
  supportLevel: SupportLevel;
  interests?: string[];
  provider?: Provider | null;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const FAST_GEMINI_ASSIST_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

const LOCAL_VI_FALLBACK_PATTERNS: [RegExp, string][] = [
  [/how are you|how's your day|how is it going/i, 'Hôm nay bạn thế nào? Mọi việc ổn chứ?'],
  [/tell me about yourself|introduce yourself/i, 'Hãy giới thiệu ngắn gọn về bản thân bạn nhé.'],
  [/what do you think|your opinion/i, 'Bạn nghĩ sao về điều này? Hãy chia sẻ quan điểm của bạn.'],
  [/great job|well done|nice answer|excellent/i, 'Tuyệt vời! Bạn vừa trả lời rất tốt và tự nhiên.'],
  [/can you give an example|for example/i, 'Bạn có thể đưa ra một ví dụ cụ thể không?'],
  [/what is your biggest challenge|difficult situation/i, 'Thử thách lớn nhất bạn từng gặp là gì và bạn đã xử lý ra sao?'],
  [/let's practice|ready to start|welcome/i, 'Chào mừng bạn! Mình cùng bắt đầu luyện nói nhé.'],
  [/what do you do|your job|your role|work/i, 'Công việc hiện tại của bạn là gì và bạn làm những mảng nào?'],
  [/hobby|hobbies|free time|weekend/i, 'Thời gian rảnh hoặc cuối tuần bạn thường thích làm gì?'],
];

const assistCache = new Map<string, CallAssistResult>();
const MAX_CACHE_ENTRIES = 60;

function cacheKey(aiText: string, role: CoachRole, level: SupportLevel): string {
  return `${level}|${role}|${aiText.trim().toLowerCase().slice(0, 220)}`;
}

function setAssistCache(key: string, value: CallAssistResult): void {
  if (assistCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = assistCache.keys().next().value;
    if (oldest) assistCache.delete(oldest);
  }
  assistCache.set(key, value);
}

export function clearCallAssistCache(): void {
  assistCache.clear();
}

export function getCallAssistCacheSize(): number {
  return assistCache.size;
}

function levelGuidance(level: SupportLevel): string {
  if (level === 'basic') {
    return 'CEFR A1-A2: very short, simple everyday English sentences (6-12 words each).';
  }
  if (level === 'intermediate') {
    return 'CEFR B1: natural conversational English sentences (10-16 words each) with clear connectors.';
  }
  return 'CEFR B2-C1: articulate, natural native-like replies (12-20 words each) with strong phrasing.';
}

export function buildFallbackCallAssist(
  aiText: string,
  role: CoachRole,
  supportLevel: SupportLevel,
  interests: string[] = [],
): CallAssistResult {
  const clean = (aiText || '').trim();
  let viTranslation = '';
  for (const [pattern, vi] of LOCAL_VI_FALLBACK_PATTERNS) {
    if (pattern.test(clean)) {
      viTranslation = vi;
      break;
    }
  }
  if (!viTranslation) {
    viTranslation = clean
      ? 'Gia sư vừa đặt câu hỏi tiếng Anh ở trên — hãy bám theo từ khóa chính hoặc chọn 1 gợi ý bên dưới để trả lời.'
      : '';
  }

  const suggestions = buildContextualSuggestions(clean, role, supportLevel, interests)
    .slice(0, 3)
    .map((card) => ({
      en: card.en,
      vi: card.vi,
    }));

  return {
    viTranslation,
    suggestions,
    source: 'fallback',
  };
}

/**
 * Safely parses JSON returned by Flash/Chat models into `{ viTranslation, suggestions }`.
 * Handles raw JSON, markdown ```json fences, and slightly malformed payloads.
 */
export function parseCallAssistResponse(
  rawText: string,
  fallback: CallAssistResult,
): CallAssistResult {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return fallback;

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  try {
    const parsed = JSON.parse(jsonSlice) as {
      viTranslation?: unknown;
      translation?: unknown;
      vi?: unknown;
      suggestions?: unknown;
    };

    const rawVi =
      typeof parsed.viTranslation === 'string'
        ? parsed.viTranslation
        : typeof parsed.translation === 'string'
          ? parsed.translation
          : typeof parsed.vi === 'string'
            ? parsed.vi
            : '';
    const viTranslation = rawVi.trim().replace(/^["']|["']$/g, '') || fallback.viTranslation;

    const parsedSuggestions: CallAssistSuggestion[] = [];
    if (Array.isArray(parsed.suggestions)) {
      for (const item of parsed.suggestions) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as { en?: unknown; vi?: unknown };
        const en = typeof obj.en === 'string' ? obj.en.trim() : '';
        const vi = typeof obj.vi === 'string' ? obj.vi.trim() : '';
        if (en.length >= 2) {
          parsedSuggestions.push({
            en,
            vi: vi || 'Gợi ý trả lời tự nhiên bằng tiếng Anh.',
          });
        }
        if (parsedSuggestions.length >= 3) break;
      }
    }

    return {
      viTranslation,
      suggestions: parsedSuggestions.length >= 2 ? parsedSuggestions : fallback.suggestions,
      source: 'api',
    };
  } catch {
    return fallback;
  }
}

function buildAssistPrompt(
  aiText: string,
  role: CoachRole,
  supportLevel: SupportLevel,
  interests: string[],
): string {
  const interestHint = interests.length > 0 ? ` Learner interests: ${interests.slice(0, 3).join(', ')}.` : '';
  return [
    'You are an ultra-fast Vietnamese sidecar assistant for an English speaking call.',
    `Coach role: ${role}. Target level: ${levelGuidance(supportLevel)}${interestHint}`,
    `Coach just said in English: "${aiText.trim()}"`,
    'Return ONLY valid compact JSON with this exact schema:',
    '{"viTranslation":"Natural Vietnamese translation of what the coach just said (1-2 concise sentences)","suggestions":[{"en":"Direct, natural English reply answering the coach","vi":"Natural Vietnamese meaning of this reply"}]}',
    'Provide exactly 3 diverse, realistic reply suggestions directly answering the coach.',
  ].join('\n');
}

function pickGeminiAssistModels(provider: Provider): string[] {
  const configured = (provider.reportModel || '').trim().replace(/^models\//, '');
  const list: string[] = [];
  if (configured && /flash/i.test(configured) && !/tts|native-audio|live/i.test(configured)) {
    list.push(configured);
  }
  for (const m of FAST_GEMINI_ASSIST_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

/**
 * Fetches both Vietnamese translation and 2-3 contextual bilingual reply suggestions
 * in a single fast JSON request, without blocking live voice audio.
 */
export async function fetchCallAssist(
  options: FetchCallAssistOptions,
): Promise<CallAssistResult> {
  const cleanText = (options.aiText || '').trim();
  const fallback = buildFallbackCallAssist(
    cleanText,
    options.role,
    options.supportLevel,
    options.interests || [],
  );

  if (!cleanText || cleanText.length < 3) {
    return fallback;
  }

  const key = cacheKey(cleanText, options.role, options.supportLevel);
  const cached = assistCache.get(key);
  if (cached) {
    return { ...cached, source: 'cache' };
  }

  const provider = options.provider;
  if (!provider || !provider.keys || provider.keys.length === 0) {
    return fallback;
  }

  const apiKey = cleanApiKey(
    provider.keys[Math.min(Math.max(provider.keyIndex || 0, 0), provider.keys.length - 1)] ||
      provider.keys[0],
  );
  if (!apiKey) {
    return fallback;
  }

  const prompt = buildAssistPrompt(
    cleanText,
    options.role,
    options.supportLevel,
    options.interests || [],
  );

  const timeoutMs = Math.max(1500, Math.min(8000, options.timeoutMs ?? 4500));
  const ctrl = new AbortController();
  const onExternalAbort = () => ctrl.abort();
  if (options.signal) {
    if (options.signal.aborted) return fallback;
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    if (provider.kind === 'gemini-live' || isGoogleApiKey(apiKey)) {
      const models = pickGeminiAssistModels(provider);
      const rawBase = normalizeBaseUrl(provider.baseUrl);
      const base =
        /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(rawBase)
          ? rawBase
          : 'https://generativelanguage.googleapis.com';

      const payload = JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
        },
      });

      for (const model of models) {
        if (ctrl.signal.aborted) return fallback;
        const url = /aiplatform\.googleapis\.com/i.test(base)
          ? `${base}/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
          : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: ctrl.signal,
        });

        if (res.status === 429 || res.status === 401 || res.status === 403) {
          return fallback;
        }
        if (!res.ok) continue;

        const json = await res.json();
        const text =
          json?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || '')
            .join('') || '';
        const parsed = parseCallAssistResponse(text, fallback);
        if (parsed.source === 'api') {
          setAssistCache(key, parsed);
        }
        return parsed;
      }
      return fallback;
    }

    // OpenAI-compatible provider (Groq, OpenRouter, OpenAI, etc.)
    const base = normalizeBaseUrl(provider.baseUrl || 'https://api.openai.com/v1');
    const model = provider.reportModel || provider.model || 'gpt-4o-mini';
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 320,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: ctrl.signal,
    });

    if (!res.ok) return fallback;
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content || '';
    const parsed = parseCallAssistResponse(text, fallback);
    if (parsed.source === 'api') {
      setAssistCache(key, parsed);
    }
    return parsed;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
