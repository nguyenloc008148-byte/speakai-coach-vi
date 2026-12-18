import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildFallbackCallAssist,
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
  model: 'gemini-2.5-flash-native-audio-preview-12-2025',
  reportModel: 'gemini-2.5-flash-lite',
  keys: ['AIzaSyFakeTestKey12345678901234567890'],
  keyIndex: 0,
};

describe('call-assist sidecar service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearCallAssistCache();
  });

  it('parses valid JSON (including fenced markdown JSON) into viTranslation and 2-3 suggestions', () => {
    const fallback = buildFallbackCallAssist('What do you do on weekends?', 'friendly_chat', 'basic');
    const raw = `\`\`\`json
    {
      "viTranslation": "Cuối tuần bạn thường làm gì?",
      "suggestions": [
        { "en": "I usually relax and watch movies at home.", "vi": "Mình thường thư giãn và xem phim ở nhà." },
        { "en": "I like going out for coffee with my friends.", "vi": "Mình thích đi uống cà phê với bạn bè." },
        { "en": "I spend time playing sports in the park.", "vi": "Mình dành thời gian chơi thể thao ở công viên." }
      ]
    }
    \`\`\``;

    const parsed = parseCallAssistResponse(raw, fallback);
    expect(parsed.source).toBe('api');
    expect(parsed.viTranslation).toBe('Cuối tuần bạn thường làm gì?');
    expect(parsed.suggestions).toHaveLength(3);
    expect(parsed.suggestions[0].en).toContain('relax');
    expect(parsed.suggestions[0].vi).toContain('thư giãn');
  });

  it('falls back safely when JSON is malformed or empty', () => {
    const fallback = buildFallbackCallAssist('How are you today?', 'friendly_chat', 'basic');
    const parsed = parseCallAssistResponse('not valid json at all', fallback);
    expect(parsed.source).toBe('fallback');
    expect(parsed.viTranslation).toBe(fallback.viTranslation);
    expect(parsed.suggestions.length).toBeGreaterThanOrEqual(2);
  });

  it('fetches both translation and suggestions in 1 Flash JSON call and caches repeated requests', async () => {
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
                    viTranslation: 'Hãy kể về một thử thách lớn bạn từng vượt qua trong công việc.',
                    suggestions: [
                      {
                        en: 'We had a tight deadline, so I prioritized key tasks with the team.',
                        vi: 'Nhóm mình gặp hạn chót gấp nên mình đã ưu tiên các đầu việc chính.',
                      },
                      {
                        en: 'A client changed requirements late, and I organized a quick plan.',
                        vi: 'Khách hàng đổi yêu cầu phút chót và mình đã lập kế hoạch xử lý nhanh.',
                      },
                    ],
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
      aiText: 'Tell me about a big challenge you overcame at work.',
      role: 'job_interview',
      supportLevel: 'intermediate',
      provider: GEMINI_PROVIDER,
    });

    expect(first.source).toBe('api');
    expect(first.viTranslation).toContain('thử thách');
    expect(first.suggestions).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getCallAssistCacheSize()).toBe(1);

    // Second call with identical text hits cache with 0 network requests
    const second = await fetchCallAssist({
      aiText: 'Tell me about a big challenge you overcame at work.',
      role: 'job_interview',
      supportLevel: 'intermediate',
      provider: GEMINI_PROVIDER,
    });
    expect(second.source).toBe('cache');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back cleanly on HTTP 429 or missing API key without throwing', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Quota exceeded' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res429 = await fetchCallAssist({
      aiText: 'Can you give an example?',
      role: 'workplace_comm',
      supportLevel: 'basic',
      provider: GEMINI_PROVIDER,
    });
    expect(res429.source).toBe('fallback');
    expect(res429.viTranslation).toContain('ví dụ');
    expect(res429.suggestions.length).toBeGreaterThanOrEqual(2);

    const resNoProvider = await fetchCallAssist({
      aiText: 'Tell me about yourself.',
      role: 'job_interview',
      supportLevel: 'basic',
      provider: null,
    });
    expect(resNoProvider.source).toBe('fallback');
    expect(resNoProvider.viTranslation).toContain('giới thiệu');
  });
});
