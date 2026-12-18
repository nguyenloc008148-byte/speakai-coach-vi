import {
  CefrLevel,
  PlacementExampleError,
  PlacementReport,
  Provider,
  SkillScoreMap,
} from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';
import { analyzeFluency, evaluateShadowing } from '../utils/shadowing';
import { estimateVocabDistribution } from './level-support';
import { scoreToCefr } from './learning-store';

export interface PlacementPartDef {
  id: 'part1_intro' | 'part2_story' | 'part3_read_aloud' | 'part4_workplace';
  stepNumber: number;
  durationSec: number;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  promptsEn: string[];
  readAloudSentences?: string[];
  tipVi: string;
  tipEn: string;
}

export const PLACEMENT_PARTS: PlacementPartDef[] = [
  {
    id: 'part1_intro',
    stepNumber: 1,
    durationSec: 60,
    titleVi: 'Phần 1 — Giới thiệu & Phản xạ nhanh',
    titleEn: 'Part 1 — Intro & Quick Reflex',
    subtitleVi: '60 giây • Trả lời tự nhiên 2–3 câu hỏi quen thuộc',
    subtitleEn: '60s • Answer 2–3 everyday questions naturally',
    promptsEn: [
      'Could you briefly introduce yourself and tell me what you currently do or study?',
      'What does a typical weekday look like for you?',
      'What is one thing you enjoy doing to recharge after work or class?',
    ],
    tipVi: 'Nói thoải mái như đang giới thiệu với đồng nghiệp mới, không cần quá hoàn hảo.',
    tipEn: 'Speak naturally as if meeting a new colleague — no need to be perfect.',
  },
  {
    id: 'part2_story',
    stepNumber: 2,
    durationSec: 90,
    titleVi: 'Phần 2 — Trình bày ý kiến / Kể chuyện',
    titleEn: 'Part 2 — Opinion & Storytelling',
    subtitleVi: '90 giây • Đánh giá nối ý, thì quá khứ/tương lai & vốn từ',
    subtitleEn: '90s • Evaluates connectors, tenses & vocabulary range',
    promptsEn: [
      'Tell me about a recent challenge you overcame OR a goal you plan to achieve in the next 6 months. Explain what happened (or what you will do), why it matters to you, and what you learned.',
    ],
    tipVi: 'Gợi ý cấu trúc: Bối cảnh → Việc bạn làm → Kết quả / Bài học (thử dùng However, Because, As a result).',
    tipEn: 'Try structuring: Context → Action → Result/Takeaway using connectors like However or As a result.',
  },
  {
    id: 'part3_read_aloud',
    stepNumber: 3,
    durationSec: 45,
    titleVi: 'Phần 3 — Đọc câu mẫu (Phát âm & Nhịp điệu)',
    titleEn: 'Part 3 — Read Aloud (Pronunciation & Rhythm)',
    subtitleVi: '45 giây • Kiểm tra âm đuôi, nối âm và trọng âm',
    subtitleEn: '45s • Checks final consonants, linking & word stress',
    promptsEn: ['Read the 4 short sentences below clearly at a natural pace:'],
    readAloudSentences: [
      'I worked on a challenging project last month and finished it ahead of schedule.',
      'Could you please double-check the updated budget before Friday afternoon?',
      'Although the schedule was tight, our team communicated clearly and solved the issue.',
      'I would really appreciate your feedback on this proposal whenever you have a moment.',
    ],
    tipVi: 'Chú ý bật rõ âm đuôi (-ed, -s, -t) và ngắt nhịp nhẹ ở dấu phẩy.',
    tipEn: 'Articulate final consonants (-ed, -s, -t) clearly and pause briefly at commas.',
  },
  {
    id: 'part4_workplace',
    stepNumber: 4,
    durationSec: 60,
    titleVi: 'Phần 4 — Tình huống công việc & Phản biện nhẹ',
    titleEn: 'Part 4 — Workplace Scenario & Pushback',
    subtitleVi: '60 giây • Phân biệt trình độ B1 / B2 / C1',
    subtitleEn: '60s • Differentiates B1 / B2 / C1 clarity & diplomacy',
    promptsEn: [
      'Imagine your manager asks you to deliver an urgent extra task by tomorrow, but your plate is already full with a high-priority deadline. How would you politely push back and propose a realistic solution?',
    ],
    tipVi: 'Gợi ý: Ghi nhận yêu cầu → Nêu rõ khối lượng hiện tại → Đề xuất phương án/ưu tiên hợp lý.',
    tipEn: 'Acknowledge the request → Explain current priorities → Propose a realistic trade-off.',
  },
];

export interface PlacementResponseItem {
  partId: PlacementPartDef['id'];
  transcript: string;
  durationSec: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Deterministic local fallback evaluator when API is unavailable or rate-limited.
 */
export function evaluatePlacementHeuristic(
  responses: PlacementResponseItem[],
  isReassessment = false,
): PlacementReport {
  const combined = responses.map((r) => r.transcript.trim()).filter(Boolean).join(' ');
  const totalSec = Math.max(20, responses.reduce((acc, r) => acc + Math.max(5, r.durationSec), 0));
  const words = combined
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const wordCount = words.length;
  const uniqueWords = new Set(words).size;
  const wpm = wordCount > 0 ? clamp((wordCount / totalSec) * 60, 50, 195) : 90;

  const fluencyCheck = analyzeFluency(
    responses.map((r, i) => ({ id: String(i), role: 'user', text: r.transcript, done: true })),
    totalSec,
  );

  // Check Part 3 read-aloud accuracy against reference sentences
  const part3 = responses.find((r) => r.partId === 'part3_read_aloud');
  const readAloudTarget = PLACEMENT_PARTS[2].readAloudSentences?.join(' ') || '';
  const readAloudEval = part3?.transcript.trim()
    ? evaluateShadowing(readAloudTarget, part3.transcript, part3.durationSec)
    : null;

  const connectors = ['however', 'although', 'because', 'therefore', 'actually', 'for example', 'first', 'finally', 'instead', 'trade-off', 'priority'];
  const lower = combined.toLowerCase();
  const connectorHits = connectors.filter((c) => lower.includes(c)).length;

  const lengthFactor = Math.min(24, Math.round(wordCount / 7));
  const diversityRatio = wordCount > 0 ? uniqueWords / wordCount : 0.5;

  const pronunciation = readAloudEval
    ? clamp(42 + readAloudEval.accuracyPct * 0.52, 32, 92)
    : clamp(48 + lengthFactor * 0.8, 35, 85);
  const fluency = clamp(50 + lengthFactor - fluencyCheck.fillerCount * 3, 32, 92);
  const speed = clamp(wpm >= 105 && wpm <= 155 ? 78 : wpm >= 85 ? 64 : 48, 35, 92);
  const vocabulary = clamp(44 + Math.round(diversityRatio * 34) + Math.min(14, Math.round(uniqueWords / 8)), 32, 92);
  const grammar = clamp(48 + lengthFactor * 0.9 - (wordCount < 45 ? 10 : 0), 32, 90);
  const coherence = clamp(46 + connectorHits * 7 + (wordCount >= 100 ? 12 : 4), 32, 92);

  const skills: SkillScoreMap = {
    pronunciation,
    fluency,
    grammar,
    vocabulary,
    speed,
    coherence,
  };

  const overallScore = clamp(
    (pronunciation + fluency + grammar + vocabulary + speed + coherence) / 6,
    28,
    92,
  );
  const cefrLevel: CefrLevel = scoreToCefr(overallScore);

  const firstSample = responses.find((r) => r.transcript.trim().length > 10)?.transcript.trim() || 'I work on project and very busy.';
  const shortQuote = firstSample.split(/[.!?]/)[0]?.trim().slice(0, 110) || firstSample.slice(0, 110);

  const topStrengths: string[] = [];
  if (wpm >= 100 && wpm <= 160) {
    topStrengths.push(`Tốc độ nói khá tự nhiên (~${wpm} từ/phút), dễ theo dõi.`);
  }
  if (readAloudEval && readAloudEval.accuracyPct >= 70) {
    topStrengths.push(`Độ rõ ràng khi đọc câu mẫu đạt ${readAloudEval.accuracyPct}%.`);
  }
  if (connectorHits >= 2) {
    topStrengths.push('Biết dùng từ nối cơ bản để liên kết ý khi trình bày.');
  }
  while (topStrengths.length < 3) {
    const defaults = [
      'Hoàn thành đủ các phần đánh giá và giữ mạch giao tiếp chủ động.',
      'Truyền đạt được ý chính trong các câu hỏi quen thuộc.',
      'Có nền tảng tốt để tăng tốc phản xạ trong 1–3 tháng tới.',
    ];
    topStrengths.push(defaults[topStrengths.length]);
  }

  const topWeaknesses: PlacementExampleError[] = [];
  if (fluencyCheck.fillerCount >= 2) {
    topWeaknesses.push({
      category: 'fluency',
      title: `Dùng nhiều từ đệm (${fluencyCheck.topFillers.slice(0, 3).join(', ')})`,
      userQuote: shortQuote,
      betterVersion: 'Let me think for a second — my main priority right now is...',
      explanationVi: 'Thay vì lấp chỗ trống bằng "um/uh/like", hãy nghỉ nhịp 1 giây rồi dùng cụm chuyển ý tự nhiên.',
    });
  }
  const readAloudMissed = readAloudEval
    ? readAloudEval.words.filter((w) => w.status === 'missed').map((w) => w.word)
    : [];
  if (readAloudMissed.length > 0) {
    topWeaknesses.push({
      category: 'pronunciation',
      title: `Rơi âm hoặc đọc thiếu từ (${readAloudMissed.slice(0, 3).join(', ')})`,
      userQuote: part3?.transcript.slice(0, 100) || shortQuote,
      betterVersion: PLACEMENT_PARTS[2].readAloudSentences?.[0] || '',
      explanationVi: 'Chú ý bật rõ âm đuôi (-ed, -s, -t) và giữ nhịp chậm vừa phải ở các từ dài.',
    });
  }
  if (connectorHits < 2) {
    topWeaknesses.push({
      category: 'grammar',
      title: 'Câu trả lời còn rời rạc, ít từ nối mạch lạc',
      userQuote: shortQuote,
      betterVersion: 'Although my current workload is tight, I can reprioritize if we align on the deadline.',
      explanationVi: 'Kết nối ý bằng "Although / However / As a result" giúp bài nói đạt chuẩn B2–C1 rõ rệt.',
    });
  }
  const extraWeaknesses: PlacementExampleError[] = [
    {
      category: 'vocabulary',
      title: 'Cần mở rộng cụm từ tự nhiên trong công việc & đời sống',
      userQuote: shortQuote,
      betterVersion: 'I am currently focusing on streamlining our workflow and hitting our quarterly targets.',
      explanationVi: 'Thay các từ đơn giản lặp lại bằng cụm động từ/collocation chuyên nghiệp hơn.',
    },
    {
      category: 'pronunciation',
      title: 'Cần tăng độ rõ trọng âm từ và ngữ điệu cuối câu',
      userQuote: shortQuote,
      betterVersion: 'Could you clarify the top priority so I can plan my timeline accordingly?',
      explanationVi: 'Nhấn rõ trọng âm ở từ khóa chính (clarify, priority, timeline) giúp người nghe nắm ý tức thì.',
    },
    {
      category: 'fluency',
      title: 'Mở rộng độ dài lượt nói theo khung PREP / STAR',
      userQuote: shortQuote,
      betterVersion: 'To give you a quick example, last month we reorganized our sprint and cut delays by 20%.',
      explanationVi: 'Thêm 1 ví dụ cụ thể sau ý chính giúp câu trả lời tự tin và thuyết phục hơn.',
    },
  ];
  for (const fallbackItem of extraWeaknesses) {
    if (topWeaknesses.length >= 3) break;
    if (!topWeaknesses.some((w) => w.title === fallbackItem.title)) {
      topWeaknesses.push(fallbackItem);
    }
  }

  const vocabDistribution = estimateVocabDistribution(responses.map((r) => r.transcript).join(' '));
  const nextThresholds: Record<CefrLevel, number> = { A1: 34, A2: 48, B1: 62, B2: 76, C1: 88, C2: 100 };
  const nextLevelGapPct = Math.max(2, nextThresholds[cefrLevel] - overallScore);

  return {
    id: `pl_${Date.now().toString(36)}`,
    dateIso: new Date().toISOString(),
    cefrLevel,
    overallScore,
    estimatedWpm: wpm,
    skills,
    topStrengths: topStrengths.slice(0, 3),
    topWeaknesses: topWeaknesses.slice(0, 3),
    summaryVi: `Ước lượng tham khảo hiện tại ở mức ${cefrLevel} (${overallScore}/100, ~${wpm} WPM). Hãy tạo lộ trình 1–3 tháng để tập trung xử lý 3 điểm yếu ưu tiên bên dưới.`,
    summaryEn: `Estimated reference level: ${cefrLevel} (${overallScore}/100, ~${wpm} WPM). Create a 1–3 month roadmap to target your top 3 priorities.`,
    source: 'heuristic',
    isReassessment,
    vocabDistribution,
    nextLevelGapPct,
    fillerWordsCount: fluencyCheck.fillerCount,
  };
}

/**
 * Evaluates placement responses with the user's configured Gemini / OpenAI-compatible API
 * (with key rotation), falling back gracefully to heuristic evaluation if API fails.
 */
export async function evaluatePlacementResponses(
  responses: PlacementResponseItem[],
  provider: Provider | null,
  isReassessment = false,
): Promise<PlacementReport> {
  const fallback = evaluatePlacementHeuristic(responses, isReassessment);
  const totalWords = responses
    .map((r) => r.transcript.trim())
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  if (!provider || provider.keys.length === 0 || totalWords < 8) {
    return fallback;
  }

  const transcriptBlock = responses
    .map((r) => {
      const part = PLACEMENT_PARTS.find((p) => p.id === r.partId);
      return `[${part?.titleEn || r.partId}] (${r.durationSec}s)\nUser said: ${r.transcript || '(skipped)'}`;
    })
    .join('\n\n');

  const prompt = `You are a senior English Speaking Placement Assessor.
Evaluate this 4-part placement speaking test transcript.
Note: Part 3 expected sentences were:
${PLACEMENT_PARTS[2].readAloudSentences?.join('\n')}

TRANSCRIPT:
${transcriptBlock.slice(0, 7000)}

Return ONLY valid JSON with this exact schema:
{
  "cefrLevel": "A1" | "A2" | "B1" | "B2" | "C1",
  "overallScore": 0-100,
  "skills": {
    "pronunciation": 0-100,
    "fluency": 0-100,
    "grammar": 0-100,
    "vocabulary": 0-100,
    "speed": 0-100,
    "coherence": 0-100
  },
  "topStrengths": ["3 concise Vietnamese bullet points highlighting strengths"],
  "topWeaknesses": [
    {
      "category": "grammar" | "vocabulary" | "pronunciation" | "fluency",
      "title": "short Vietnamese title of the weakness",
      "userQuote": "exact short English phrase the learner said in the test",
      "betterVersion": "natural, polished English rewrite",
      "explanationVi": "concise Vietnamese explanation of why it is better"
    }
  ],
  "summaryVi": "2 concise Vietnamese sentences summarizing level and next focus",
  "summaryEn": "2 concise English sentences summarizing level and next focus"
}
Provide exactly 3 topStrengths and 3 topWeaknesses.`;

  const keys = provider.keys;
  const start = Math.min(Math.max(provider.keyIndex, 0), keys.length - 1);
  const model = provider.reportModel?.trim() || provider.model;
  const safeModel =
    model.includes('native-audio') || /^gemini-(2\.0-flash|2\.5-flash)$/i.test(model)
      ? 'gemini-3.5-flash-lite'
      : model;

  for (let i = 0; i < keys.length; i++) {
    const idx = (start + i) % keys.length;
    const key = cleanApiKey(keys[idx]);
    const useGemini =
      provider.kind === 'gemini-live' ||
      /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(normalizeBaseUrl(provider.baseUrl)) ||
      isGoogleApiKey(key);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    try {
      let rawText = '';
      if (useGemini) {
        const base = normalizeBaseUrl(provider.baseUrl) || 'https://generativelanguage.googleapis.com';
        const url = `${base}/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) continue;
        const data = await res.json();
        rawText =
          data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      } else {
        const base = normalizeBaseUrl(provider.baseUrl) || 'https://api.openai.com/v1';
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: safeModel,
            temperature: 0.2,
            messages: [
              { role: 'system', content: 'Return ONLY valid JSON.' },
              { role: 'user', content: prompt },
            ],
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) continue;
        const data = await res.json();
        rawText = data?.choices?.[0]?.message?.content || '';
      }

      const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleaned);
      const validCefr: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
      const cefr: CefrLevel = validCefr.includes(parsed.cefrLevel)
        ? parsed.cefrLevel
        : fallback.cefrLevel;

      const s = parsed.skills || {};
      const skills: SkillScoreMap = {
        pronunciation: clamp(Number(s.pronunciation) || fallback.skills.pronunciation, 20, 98),
        fluency: clamp(Number(s.fluency) || fallback.skills.fluency, 20, 98),
        grammar: clamp(Number(s.grammar) || fallback.skills.grammar, 20, 98),
        vocabulary: clamp(Number(s.vocabulary) || fallback.skills.vocabulary, 20, 98),
        speed: clamp(Number(s.speed) || fallback.skills.speed, 20, 98),
        coherence: clamp(Number(s.coherence) || fallback.skills.coherence, 20, 98),
      };

      const overallScore = clamp(
        Number(parsed.overallScore) ||
          (skills.pronunciation +
            skills.fluency +
            skills.grammar +
            skills.vocabulary +
            skills.speed +
            skills.coherence) /
            6,
        20,
        98,
      );

      const topWeaknesses: PlacementExampleError[] = Array.isArray(parsed.topWeaknesses)
        ? parsed.topWeaknesses.slice(0, 3).map((w: Record<string, unknown>) => ({
            category:
              w.category === 'grammar' ||
              w.category === 'vocabulary' ||
              w.category === 'pronunciation' ||
              w.category === 'fluency'
                ? w.category
                : 'grammar',
            title: String(w.title || 'Cần diễn đạt tự nhiên hơn'),
            userQuote: String(w.userQuote || ''),
            betterVersion: String(w.betterVersion || ''),
            explanationVi: String(w.explanationVi || ''),
          }))
        : fallback.topWeaknesses;

      return {
        id: `pl_${Date.now().toString(36)}`,
        dateIso: new Date().toISOString(),
        cefrLevel: cefr,
        overallScore,
        estimatedWpm: fallback.estimatedWpm,
        skills,
        topStrengths:
          Array.isArray(parsed.topStrengths) && parsed.topStrengths.length > 0
            ? parsed.topStrengths.map(String).slice(0, 3)
            : fallback.topStrengths,
        topWeaknesses: topWeaknesses.length > 0 ? topWeaknesses : fallback.topWeaknesses,
        summaryVi: String(parsed.summaryVi || fallback.summaryVi),
        summaryEn: String(parsed.summaryEn || fallback.summaryEn),
        source: 'ai',
        isReassessment,
        vocabDistribution: fallback.vocabDistribution,
        nextLevelGapPct: Math.max(2, ({ A1: 34, A2: 48, B1: 62, B2: 76, C1: 88, C2: 100 }[cefr]) - overallScore),
        fillerWordsCount: fallback.fillerWordsCount,
      };
    } catch {
      // try next key
    } finally {
      clearTimeout(timer);
    }
  }

  return fallback;
}
