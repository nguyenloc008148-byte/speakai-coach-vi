import { VocabCard } from '../types';

export interface TargetWordItem {
  id: string;
  word: string;
  phonetic: string;
  viMeaning: string;
  level: 'A2' | 'B1' | 'B2' | 'C1';
  example: string;
}

export interface VocabTopicPack {
  id: string;
  titleVi: string;
  subtitleVi: string;
  emoji: string;
  words: TargetWordItem[];
}

const IRREGULAR_FORMS: Record<string, string[]> = {
  take: ['took', 'taken', 'taking', 'takes'],
  make: ['made', 'making', 'makes'],
  get: ['got', 'gotten', 'getting', 'gets'],
  give: ['gave', 'given', 'giving', 'gives'],
  go: ['went', 'gone', 'going', 'goes'],
  come: ['came', 'coming', 'comes'],
  feel: ['felt', 'feeling', 'feels'],
  find: ['found', 'finding', 'finds'],
  keep: ['kept', 'keeping', 'keeps'],
  build: ['built', 'building', 'builds'],
  speak: ['spoke', 'spoken', 'speaking', 'speaks'],
  write: ['wrote', 'written', 'writing', 'writes'],
  run: ['ran', 'running', 'runs'],
  bring: ['brought', 'bringing', 'brings'],
  set: ['setting', 'sets'],
  put: ['putting', 'puts'],
  meet: ['met', 'meeting', 'meets'],
  deal: ['dealt', 'dealing', 'deals'],
  break: ['broke', 'broken', 'breaking', 'breaks'],
  catch: ['caught', 'catching', 'catches'],
  hold: ['held', 'holding', 'holds'],
  stand: ['stood', 'standing', 'stands'],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generates common morphological variants (plural, -s/-es, -ed/-d, -ing, -ies/-ied, irregulars)
 * for a single English word token so Target Words Bar detects natural spoken conjugations.
 */
function buildWordVariants(rawToken: string): string[] {
  const token = rawToken.toLowerCase().replace(/[^a-z'-]/g, '');
  if (!token) return [];

  const variants = new Set<string>([token]);

  if (IRREGULAR_FORMS[token]) {
    for (const form of IRREGULAR_FORMS[token]) variants.add(form);
  }

  // Regular plural / 3rd person / past / participle
  variants.add(`${token}s`);
  variants.add(`${token}es`);
  variants.add(`${token}ed`);
  variants.add(`${token}ing`);

  if (token.endsWith('e') && token.length > 2) {
    const stem = token.slice(0, -1);
    variants.add(`${token}d`);
    variants.add(`${stem}ing`);
    variants.add(`${stem}ed`);
  }

  if (token.endsWith('y') && token.length > 2 && !/[aeiou]y$/.test(token)) {
    const stem = token.slice(0, -1);
    variants.add(`${stem}ies`);
    variants.add(`${stem}ied`);
  }

  // Handle base form if target word itself ends in -ed or -ing (e.g., "overwhelmed" -> "overwhelm", "overwhelming")
  if (token.endsWith('ed') && token.length > 4) {
    const base = token.slice(0, -2);
    variants.add(base);
    variants.add(`${base}e`);
    variants.add(`${base}ing`);
    variants.add(`${base}s`);
  } else if (token.endsWith('ing') && token.length > 5) {
    const base = token.slice(0, -3);
    variants.add(base);
    variants.add(`${base}e`);
    variants.add(`${base}ed`);
    variants.add(`${base}s`);
  }

  // Consonant doubling for short CVC verbs (e.g. "plan" -> "planned", "planning")
  if (/[^aeiou][aeiou][bcdfgmnprtvz]$/.test(token) && token.length <= 6) {
    const last = token.slice(-1);
    variants.add(`${token}${last}ed`);
    variants.add(`${token}${last}ing`);
  }

  return Array.from(variants);
}

/**
 * Checks whether a spoken English transcript uses a target word or multi-word phrase
 * (e.g. "prepare for" matches "I am preparing for my exam", "prepared for", etc.).
 */
export function matchesTargetWord(transcriptText: string, targetWord: string): boolean {
  const cleanTranscript = (transcriptText || '').toLowerCase();
  const cleanTarget = (targetWord || '').trim().toLowerCase();
  if (!cleanTranscript || !cleanTarget) return false;

  const targetTokens = cleanTarget.split(/\s+/).filter(Boolean);
  if (targetTokens.length === 0) return false;

  if (targetTokens.length === 1) {
    const variants = buildWordVariants(targetTokens[0]);
    if (variants.length === 0) return false;
    const pattern = new RegExp(`\\b(?:${variants.map(escapeRegExp).join('|')})\\b`, 'i');
    return pattern.test(cleanTranscript);
  }

  // Multi-word phrase: allow conjugated forms on the first word (e.g. "prepare for" -> "preparing for")
  // and optional 1 filler word between words for natural spoken phrasing
  const firstVariants = buildWordVariants(targetTokens[0]);
  const restPatterns = targetTokens.slice(1).map((tok) => {
    const vars = buildWordVariants(tok);
    return `(?:${vars.map(escapeRegExp).join('|')})`;
  });

  const phraseRegex = new RegExp(
    `\\b(?:${firstVariants.map(escapeRegExp).join('|')})(?:\\s+\\w+)?\\s+${restPatterns.join('\\s+')}\\b`,
    'i',
  );
  return phraseRegex.test(cleanTranscript);
}

/**
 * Returns the IDs of all target words that have been spoken in the given user transcript texts.
 */
export function detectSpokenTargetWords(
  userUtterances: string[],
  targetWords: TargetWordItem[],
): string[] {
  if (userUtterances.length === 0 || targetWords.length === 0) return [];
  const combined = userUtterances.join(' ');
  return targetWords
    .filter((item) => matchesTargetWord(combined, item.word))
    .map((item) => item.id);
}

export const VOCAB_TOPIC_PACKS: VocabTopicPack[] = [
  {
    id: 'work_interview',
    titleVi: 'Công việc & Phỏng vấn',
    subtitleVi: 'Trả lời tự tin, chuyên nghiệp hơn',
    emoji: '💼',
    words: [
      {
        id: 'work-prioritize',
        word: 'prioritize',
        phonetic: '/praɪˈɒr.ə.taɪz/',
        viMeaning: 'ưu tiên sắp xếp thứ tự quan trọng',
        level: 'B2',
        example: 'I usually prioritize urgent tasks in the morning.',
      },
      {
        id: 'work-collaborate',
        word: 'collaborate',
        phonetic: '/kəˈlæb.ə.reɪt/',
        viMeaning: 'phối hợp, cộng tác cùng nhau',
        level: 'B2',
        example: 'I love to collaborate with designers and engineers.',
      },
      {
        id: 'work-deadline',
        word: 'meet a deadline',
        phonetic: '/miːt ə ˈded.laɪn/',
        viMeaning: 'hoàn thành đúng hạn chót',
        level: 'B1',
        example: 'We worked together to meet a tight deadline.',
      },
      {
        id: 'work-ownership',
        word: 'take ownership',
        phonetic: '/teɪk ˈəʊ.nə.ʃɪp/',
        viMeaning: 'chủ động nhận trách nhiệm',
        level: 'C1',
        example: 'I decided to take ownership of the client onboarding flow.',
      },
    ],
  },
  {
    id: 'daily_life',
    titleVi: 'Đời sống hàng ngày',
    subtitleVi: 'Nói chuyện tự nhiên như người bản xứ',
    emoji: '☕',
    words: [
      {
        id: 'daily-unwind',
        word: 'unwind',
        phonetic: '/ʌnˈwaɪnd/',
        viMeaning: 'thư giãn, xả hơi sau ngày dài',
        level: 'B2',
        example: 'Listening to acoustic music helps me unwind after work.',
      },
      {
        id: 'daily-routine',
        word: 'stick to a routine',
        phonetic: '/stɪk tuː ə ruːˈtiːn/',
        viMeaning: 'duy trì thói quen đều đặn',
        level: 'B1',
        example: 'I try to stick to a morning routine even on weekends.',
      },
      {
        id: 'daily-catchup',
        word: 'catch up with',
        phonetic: '/kætʃ ʌp wɪð/',
        viMeaning: 'gặp gỡ, trò chuyện cập nhật tình hình',
        level: 'B1',
        example: 'I met my college friend to catch up over coffee.',
      },
      {
        id: 'daily-overwhelmed',
        word: 'overwhelmed',
        phonetic: '/ˌəʊ.vəˈwelmd/',
        viMeaning: 'choáng ngợp, quá tải áp lực',
        level: 'B2',
        example: 'Sometimes I feel overwhelmed when I have too many chores.',
      },
    ],
  },
  {
    id: 'study_exams',
    titleVi: 'Học tập & Thi cử',
    subtitleVi: 'Diễn đạt rõ ràng khi nói về ôn thi',
    emoji: '📚',
    words: [
      {
        id: 'study-prepare',
        word: 'prepare for',
        phonetic: '/prɪˈpeər fɔːr/',
        viMeaning: 'chuẩn bị cho (kỳ thi, bài thuyết trình)',
        level: 'B1',
        example: 'I am preparing for my university entrance exam.',
      },
      {
        id: 'study-concentrate',
        word: 'concentrate on',
        phonetic: '/ˈkɒn.sən.treɪt ɒn/',
        viMeaning: 'tập trung cao độ vào việc gì',
        level: 'B1',
        example: 'A quiet cafe helps me concentrate on my reading.',
      },
      {
        id: 'study-admission',
        word: 'admission',
        phonetic: '/ədˈmɪʃ.ən/',
        viMeaning: 'sự trúng tuyển, nhập học',
        level: 'B2',
        example: 'She worked hard to get admission to her dream university.',
      },
      {
        id: 'study-manage-time',
        word: 'manage my time',
        phonetic: '/ˈmæn.ɪdʒ maɪ taɪm/',
        viMeaning: 'quản lý thời gian hiệu quả',
        level: 'B1',
        example: 'Making a daily checklist helps me manage my time better.',
      },
    ],
  },
  {
    id: 'travel',
    titleVi: 'Du lịch & Khám phá',
    subtitleVi: 'Tự tin giao tiếp khi đi nước ngoài',
    emoji: '✈️',
    words: [
      {
        id: 'travel-itinerary',
        word: 'itinerary',
        phonetic: '/aɪˈtɪn.ər.ər.i/',
        viMeaning: 'lịch trình chuyến đi',
        level: 'B2',
        example: 'We planned a relaxed three-day itinerary in Da Nang.',
      },
      {
        id: 'travel-local-cuisine',
        word: 'local cuisine',
        phonetic: '/ˈləʊ.kəl kwɪˈziːn/',
        viMeaning: 'ẩm thực địa phương',
        level: 'B1',
        example: 'My favorite part of traveling is trying local cuisine.',
      },
      {
        id: 'travel-breathtaking',
        word: 'breathtaking',
        phonetic: '/ˈbreθˌteɪ.kɪŋ/',
        viMeaning: 'đẹp ngoạn mục, nghẹt thở',
        level: 'B2',
        example: 'The sunset view from the mountain was breathtaking.',
      },
      {
        id: 'travel-get-around',
        word: 'get around',
        phonetic: '/ɡet əˈraʊnd/',
        viMeaning: 'đi lại, di chuyển quanh thành phố',
        level: 'B1',
        example: 'It is easy to get around Tokyo by subway.',
      },
    ],
  },
];

export function vocabCardsToTargetWords(cards: VocabCard[], limit = 4): TargetWordItem[] {
  return cards.slice(0, limit).map((c) => ({
    id: `saved-${c.id}`,
    word: c.word,
    phonetic: c.phonetic || '',
    viMeaning: c.definition,
    level: 'B1',
    example: c.contextSentence || `Try using "${c.word}" in a natural sentence.`,
  }));
}

export function buildVocabActivationPrompt(
  tutorName: string,
  topicTitle: string,
  words: TargetWordItem[],
): string {
  const list = words.map((w, i) => `${i + 1}. "${w.word}" (${w.viMeaning})`).join('\n');
  return [
    `You are ${tutorName}, an encouraging Fluently-style AI English Vocabulary Coach.`,
    `Topic: "${topicTitle}".`,
    `The learner's goal is to actively use these ${words.length} target words/phrases naturally in conversation:`,
    list,
    'Rules:',
    '- Ask short, engaging, open-ended questions (1-2 sentences each) that naturally invite the learner to use one target word at a time.',
    '- Start immediately with a warm greeting and a question that invites the FIRST target word.',
    '- Whenever the learner uses one of the target words, briefly praise them and smoothly guide the next question toward an unused target word.',
    '- Keep responses concise, natural, and encouraging. Never print internal thoughts or markdown headers.',
  ].join('\n');
}
