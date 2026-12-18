import { describe, it, expect, vi, afterEach } from 'vitest';
import { countFillerWords, generateListeningLesson, evaluateWritingSubmission } from './skills-studio';
import { Provider } from '../types';

const mockGeminiProvider: Provider = {
  id: 'gem-1',
  name: 'Google Gemini',
  kind: 'gemini-live',
  baseUrl: 'https://generativelanguage.googleapis.com',
  model: 'gemini-2.5-flash-native-audio-latest',
  reportModel: 'gemini-3.5-flash-lite',
  keys: ['AIzaSyMockKey'],
  keyIndex: 0,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('skills-studio', () => {
  it('accurately counts common English filler words', () => {
    const res = countFillerWords('Um, I think, like, you know, it is actually really good, um, yeah.');
    expect(res.fillerCounts.um).toBe(2);
    expect(res.fillerCounts.like).toBe(1);
    expect(res.fillerCounts['you know']).toBe(1);
    expect(res.fillerCounts.actually).toBe(1);
    expect(res.totalFillers).toBe(5);
    expect(res.wordCount).toBeGreaterThan(10);
  });

  it('generates a structured listening dictation lesson', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: 'Quick Stand-up Update',
                        lines: [
                          {
                            speaker: 'Sarah',
                            en: 'Could you walk us through the launch timeline?',
                            vi: 'Bạn có thể điểm qua tiến độ ra mắt không?',
                            blankWord: 'walk us through',
                            hintVi: 'trình bày qua',
                          },
                        ],
                        keyPhrases: [
                          {
                            word: 'walk someone through',
                            phonetic: '/wɔːk ˈsʌmwʌn θruː/',
                            viMeaning: 'giải thích từng bước cho ai đó',
                            example: 'Let me walk you through the deck.',
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const lesson = await generateListeningLesson({
      topic: 'Daily Stand-up',
      supportLevel: 'intermediate',
      provider: mockGeminiProvider,
    });

    expect(lesson.title).toBe('Quick Stand-up Update');
    expect(lesson.lines).toHaveLength(1);
    expect(lesson.lines[0].blankWord).toBe('walk us through');
    expect(lesson.keyPhrases).toHaveLength(1);
  });

  it('evaluates writing submission and returns natural & native upgrades', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        overallScore: 80,
                        cefrEstimate: 'B1+',
                        naturalVersion: 'I am writing to follow up on our meeting yesterday.',
                        nativeVersion: 'I am reaching out to follow up on yesterday’s discussion.',
                        corrections: [
                          {
                            original: 'ask again about meeting',
                            improved: 'follow up on our meeting',
                            explainVi: 'Dùng "follow up on" tự nhiên hơn trong email công sở.',
                          },
                        ],
                        summaryVi: 'Ý rõ ràng, chỉ cần nâng cấp vài cụm từ công sở.',
                        keyPhrases: [],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const result = await evaluateWritingSubmission({
      text: 'I write to ask again about meeting yesterday.',
      taskKind: 'email',
      supportLevel: 'intermediate',
      provider: mockGeminiProvider,
    });

    expect(result.overallScore).toBe(80);
    expect(result.corrections).toHaveLength(1);
    expect(result.nativeVersion).toContain('follow up');
  });
});
