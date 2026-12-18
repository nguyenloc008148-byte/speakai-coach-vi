import { CefrLevel, CoachRole, FeedbackLog, Provider, SupportLevel } from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';

export const SUPPORT_LEVEL_STORAGE_KEY = 'speakai_support_level';

export interface SupportLevelConfig {
  level: SupportLevel;
  cefrTag: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  autoShowViTranslation: boolean;
  autoShowBilingualReplies: boolean;
  showPhraseStrip: boolean;
  showC1Upgrade: boolean;
}

export const SUPPORT_LEVEL_CONFIGS: Record<SupportLevel, SupportLevelConfig> = {
  basic: {
    level: 'basic',
    cefrTag: 'A1–A2',
    labelVi: 'Cơ bản (A1–A2)',
    labelEn: 'Basic (A1–A2)',
    descVi: 'Luôn hiện dịch tiếng Việt + 2–3 thẻ gợi ý trả lời song ngữ & khung mở câu.',
    descEn: 'Always shows Vietnamese translation + bilingual reply cards & sentence starters.',
    autoShowViTranslation: true,
    autoShowBilingualReplies: true,
    showPhraseStrip: true,
    showC1Upgrade: false,
  },
  intermediate: {
    level: 'intermediate',
    cefrTag: 'B1',
    labelVi: 'Trung cấp (B1)',
    labelEn: 'Intermediate (B1)',
    descVi: 'Phụ đề EN (chạm để dịch VI), cụm từ gợi ý & nút "Bí ý" 3 hướng song ngữ.',
    descEn: 'EN captions (tap to translate VI), suggested phrases & 3-angle "Stuck?" hints.',
    autoShowViTranslation: false,
    autoShowBilingualReplies: false,
    showPhraseStrip: true,
    showC1Upgrade: false,
  },
  advanced: {
    level: 'advanced',
    cefrTag: 'B2–C1',
    labelVi: 'Khá–Giỏi (B2–C1)',
    labelEn: 'Advanced (B2–C1)',
    descVi: 'Giao diện cuộc gọi sạch, ẩn dịch mặc định, kèm thẻ nâng cấp câu chuẩn bản xứ C1.',
    descEn: 'Clean native call UI, translation hidden by default, plus C1 Rephrase upgrade cards.',
    autoShowViTranslation: false,
    autoShowBilingualReplies: false,
    showPhraseStrip: false,
    showC1Upgrade: true,
  },
};

export function cefrToSupportLevel(cefr: CefrLevel | null | undefined): SupportLevel {
  if (!cefr || cefr === 'A1' || cefr === 'A2') return 'basic';
  if (cefr === 'B1') return 'intermediate';
  return 'advanced';
}

export function loadSupportLevel(fallbackCefr?: CefrLevel | null): SupportLevel {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SUPPORT_LEVEL_STORAGE_KEY) : null;
    if (raw === 'basic' || raw === 'intermediate' || raw === 'advanced') return raw;
  } catch {
    // ignore
  }
  return cefrToSupportLevel(fallbackCefr || 'B1');
}

export function saveSupportLevel(level: SupportLevel): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SUPPORT_LEVEL_STORAGE_KEY, level);
    }
  } catch {
    // ignore
  }
}

export interface BilingualSuggestionCard {
  id: string;
  en: string;
  vi: string;
  starter: string;
  phrase: string;
}

export function buildContextualSuggestions(
  lastAiText: string,
  role: CoachRole,
  level: SupportLevel,
  interests: string[] = [],
): BilingualSuggestionCard[] {
  const lower = (lastAiText || '').toLowerCase();
  const hasInterest = interests[0] || 'my daily work';

  if (role === 'job_interview' || /experience|project|challenge|strength|weakness|tell me about/i.test(lower)) {
    return [
      {
        id: 'int-1',
        starter: 'In my previous role, I...',
        phrase: 'took ownership of',
        en:
          level === 'basic'
            ? 'In my previous job, I worked on a big project and helped my team finish on time.'
            : 'In my previous role, I took ownership of a tight deadline and aligned the team to deliver on schedule.',
        vi: 'Ở vị trí trước, tôi đã phụ trách một dự án gấp và phối hợp cùng nhóm hoàn thành đúng hạn.',
      },
      {
        id: 'int-2',
        starter: 'One measurable result was...',
        phrase: 'measurable impact',
        en:
          level === 'basic'
            ? 'The best result was that we saved time and our customers were happy.'
            : 'One measurable result was reducing rework by 20% while keeping stakeholder satisfaction high.',
        vi: 'Một kết quả đo lường được là giảm 20% việc làm lại và giữ mức độ hài lòng cao.',
      },
      {
        id: 'int-3',
        starter: 'What I learned from that is...',
        phrase: 'prioritize effectively',
        en: 'What I learned from that experience is how to communicate early and prioritize effectively.',
        vi: 'Điều tôi rút ra là cách trao đổi sớm và sắp xếp thứ tự ưu tiên hiệu quả.',
      },
    ];
  }

  if (role === 'workplace_comm' || /meeting|deadline|update|team|client|schedule/i.test(lower)) {
    return [
      {
        id: 'work-1',
        starter: 'Just to give you a quick update...',
        phrase: 'on track to',
        en: 'Just to give you a quick update, we are on track to finish the first milestone by Friday.',
        vi: 'Cập nhật nhanh với bạn là nhóm mình đang đúng tiến độ hoàn thành mốc đầu tiên vào thứ Sáu.',
      },
      {
        id: 'work-2',
        starter: 'I see your point, however...',
        phrase: 'a practical trade-off',
        en: 'I see your point; however, a practical trade-off would be launching the core feature first.',
        vi: 'Tôi hiểu ý bạn, tuy nhiên phương án cân bằng hơn là ra mắt tính năng cốt lõi trước.',
      },
      {
        id: 'work-3',
        starter: 'Could we align on...',
        phrase: 'next action items',
        en: 'Could we align on the next action items before we wrap up this call?',
        vi: 'Mình có thể thống nhất các đầu việc tiếp theo trước khi kết thúc cuộc họp không?',
      },
    ];
  }

  if (role === 'ielts_examiner' || /opinion|agree|think|future|society|environment/i.test(lower)) {
    return [
      {
        id: 'ielts-1',
        starter: 'From my perspective...',
        phrase: 'plays a pivotal role',
        en: 'From my perspective, this trend plays a pivotal role in how people connect and learn today.',
        vi: 'Theo góc nhìn của tôi, xu hướng này đóng vai trò then chốt trong cách mọi người kết nối và học tập.',
      },
      {
        id: 'ielts-2',
        starter: 'A clear example of this is...',
        phrase: 'for instance',
        en: `For instance, in ${hasInterest}, people can save hours every week by using smarter tools.`,
        vi: 'Ví dụ rõ ràng là mọi người có thể tiết kiệm hàng giờ mỗi tuần nhờ công cụ thông minh hơn.',
      },
      {
        id: 'ielts-3',
        starter: 'On the other hand...',
        phrase: 'strike a balance',
        en: 'On the other hand, we still need to strike a balance so we do not lose human connection.',
        vi: 'Mặt khác, chúng ta vẫn cần giữ sự cân bằng để không đánh mất kết nối giữa người với người.',
      },
    ];
  }

  return [
    {
      id: 'chat-1',
      starter: 'Honestly, I really enjoy...',
      phrase: 'helps me unwind',
      en:
        level === 'basic'
          ? 'Honestly, I really enjoy spending time on my hobbies because it helps me relax.'
          : 'Honestly, I really enjoy diving into my favorite hobbies after work because it helps me unwind.',
      vi: 'Thật lòng thì mình rất thích dành thời gian cho sở thích cá nhân vì nó giúp thư giãn.',
    },
    {
      id: 'chat-2',
      starter: 'That reminds me of...',
      phrase: 'a memorable moment',
      en: 'That reminds me of a memorable moment I had recently—let me tell you a quick story about it.',
      vi: 'Điều đó làm mình nhớ đến một kỷ niệm đáng nhớ gần đây—để mình kể nhanh cho bạn nghe nhé.',
    },
    {
      id: 'chat-3',
      starter: 'What about you?',
      phrase: 'curious to hear',
      en: "That's an interesting question! I'd say it depends on the day. What about you?",
      vi: 'Câu hỏi thú vị đấy! Mình nghĩ còn tùy vào từng ngày nữa. Còn bạn thì sao?',
    },
  ];
}

export type TurnQualityTier = 'excellent' | 'good' | 'polish';

export interface TurnQualityBadge {
  tier: TurnQualityTier;
  labelVi: string;
  labelEn: string;
  userSpoke: string;
  nativeVersion: string;
  explanationVi: string;
}

export function evaluateTurnQuality(
  userText: string,
  feedbackLogs: FeedbackLog[],
): TurnQualityBadge {
  const clean = (userText || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const matchingLog = feedbackLogs.find(
    (f) =>
      f.userSpoke &&
      (clean.toLowerCase().includes(f.userSpoke.toLowerCase().slice(0, 18)) ||
        f.userSpoke.toLowerCase().includes(clean.toLowerCase().slice(0, 18))),
  );

  if (matchingLog) {
    return {
      tier: 'polish',
      labelVi: 'Nên nói tự nhiên hơn',
      labelEn: 'Sound more natural',
      userSpoke: matchingLog.userSpoke || clean,
      nativeVersion: matchingLog.betterAlternative,
      explanationVi: matchingLog.explanation,
    };
  }

  const hasFillers = /\b(um+|uh+|erm+|like,\s*like)\b/i.test(clean);
  if (words.length >= 10 && !hasFillers) {
    return {
      tier: 'excellent',
      labelVi: 'Xuất sắc',
      labelEn: 'Excellent',
      userSpoke: clean,
      nativeVersion: buildC1UpgradeHeuristic(clean),
      explanationVi:
        'Câu nói rõ ràng, tự nhiên và không bị ngập ngừng! Bạn có thể tham khảo cách diễn đạt nâng cao C1 ở trên.',
    };
  }

  return {
    tier: 'good',
    labelVi: 'Khá tốt',
    labelEn: 'Good',
    userSpoke: clean,
    nativeVersion: buildC1UpgradeHeuristic(clean),
    explanationVi:
      words.length < 6
        ? 'Ý đã rõ — thử mở rộng thêm 1 lý do hoặc ví dụ ngắn (because / for example) để câu nói tự nhiên hơn.'
        : 'Diễn đạt dễ hiểu! Giảm nhẹ từ đệm và thêm cụm nối để tăng độ trôi chảy.',
  };
}

export function buildC1UpgradeHeuristic(sentence: string): string {
  const trimmed = sentence.trim();
  if (!trimmed) return '';
  const replaced = trimmed
    .replace(/\bvery good\b/gi, 'genuinely impressive')
    .replace(/\bvery important\b/gi, 'crucial')
    .replace(/\ba lot of\b/gi, 'a wide range of')
    .replace(/\bI think\b/gi, 'From my perspective,')
    .replace(/\bI want to\b/gi, "I'm aiming to")
    .replace(/\bmake sure\b/gi, 'ensure')
    .replace(/\bbecause\b/gi, 'largely because');

  if (replaced !== trimmed) return replaced;
  return `To put it concisely, ${trimmed.charAt(0).toLowerCase()}${trimmed.slice(1)}`;
}

const LOCAL_VI_FALLBACK_PATTERNS: [RegExp, string][] = [
  [/how are you|how's your day|how is it going/i, 'Hôm nay bạn thế nào? Mọi việc ổn chứ?'],
  [/tell me about yourself|introduce yourself/i, 'Hãy giới thiệu ngắn gọn về bản thân bạn nhé.'],
  [/what do you think|your opinion/i, 'Bạn nghĩ sao về điều này? Hãy chia sẻ quan điểm của bạn.'],
  [/great job|well done|nice answer|excellent/i, 'Tuyệt vời! Bạn vừa trả lời rất tốt và tự nhiên.'],
  [/can you give an example|for example/i, 'Bạn có thể đưa ra một ví dụ cụ thể không?'],
  [/what is your biggest challenge|difficult situation/i, 'Thử thách lớn nhất bạn từng gặp là gì và bạn đã xử lý ra sao?'],
  [/let's practice|ready to start|welcome/i, 'Chào mừng bạn! Mình cùng bắt đầu luyện nói nhé.'],
];

/**
 * Translates an English AI bubble to natural Vietnamese.
 * Uses user's configured AI provider when available, otherwise falls back cleanly offline.
 */
export async function translateToVietnameseContextual(
  englishText: string,
  provider?: Provider | null,
): Promise<string> {
  const clean = (englishText || '').trim();
  if (!clean) return '';

  // Try configured AI provider first if key exists
  if (provider && provider.keys.length > 0) {
    const key = cleanApiKey(provider.keys[provider.keyIndex % provider.keys.length] || provider.keys[0]);
    if (key) {
      try {
        const prompt = `Translate this English spoken coaching sentence into natural, friendly Vietnamese (1-2 concise sentences, no extra notes):\n"${clean}"`;
        if (provider.kind === 'gemini-live' || isGoogleApiKey(key)) {
          const model = provider.reportModel || 'gemini-2.5-flash';
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 180 },
            }),
          });
          if (res.ok) {
            const json = await res.json();
            const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (txt) return txt.replace(/^["']|["']$/g, '');
          }
        } else {
          const base = normalizeBaseUrl(provider.baseUrl || 'https://api.openai.com/v1');
          const res = await fetch(`${base}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify({
              model: provider.reportModel || provider.model || 'gpt-4o-mini',
              temperature: 0.2,
              max_tokens: 180,
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (res.ok) {
            const json = await res.json();
            const txt = json?.choices?.[0]?.message?.content?.trim();
            if (txt) return txt.replace(/^["']|["']$/g, '');
          }
        }
      } catch {
        // Fall through to local heuristic
      }
    }
  }

  for (const [pattern, vi] of LOCAL_VI_FALLBACK_PATTERNS) {
    if (pattern.test(clean)) return vi;
  }

  return 'Gia sư đang hỏi/phản hồi theo mạch hội thoại tiếng Anh ở trên — hãy bám vào từ khóa chính hoặc bấm "Bí ý" để xem 3 gợi ý trả lời song ngữ.';
}

const C1_C2_WORDS = new Set([
  'pivotal', 'stakeholder', 'stakeholders', 'measurable', 'prioritize', 'trade-off', 'mitigate',
  'comprehensive', 'sustainable', 'collaborative', 'initiative', 'perspective', 'consequently',
  'nonetheless', 'furthermore', 'implement', 'optimization', 'scalable', 'resilient', 'articulate',
  'diplomatic', 'consensus', 'framework', 'hypothesis', 'nuanced', 'proactively', 'streamline',
]);

const B2_WORDS = new Set([
  'experience', 'challenge', 'solution', 'improve', 'strategy', 'schedule', 'deadline', 'feedback',
  'responsible', 'communication', 'environment', 'technology', 'opportunity', 'decision', 'achieve',
  'organize', 'efficient', 'confident', 'professional', 'recommend', 'explain', 'compare', 'balance',
]);

const B1_WORDS = new Set([
  'because', 'however', 'although', 'actually', 'usually', 'recently', 'important', 'different',
  'problem', 'project', 'company', 'learning', 'practice', 'meeting', 'travel', 'culture', 'future',
]);

/**
 * Estimates CEFR A1-C2 vocabulary distribution from spoken transcript text.
 */
export function estimateVocabDistribution(text: string): Record<CefrLevel, number> {
  const tokens = (text || '')
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const unique = Array.from(new Set(tokens));
  const counts: Record<CefrLevel, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };

  for (const w of unique) {
    if (C1_C2_WORDS.has(w) || w.length >= 12) {
      if (w.length >= 13) counts.C2 += 1;
      else counts.C1 += 1;
    } else if (B2_WORDS.has(w) || w.length >= 9) {
      counts.B2 += 1;
    } else if (B1_WORDS.has(w) || w.length >= 7) {
      counts.B1 += 1;
    } else if (w.length >= 5) {
      counts.A2 += 1;
    } else {
      counts.A1 += 1;
    }
  }

  return counts;
}
