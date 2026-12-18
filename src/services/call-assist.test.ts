import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  clearCallAssistCache,
  fetchCallAssist,
  getCallAssistCacheSize,
  parseCallAssistResponse,
} from './call-assist';
import { Provider } from '../types';

const GEMINI_PROVIDER: Provider = {
  id: 'gemini',
  name: 'Google Gemini',
  kind: 'gemini-live',
  baseUrl: 'https://generativelanguage.googleapis.com',
  model: 'gemini-2.5-flash-native-audio-latest',
  reportModel: 'gemini-2.5-flash',
  keys: ['AIzaSyFakeTestKey12345678901234567890'],
  keyIndex: 0,
};

const GROQ_PROVIDER: Provider = {
  id: 'groq',
  name: 'Groq',
  kind: 'openai-chat',
  baseUrl: 'https://api.groq.com/openai/v1',
  model: 'llama-3.1-8b-instant',
  keys: ['gsk_FakeGroqKey1234567890'],
  keyIndex: 0,
};

describe('call-assist sidecar service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearCallAssistCache();
  });

  it('parses valid 4-field JSON (viTranslation, 2 suggestions, vocabToUse, wordUpgrade)', () => {
    const raw = `\`\`\`json
    {
      "viTranslation": "Bạn đang ôn thi môn gì thế?",
      "suggestions": [
        { "en": "I'm preparing for my university entrance exam.", "vi": "Mình đang ôn thi đại học.", "starter": "I'm preparing for..." },
        { "en": "I'm focusing on math and English this week.", "vi": "Tuần này mình tập trung vào Toán và Tiếng Anh.", "starter": "I'm focusing on..." }
      ],
      "vocabToUse": [
        { "word": "prepare for", "phonetic": "/prɪˈpeər fɔːr/", "viMeaning": "chuẩn bị cho", "level": "B1" },
        { "word": "overwhelmed", "phonetic": "/ˌəʊ.vəˈwelmd/", "viMeaning": "quá tải, áp lực", "level": "B2" }
      ],
      "wordUpgrade": {
        "original": "repair for my exam",
        "better": "prepare for my exam",
        "viExplain": "Dùng 'prepare for' nghĩa là chuẩn bị cho kỳ thi, còn 'repair' là sửa chữa."
      }
    }
    \`\`\``;

    const parsed = parseCallAssistResponse(raw);
    expect(parsed.source).toBe('api');
    expect(parsed.viTranslation).toBe('Bạn đang ôn thi môn gì thế?');
    expect(parsed.suggestions).toHaveLength(2);
    expect(parsed.suggestions[0].starter).toBe("I'm preparing for...");
    expect(parsed.vocabToUse).toHaveLength(2);
    expect(parsed.vocabToUse[0].word).toBe('prepare for');
    expect(parsed.wordUpgrade?.better).toBe('prepare for my exam');
  });

  it('returns honest error state (and ZERO hardcoded off-topic suggestions) on malformed JSON', () => {
    const parsed = parseCallAssistResponse('not valid json at all');
    expect(parsed.source).toBe('error');
    expect(parsed.suggestions).toEqual([]);
    expect(parsed.viTranslation).toBe('');
    expect(parsed.error).toBeTruthy();
  });

  it('fetches contextual assist in 1 JSON call and caches identical turns', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    viTranslation: 'Bạn cảm thấy thế nào trước kỳ thi sắp tới?',
                    suggestions: [
                      {
                        en: 'I feel a bit anxious, so I review my notes daily.',
                        vi: 'Mình hơi lo nên ôn lại ghi chú mỗi ngày.',
                        starter: 'I feel a bit anxious...',
                      },
                      {
                        en: 'I am excited to finish it and finally relax.',
                        vi: 'Mình háo hức thi xong để được nghỉ ngơi.',
                        starter: 'I am excited to...',
                      },
                    ],
                    vocabToUse: [
                      {
                        word: 'anxious',
                        phonetic: '/ˈæŋk.ʃəs/',
                        viMeaning: 'lo lắng, hồi hộp',
                        level: 'B2',
                      },
                    ],
                    wordUpgrade: null,
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchCallAssist({
      aiMessage: 'How are you feeling about your upcoming exam?',
      userLastMessage: 'I am studying hard this week.',
      role: 'friendly_chat',
      supportLevel: 'intermediate',
      provider: GEMINI_PROVIDER,
    });

    expect(first.source).toBe('api');
    expect(first.viTranslation).toContain('kỳ thi');
    expect(first.suggestions).toHaveLength(2);
    expect(first.vocabToUse[0].word).toBe('anxious');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getCallAssistCacheSize()).toBe(1);

    const second = await fetchCallAssist({
      aiMessage: 'How are you feeling about your upcoming exam?',
      userLastMessage: 'I am studying hard this week.',
      role: 'friendly_chat',
      supportLevel: 'intermediate',
      provider: GEMINI_PROVIDER,
    });
    expect(second.source).toBe('cache');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to Groq when Gemini returns 429, and never returns fake hardcoded hobbies suggestions', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: { message: 'Quota exceeded' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  viTranslation: 'Bạn ôn thi theo lịch trình nào?',
                  suggestions: [
                    {
                      en: 'I study two hours every evening after dinner.',
                      vi: 'Mình học 2 tiếng mỗi tối sau bữa ăn.',
                      starter: 'I study two hours...',
                    },
                    {
                      en: 'I focus on practice tests on weekends.',
                      vi: 'Cuối tuần mình tập trung làm đề thi thử.',
                      starter: 'I focus on...',
                    },
                  ],
                  vocabToUse: [],
                  wordUpgrade: null,
                }),
              },
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchCallAssist({
      aiMessage: 'What study schedule are you following for your exam?',
      role: 'friendly_chat',
      supportLevel: 'basic',
      provider: GEMINI_PROVIDER,
      fallbackProviders: [GROQ_PROVIDER],
    });
    expect(res.source).toBe('api');
    expect(res.viTranslation).toContain('lịch trình');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns honest error with empty suggestions on 429 or missing API key (NO hardcoded fallback)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Quota exceeded' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res429 = await fetchCallAssist({
      aiMessage: 'Can you tell me about your exam preparation?',
      role: 'friendly_chat',
      supportLevel: 'basic',
      provider: GEMINI_PROVIDER,
    });
    expect(res429.source).toBe('error');
    expect(res429.suggestions).toHaveLength(0);
    expect(res429.viTranslation).toBe('');
    expect(res429.error).toContain('429');

    const resNoProvider = await fetchCallAssist({
      aiMessage: 'Tell me about yourself.',
      role: 'job_interview',
      supportLevel: 'basic',
      provider: null,
    });
    expect(resNoProvider.source).toBe('error');
    expect(resNoProvider.suggestions).toHaveLength(0);
    expect(resNoProvider.viTranslation).toBe('');
  });
});
