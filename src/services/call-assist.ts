import { CoachRole, Provider, SupportLevel } from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';
import { sanitizeAiText } from '../utils/transcript-sanitizer';
import { buildGeminiThinkingConfig, callRoutedAI } from './model-router';

export interface CallAssistSuggestion {
  en: string;
  vi: string;
  starter: string;
}

export interface CallAssistVocabItem {
  word: string;
  phonetic: string;
  viMeaning: string;
  level: 'A2' | 'B1' | 'B2' | 'C1';
  example?: string;
}

export interface CallAssistWordUpgrade {
  original: string;
  better: string;
  viExplain: string;
}

export interface CallAssistResult {
  viTranslation: string;
  suggestions: CallAssistSuggestion[];
  vocabToUse: CallAssistVocabItem[];
  wordUpgrade: CallAssistWordUpgrade | null;
  source: 'api' | 'cache' | 'error';
  error?: string;
}

export interface FetchCallAssistOptions {
  aiMessage: string;
  userLastMessage?: string;
  role: CoachRole;
  supportLevel: SupportLevel;
  interests?: string[];
  provider?: Provider | null;
  fallbackProviders?: Provider[];
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface WordLookupResult {
  word: string;
  phonetic: string;
  viMeaning: string;
  level?: string;
  example?: string;
  source: 'api' | 'cache' | 'error';
  error?: string;
}

const FAST_GEMINI_ASSIST_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash-lite',
];

const assistCache = new Map<string, CallAssistResult>();
const wordLookupCache = new Map<string, WordLookupResult>();
const MAX_CACHE_ENTRIES = 80;

function cacheKey(
  aiMessage: string,
  userLastMessage: string,
  role: CoachRole,
  level: SupportLevel,
): string {
  return `${level}|${role}|${aiMessage.trim().toLowerCase().slice(0, 220)}|${userLastMessage.trim().toLowerCase().slice(0, 120)}`;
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
  wordLookupCache.clear();
}

export function getCallAssistCacheSize(): number {
  return assistCache.size;
}

function levelLabel(level: SupportLevel): string {
  if (level === 'basic') return 'A1-A2';
  if (level === 'intermediate') return 'B1';
  return 'B2-C1';
}

function levelGuidance(level: SupportLevel): string {
  if (level === 'basic') {
    return 'CEFR A1-A2: short, clear everyday English replies (6-13 words each, max 18 words).';
  }
  if (level === 'intermediate') {
    return 'CEFR B1: natural conversational English replies (8-16 words each, max 18 words).';
  }
  return 'CEFR B2-C1: articulate, native-like replies (10-18 words each, strictly max 18 words).';
}

function normalizeCefrBadge(raw: unknown): 'A2' | 'B1' | 'B2' | 'C1' {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'A2' || s === 'A1') return 'A2';
  if (s === 'B1') return 'B1';
  if (s === 'C1' || s === 'C2') return 'C1';
  return 'B2';
}

function makeErrorResult(error: string): CallAssistResult {
  return {
    viTranslation: '',
    suggestions: [],
    vocabToUse: [],
    wordUpgrade: null,
    source: 'error',
    error,
  };
}

/**
 * Safely parses JSON returned by Flash/Chat models into the 4-field CallAssistResult.
 * NEVER fabricates hardcoded off-topic suggestions or fake Vietnamese translations.
 */
export function parseCallAssistResponse(rawText: string): CallAssistResult {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return makeErrorResult('Không nhận được dữ liệu phản hồi từ AI.');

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
      vocabToUse?: unknown;
      wordUpgrade?: unknown;
    };

    const rawVi =
      typeof parsed.viTranslation === 'string'
        ? parsed.viTranslation
        : typeof parsed.translation === 'string'
          ? parsed.translation
          : typeof parsed.vi === 'string'
            ? parsed.vi
            : '';
    const viTranslation = sanitizeAiText(rawVi).replace(/^["']|["']$/g, '').trim();

    const suggestions: CallAssistSuggestion[] = [];
    if (Array.isArray(parsed.suggestions)) {
      for (const item of parsed.suggestions) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as { en?: unknown; vi?: unknown; starter?: unknown };
        const en = typeof obj.en === 'string' ? sanitizeAiText(obj.en) : '';
        const vi = typeof obj.vi === 'string' ? obj.vi.trim() : '';
        const starter =
          typeof obj.starter === 'string' && obj.starter.trim()
            ? obj.starter.trim()
            : en.split(/\s+/).slice(0, 3).join(' ');
        if (en.length >= 2) {
          suggestions.push({ en, vi, starter });
        }
        if (suggestions.length >= 2) break;
      }
    }

    const vocabToUse: CallAssistVocabItem[] = [];
    if (Array.isArray(parsed.vocabToUse)) {
      for (const item of parsed.vocabToUse) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as {
          word?: unknown;
          phonetic?: unknown;
          viMeaning?: unknown;
          level?: unknown;
          example?: unknown;
        };
        const word = typeof obj.word === 'string' ? obj.word.trim() : '';
        const phonetic = typeof obj.phonetic === 'string' ? obj.phonetic.trim() : '';
        const viMeaning = typeof obj.viMeaning === 'string' ? obj.viMeaning.trim() : '';
        const example = typeof obj.example === 'string' ? obj.example.trim() : undefined;
        if (word && viMeaning) {
          vocabToUse.push({
            word,
            phonetic,
            viMeaning,
            level: normalizeCefrBadge(obj.level),
            ...(example ? { example } : {}),
          });
        }
        if (vocabToUse.length >= 3) break;
      }
    }

    let wordUpgrade: CallAssistWordUpgrade | null = null;
    if (parsed.wordUpgrade && typeof parsed.wordUpgrade === 'object') {
      const wu = parsed.wordUpgrade as {
        original?: unknown;
        better?: unknown;
        viExplain?: unknown;
      };
      const original = typeof wu.original === 'string' ? wu.original.trim() : '';
      const better = typeof wu.better === 'string' ? wu.better.trim() : '';
      const viExplain = typeof wu.viExplain === 'string' ? wu.viExplain.trim() : '';
      if (original && better && original.toLowerCase() !== better.toLowerCase()) {
        wordUpgrade = { original, better, viExplain };
      }
    }

    if (!viTranslation && suggestions.length === 0) {
      return makeErrorResult('Phản hồi từ AI không có nội dung dịch hoặc gợi ý hợp lệ.');
    }

    return {
      viTranslation,
      suggestions,
      vocabToUse,
      wordUpgrade,
      source: 'api',
    };
  } catch {
    return makeErrorResult('Không thể đọc dữ liệu JSON dịch & gợi ý.');
  }
}

function buildAssistPrompt(
  aiMessage: string,
  userLastMessage: string,
  role: CoachRole,
  supportLevel: SupportLevel,
  interests: string[],
): string {
  const interestHint =
    interests.length > 0 ? ` Learner interests: ${interests.slice(0, 3).join(', ')}.` : '';
  const userTurnLine = userLastMessage
    ? `Learner's previous utterance: "${userLastMessage}"`
    : 'Learner has not spoken yet (opening turn).';

  return [
    'You are an ultra-fast Vietnamese sidecar assistant for a live English speaking call.',
    `Coach role: ${role}. Learner CEFR level: ${levelLabel(supportLevel)} (${levelGuidance(supportLevel)})${interestHint}`,
    userTurnLine,
    `AI Coach just said (aiMessage): "${aiMessage}"`,
    'Return ONLY valid compact JSON with this EXACT 4-field schema:',
    '{',
    '  "viTranslation": "Natural, accurate Vietnamese translation of aiMessage (100% faithful, concise)",',
    '  "suggestions": [',
    '    {"en": "Direct, practical English reply answering aiMessage (MAX 18 words)", "vi": "Natural Vietnamese meaning", "starter": "First 2-4 words"},',
    '    {"en": "Second distinct, natural English reply answering aiMessage (MAX 18 words)", "vi": "Natural Vietnamese meaning", "starter": "First 2-4 words"}',
    '  ],',
    '  "vocabToUse": [',
    '    {"word": "useful word/phrase for answering aiMessage", "phonetic": "/IPA/", "viMeaning": "short Vietnamese meaning", "level": "B1", "example": "Short example sentence"}',
    '  ],',
    '  "wordUpgrade": null or {"original": "exact wrong or too-basic phrase from learner previous utterance", "better": "more natural/accurate phrasing", "viExplain": "1 concise Vietnamese explanation"}',
    '}',
    'Rules:',
    '- Strictly 2 suggestions, each <= 18 words, directly answering aiMessage and continuing the learner story.',
    '- Provide 2-3 high-value vocabToUse items relevant to answering aiMessage.',
    '- Only populate wordUpgrade if learner previous utterance actually has a clear word choice error (e.g., "repair for my exam" -> "prepare for my exam") or overly basic phrasing; otherwise set wordUpgrade to null.',
    '- Output pure JSON only, no markdown fences or extra commentary.',
  ].join('\n');
}

function pickGeminiAssistModels(provider: Provider): string[] {
  const configured = (provider.reportModel || '').trim().replace(/^models\//, '');
  const list: string[] = [];
  const isRetired = /^gemini-(2\.0|2\.5-flash$)/i.test(configured);
  if (
    configured &&
    !isRetired &&
    /flash/i.test(configured) &&
    !/tts|native-audio|live/i.test(configured)
  ) {
    list.push(configured);
  }
  for (const m of FAST_GEMINI_ASSIST_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

async function callGeminiAssist(
  provider: Provider,
  apiKey: string,
  prompt: string,
  signal: AbortSignal,
): Promise<{ text: string; status: number; error?: string }> {
  const models = pickGeminiAssistModels(provider);
  const rawBase = normalizeBaseUrl(provider.baseUrl);
  const base =
    /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(rawBase)
      ? rawBase
      : 'https://generativelanguage.googleapis.com';

  let lastStatus = 500;
  let lastError = 'Không kết nối được Gemini.';

  for (const model of models) {
    if (signal.aborted) return { text: '', status: 0, error: 'Đã hủy yêu cầu.' };
    const thinkingConfig = buildGeminiThinkingConfig(model, 'fast');
    const payload = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        ...(thinkingConfig ? { thinkingConfig } : {}),
      },
    });
    const url = /aiplatform\.googleapis\.com/i.test(base)
      ? `${base}/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
      : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    let res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      signal,
    });

    if (
      !res.ok &&
      (res.status === 401 || res.status === 403) &&
      /^AQ\./i.test(apiKey) &&
      !/aiplatform\.googleapis\.com/i.test(base)
    ) {
      const vRes = await fetch(
        `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal,
        },
      );
      if (vRes.ok) res = vRes;
    }

    lastStatus = res.status;
    if (res.status === 429) {
      return { text: '', status: 429, error: 'API tạm giới hạn lượt (429).' };
    }
    if (res.status === 401 || res.status === 403) {
      return { text: '', status: res.status, error: 'API Key chưa hợp lệ hoặc hết quyền.' };
    }
    if (!res.ok) {
      lastError = `Lỗi máy chủ (${res.status}).`;
      continue;
    }

    const json = await res.json();
    const text =
      json?.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => p.thought !== true)
        ?.map((p: { text?: string }) => p.text || '')
        .join('') || '';
    if (text.trim()) {
      return { text, status: 200 };
    }
  }

  return { text: '', status: lastStatus, error: lastError };
}

async function callOpenAICompatibleAssist(
  provider: Provider,
  apiKey: string,
  prompt: string,
  signal: AbortSignal,
): Promise<{ text: string; status: number; error?: string }> {
  const base = normalizeBaseUrl(provider.baseUrl || 'https://api.openai.com/v1');
  const isGroq = /groq\.com/i.test(base);
  const model =
    provider.reportModel ||
    provider.model ||
    (isGroq ? 'llama-3.1-8b-instant' : 'gpt-4o-mini');

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 480,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }),
    signal,
  });

  if (res.status === 429) {
    return { text: '', status: 429, error: 'API tạm giới hạn lượt (429).' };
  }
  if (!res.ok) {
    return { text: '', status: res.status, error: `Không tải được dịch & gợi ý (${res.status}).` };
  }
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || '';
  return { text, status: 200 };
}

function getProviderKey(provider: Provider | null | undefined): string {
  if (!provider || !provider.keys || provider.keys.length === 0) return '';
  const idx = Math.min(Math.max(provider.keyIndex || 0, 0), provider.keys.length - 1);
  return cleanApiKey(provider.keys[idx] || provider.keys[0]);
}

/**
 * Fetches contextual Vietnamese translation, 2 concise replies (<=18 words),
 * 2-3 target vocab items, and optional wordUpgrade in a single JSON request.
 * Tries Gemini Flash models first, then falls back to Groq/OpenAI-compatible providers if configured.
 * NEVER returns hardcoded off-topic fallback sentences on failure.
 */
export async function fetchCallAssist(
  options: FetchCallAssistOptions,
): Promise<CallAssistResult> {
  const cleanAi = sanitizeAiText(options.aiMessage || '');
  const cleanUser = (options.userLastMessage || '').trim();

  if (cleanAi.length < 5) {
    return makeErrorResult('Câu thoại quá ngắn để dịch và gợi ý.');
  }

  const key = cacheKey(cleanAi, cleanUser, options.role, options.supportLevel);
  const cached = assistCache.get(key);
  if (cached) {
    return { ...cached, source: 'cache' };
  }

  // Build ordered list of candidate providers (primary + Groq/OpenAI fallbacks)
  const candidates: Provider[] = [];
  if (options.provider && getProviderKey(options.provider)) {
    candidates.push(options.provider);
  }
  for (const fp of options.fallbackProviders || []) {
    if (!fp || !getProviderKey(fp)) continue;
    if (!candidates.some((c) => c.id === fp.id)) {
      candidates.push(fp);
    }
  }

  if (candidates.length === 0) {
    return makeErrorResult('Chưa có API Key để dịch và tạo gợi ý.');
  }

  const prompt = buildAssistPrompt(
    cleanAi,
    cleanUser,
    options.role,
    options.supportLevel,
    options.interests || [],
  );

  const timeoutMs = Math.max(4000, Math.min(22000, options.timeoutMs ?? 15000));
  const ctrl = new AbortController();
  const onExternalAbort = () => ctrl.abort();
  if (options.signal) {
    if (options.signal.aborted) return makeErrorResult('Đã hủy yêu cầu.');
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    let lastError = 'Không thể tải dịch & gợi ý. Kiểm tra kết nối mạng.';

    for (const provider of candidates) {
      if (ctrl.signal.aborted) break;
      const apiKey = getProviderKey(provider);
      if (!apiKey) continue;

      const isGemini = provider.kind === 'gemini-live' || isGoogleApiKey(apiKey);
      const response = isGemini
        ? await callGeminiAssist(provider, apiKey, prompt, ctrl.signal)
        : await callOpenAICompatibleAssist(provider, apiKey, prompt, ctrl.signal);

      if (response.text) {
        const parsed = parseCallAssistResponse(response.text);
        if (parsed.source === 'api') {
          setAssistCache(key, parsed);
          return parsed;
        }
        lastError = parsed.error || lastError;
      } else if (response.error) {
        lastError = response.error;
      }
    }

    return makeErrorResult(lastError);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return makeErrorResult(
      isAbort ? 'Quá thời gian phản hồi, hãy bấm thử lại.' : 'Mất kết nối mạng khi tải dịch & gợi ý.',
    );
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Tap-to-Define contextual word lookup: returns IPA phonetic + Vietnamese meaning
 * in the exact context of the spoken sentence.
 */
export async function lookupWordInContext(options: {
  word: string;
  sentence: string;
  provider?: Provider | null;
  fallbackProviders?: Provider[];
  signal?: AbortSignal;
}): Promise<WordLookupResult> {
  const cleanWord = options.word.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '').trim();
  const cleanSentence = sanitizeAiText(options.sentence || '').slice(0, 260);
  if (!cleanWord) {
    return { word: '', phonetic: '', viMeaning: '', source: 'error', error: 'Từ không hợp lệ.' };
  }

  const key = `${cleanWord.toLowerCase()}|${cleanSentence.toLowerCase().slice(0, 100)}`;
  const cached = wordLookupCache.get(key);
  if (cached) return { ...cached, source: 'cache' };

  const candidates: Provider[] = [];
  if (options.provider && getProviderKey(options.provider)) candidates.push(options.provider);
  for (const fp of options.fallbackProviders || []) {
    if (fp && getProviderKey(fp) && !candidates.some((c) => c.id === fp.id)) {
      candidates.push(fp);
    }
  }

  if (candidates.length === 0) {
    return {
      word: cleanWord,
      phonetic: '',
      viMeaning: '',
      source: 'error',
      error: 'Cần gắn API Key để tra nghĩa theo ngữ cảnh.',
    };
  }

  const prompt = [
    `Define the English word "${cleanWord}" specifically as used in this sentence: "${cleanSentence}"`,
    'Return ONLY compact JSON: {"word":"base or exact word","phonetic":"/IPA/","viMeaning":"natural concise Vietnamese meaning in this context","level":"B1","example":"short natural example sentence"}',
  ].join('\n');

  const ctrl = new AbortController();
  const onExternalAbort = () => ctrl.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      return { word: cleanWord, phonetic: '', viMeaning: '', source: 'error', error: 'Đã hủy.' };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), 12000);

  try {
    for (const provider of candidates) {
      if (ctrl.signal.aborted) break;
      const apiKey = getProviderKey(provider);
      if (!apiKey) continue;
      const isGemini = provider.kind === 'gemini-live' || isGoogleApiKey(apiKey);
      const res = isGemini
        ? await callGeminiAssist(provider, apiKey, prompt, ctrl.signal)
        : await callOpenAICompatibleAssist(provider, apiKey, prompt, ctrl.signal);

      if (res.text) {
        try {
          const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(res.text);
          const body = fence ? fence[1].trim() : res.text.trim();
          const s = body.indexOf('{');
          const e = body.lastIndexOf('}');
          const parsed = JSON.parse(s !== -1 && e > s ? body.slice(s, e + 1) : body) as {
            word?: string;
            phonetic?: string;
            viMeaning?: string;
            level?: string;
            example?: string;
          };
          if (parsed.viMeaning && parsed.viMeaning.trim()) {
            const result: WordLookupResult = {
              word: parsed.word?.trim() || cleanWord,
              phonetic: parsed.phonetic?.trim() || '',
              viMeaning: parsed.viMeaning.trim(),
              level: parsed.level?.trim() || 'B1',
              example: parsed.example?.trim(),
              source: 'api',
            };
            wordLookupCache.set(key, result);
            return result;
          }
        } catch {
          // try next provider
        }
      }
    }
    return {
      word: cleanWord,
      phonetic: '',
      viMeaning: '',
      source: 'error',
      error: 'Không tra được nghĩa lúc này.',
    };
  } catch {
    return {
      word: cleanWord,
      phonetic: '',
      viMeaning: '',
      source: 'error',
      error: 'Lỗi mạng khi tra từ.',
    };
  } finally {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
  }
}

export interface VietnameseBridgeResult {
  natural: string;
  polished: string;
  keyPhrase?: string;
  source: 'api' | 'error';
  error?: string;
}

export function parseVietnameseBridgeResponse(rawText: string): VietnameseBridgeResult {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { natural: '', polished: '', source: 'error', error: 'Không nhận được câu gợi ý.' };
  }
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const body = fence ? fence[1].trim() : trimmed;
  const first = body.indexOf('{');
  const last = body.lastIndexOf('}');
  const jsonSlice = first !== -1 && last > first ? body.slice(first, last + 1) : body;

  try {
    const parsed = JSON.parse(jsonSlice) as {
      natural?: unknown;
      polished?: unknown;
      keyPhrase?: unknown;
    };
    const natural = typeof parsed.natural === 'string' ? sanitizeAiText(parsed.natural) : '';
    const polished = typeof parsed.polished === 'string' ? sanitizeAiText(parsed.polished) : '';
    const keyPhrase = typeof parsed.keyPhrase === 'string' ? parsed.keyPhrase.trim() : undefined;

    if (!natural && !polished) {
      return { natural: '', polished: '', source: 'error', error: 'AI chưa trả về câu tiếng Anh hợp lệ.' };
    }
    return {
      natural: natural || polished,
      polished: polished || natural,
      ...(keyPhrase ? { keyPhrase } : {}),
      source: 'api',
    };
  } catch {
    return { natural: '', polished: '', source: 'error', error: 'Lỗi đọc dữ liệu chuyển đổi tiếng Việt.' };
  }
}

/**
 * Code-Switching Bridge: converts a learner's Vietnamese intent into 2 natural,
 * speakable English replies tailored to the AI tutor's latest question.
 */
export async function translateVietnameseIntentToEnglish(options: {
  vietnameseText: string;
  aiLastMessage?: string;
  role: CoachRole;
  supportLevel: SupportLevel;
  provider?: Provider | null;
  fallbackProviders?: Provider[];
  signal?: AbortSignal;
}): Promise<VietnameseBridgeResult> {
  const vi = options.vietnameseText.trim();
  if (!vi) {
    return { natural: '', polished: '', source: 'error', error: 'Hãy nhập hoặc nói ý tiếng Việt trước.' };
  }

  const prompt = [
    'You are an instant Vietnamese-to-English speaking coach bridge.',
    `Context role: ${options.role}. Learner level: ${levelLabel(options.supportLevel)}.`,
    options.aiLastMessage ? `AI tutor just asked/said: "${options.aiLastMessage.slice(0, 240)}"` : '',
    `Learner wants to express this idea in Vietnamese: "${vi.slice(0, 280)}"`,
    'Return ONLY valid compact JSON:',
    '{"natural":"1 short, natural, easy-to-speak English sentence (max 18 words)","polished":"1 more fluent/native or professional English version (max 22 words)","keyPhrase":"1 standout 2-4 word English collocation from the sentence"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await callRoutedAI({
      tier: 'fast',
      prompt,
      provider: options.provider,
      fallbackProviders: options.fallbackProviders,
      expectJson: true,
      temperature: 0.35,
      timeoutMs: 10000,
      signal: options.signal,
    });
    return parseVietnameseBridgeResponse(res.text);
  } catch {
    return {
      natural: '',
      polished: '',
      source: 'error',
      error: 'Không chuyển sang tiếng Anh được lúc này (kiểm tra mạng hoặc API Key).',
    };
  }
}
