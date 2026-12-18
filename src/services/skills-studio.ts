import { FeedbackLog, Provider, SupportLevel, VocabCard } from '../types';
import { callRoutedAI } from './model-router';
import { loadLearnerMemory, recordSessionToMemoryLocal } from './learner-memory';
import { sanitizeAiText } from '../utils/transcript-sanitizer';

export type SkillStudioTab = 'listening' | 'reading' | 'writing' | 'gemini_analyze';
export type WritingTaskKind = 'email' | 'slack' | 'interview' | 'journal';

export interface SkillPhraseItem {
  word: string;
  phonetic: string;
  viMeaning: string;
  example: string;
}

export interface ListeningLine {
  speaker: string;
  en: string;
  vi: string;
  blankWord: string;
  hintVi: string;
}

export interface ListeningLesson {
  title: string;
  topic: string;
  level: string;
  lines: ListeningLine[];
  keyPhrases: SkillPhraseItem[];
}

export interface ReadingParagraph {
  en: string;
  vi: string;
}

export interface ReadingQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explainVi: string;
}

export interface ReadingLesson {
  title: string;
  level: string;
  wovenWords: string[];
  paragraphs: ReadingParagraph[];
  questions: ReadingQuestion[];
  goldenPhrases: SkillPhraseItem[];
}

export interface WritingCorrection {
  original: string;
  improved: string;
  explainVi: string;
}

export interface WritingEvaluation {
  overallScore: number;
  cefrEstimate: string;
  naturalVersion: string;
  nativeVersion: string;
  corrections: WritingCorrection[];
  summaryVi: string;
  keyPhrases: SkillPhraseItem[];
}

export interface GeminiProTranscriptAnalysis {
  userWordCount: number;
  fillerCounts: Record<string, number>;
  totalFillers: number;
  overallScore: number;
  cefrEstimate: string;
  strengthsVi: string[];
  corrections: WritingCorrection[];
  extractedVocab: SkillPhraseItem[];
  nextSessionNote: string;
  summaryVi: string;
}

function levelCode(level: SupportLevel): string {
  if (level === 'basic') return 'A2';
  if (level === 'intermediate') return 'B1';
  return 'B2-C1';
}

function extractJsonObject<T>(raw: string): T {
  const trimmed = (raw || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fence ? fence[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  const slice = first !== -1 && last > first ? candidate.slice(first, last + 1) : candidate;
  return JSON.parse(slice) as T;
}

function normalizePhrases(raw: unknown): SkillPhraseItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SkillPhraseItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const word = String(o.word || '').trim();
    const viMeaning = String(o.viMeaning || '').trim();
    if (!word || !viMeaning) continue;
    out.push({
      word,
      phonetic: String(o.phonetic || '').trim(),
      viMeaning,
      example: sanitizeAiText(String(o.example || '')),
    });
    if (out.length >= 4) break;
  }
  return out;
}

export function countFillerWords(text: string): {
  fillerCounts: Record<string, number>;
  totalFillers: number;
  wordCount: number;
} {
  const lower = (text || '').toLowerCase();
  const words = lower.match(/[a-z']+/g) || [];
  const patterns: Array<[string, RegExp]> = [
    ['um', /\bum+\b/g],
    ['uh', /\buh+\b/g],
    ['like', /\blike\b/g],
    ['you know', /\byou know\b/g],
    ['actually', /\bactually\b/g],
    ['basically', /\bbasically\b/g],
  ];
  const fillerCounts: Record<string, number> = {};
  let totalFillers = 0;
  for (const [label, regex] of patterns) {
    const matches = lower.match(regex);
    if (matches && matches.length > 0) {
      fillerCounts[label] = matches.length;
      totalFillers += matches.length;
    }
  }
  return { fillerCounts, totalFillers, wordCount: words.length };
}

/**
 * Generates an interactive Active Listening + Fill-in-the-blank dictation lesson.
 */
export async function generateListeningLesson(options: {
  topic: string;
  supportLevel: SupportLevel;
  provider: Provider | null;
  fallbackProviders?: Provider[];
}): Promise<ListeningLesson> {
  const cefr = levelCode(options.supportLevel);
  const prompt = [
    `Create a practical, natural spoken English Listening & Dictation exercise at CEFR ${cefr} about: "${options.topic}".`,
    'Write 5 short, natural spoken lines (dialogue between 2 colleagues/friends or short monologue).',
    'For EACH line, choose 1 important word or short phrase (1-2 words, exact substring of `en`) as `blankWord` that Vietnamese learners often miss (linking, endings, phrasal verbs, or key vocabulary).',
    'Return ONLY valid JSON:',
    '{',
    '  "title": "Short catchy title",',
    '  "lines": [',
    '    {"speaker": "Alex", "en": "Full natural sentence.", "vi": "Dịch tiếng Việt tự nhiên.", "blankWord": "exact substring from en", "hintVi": "gợi ý nghĩa tiếng Việt 2-4 chữ"}',
    '  ],',
    '  "keyPhrases": [',
    '    {"word": "useful phrase", "phonetic": "/IPA/", "viMeaning": "nghĩa tiếng Việt", "example": "Short example sentence."}',
    '  ]',
    '}',
  ].join('\n');

  const res = await callRoutedAI({
    tier: 'fast',
    prompt,
    provider: options.provider,
    fallbackProviders: options.fallbackProviders,
    expectJson: true,
    temperature: 0.5,
    maxOutputTokens: 1400,
    timeoutMs: 18000,
  });

  const parsed = extractJsonObject<{
    title?: string;
    lines?: Array<Record<string, unknown>>;
    keyPhrases?: unknown;
  }>(res.text);

  const lines: ListeningLine[] = [];
  if (Array.isArray(parsed.lines)) {
    for (const item of parsed.lines.slice(0, 6)) {
      const en = sanitizeAiText(String(item.en || ''));
      const vi = String(item.vi || '').trim();
      let blankWord = String(item.blankWord || '').trim();
      if (!en) continue;
      // Ensure blankWord actually exists in en (case-insensitive)
      if (!blankWord || !en.toLowerCase().includes(blankWord.toLowerCase())) {
        const words = en.replace(/[^a-zA-Z\s'-]/g, '').split(/\s+/).filter((w) => w.length >= 4);
        blankWord = words[Math.floor(words.length / 2)] || en.split(/\s+/)[0] || '';
      }
      lines.push({
        speaker: String(item.speaker || 'Speaker').trim(),
        en,
        vi,
        blankWord,
        hintVi: String(item.hintVi || '').trim(),
      });
    }
  }

  if (lines.length === 0) {
    throw new Error('Không tạo được bài nghe hợp lệ.');
  }

  return {
    title: String(parsed.title || options.topic).trim(),
    topic: options.topic,
    level: cefr,
    lines,
    keyPhrases: normalizePhrases(parsed.keyPhrases),
  };
}

/**
 * Generates an i+1 Reading lesson that weaves in the learner's active memory phrases & vocab.
 */
export async function generateReadingLesson(options: {
  topic: string;
  supportLevel: SupportLevel;
  vocabCards: VocabCard[];
  provider: Provider | null;
  fallbackProviders?: Provider[];
}): Promise<ReadingLesson> {
  const cefr = levelCode(options.supportLevel);
  const memory = loadLearnerMemory();
  const targetPool = Array.from(
    new Set([
      ...memory.activePhrases.slice(0, 3),
      ...options.vocabCards.slice(0, 4).map((v) => v.word),
    ]),
  )
    .filter(Boolean)
    .slice(0, 4);

  const weaveInstruction =
    targetPool.length > 0
      ? `Naturally weave in at least 2 of these learner vocabulary items: ${targetPool.join(', ')}. List the ones you actually used in "wovenWords".`
      : 'Set "wovenWords" to an empty array [].';

  const prompt = [
    `Create an engaging, practical English Reading article (150-210 words, 3 short paragraphs) at CEFR ${cefr} (i+1 level) about: "${options.topic}".`,
    weaveInstruction,
    'Include 2 multiple-choice comprehension questions (3 options each) and 3 golden phrases the learner can reuse in speaking.',
    'Return ONLY valid JSON:',
    '{',
    '  "title": "Engaging English title",',
    '  "wovenWords": ["word1"],',
    '  "paragraphs": [{"en": "Paragraph in natural English.", "vi": "Bản dịch tiếng Việt mượt mà."}],',
    '  "questions": [{"question": "Comprehension question in English?", "options": ["Option A", "Option B", "Option C"], "answerIndex": 0, "explainVi": "Giải thích ngắn gọn bằng tiếng Việt."}],',
    '  "goldenPhrases": [{"word": "high-value phrase", "phonetic": "/IPA/", "viMeaning": "nghĩa tiếng Việt", "example": "Short speaking example."}]',
    '}',
  ].join('\n');

  const res = await callRoutedAI({
    tier: 'fast',
    prompt,
    provider: options.provider,
    fallbackProviders: options.fallbackProviders,
    expectJson: true,
    temperature: 0.45,
    maxOutputTokens: 1800,
    timeoutMs: 20000,
  });

  const parsed = extractJsonObject<{
    title?: string;
    wovenWords?: unknown;
    paragraphs?: Array<Record<string, unknown>>;
    questions?: Array<Record<string, unknown>>;
    goldenPhrases?: unknown;
  }>(res.text);

  const paragraphs: ReadingParagraph[] = (Array.isArray(parsed.paragraphs) ? parsed.paragraphs : [])
    .map((p) => ({
      en: sanitizeAiText(String(p.en || '')),
      vi: String(p.vi || '').trim(),
    }))
    .filter((p) => p.en.length > 10);

  if (paragraphs.length === 0) {
    throw new Error('Không tạo được bài đọc hợp lệ.');
  }

  const questions: ReadingQuestion[] = (Array.isArray(parsed.questions) ? parsed.questions : [])
    .slice(0, 3)
    .map((q) => {
      const opts = Array.isArray(q.options) ? q.options.map((o) => String(o).trim()).filter(Boolean) : [];
      const ans = Number(q.answerIndex);
      return {
        question: String(q.question || '').trim(),
        options: opts.slice(0, 4),
        answerIndex: Number.isFinite(ans) && ans >= 0 && ans < opts.length ? ans : 0,
        explainVi: String(q.explainVi || '').trim(),
      };
    })
    .filter((q) => q.question && q.options.length >= 2);

  return {
    title: String(parsed.title || options.topic).trim(),
    level: cefr,
    wovenWords: Array.isArray(parsed.wovenWords)
      ? parsed.wovenWords.map((w) => String(w).trim()).filter(Boolean)
      : [],
    paragraphs,
    questions,
    goldenPhrases: normalizePhrases(parsed.goldenPhrases),
  };
}

/**
 * Evaluates a learner's writing using `deep` tier AI and records mistakes to Learner Memory.
 */
export async function evaluateWritingSubmission(options: {
  text: string;
  taskKind: WritingTaskKind;
  taskPrompt?: string;
  supportLevel: SupportLevel;
  provider: Provider | null;
  fallbackProviders?: Provider[];
}): Promise<WritingEvaluation> {
  const cefr = levelCode(options.supportLevel);
  const prompt = [
    `You are an expert English Writing Coach for Vietnamese learners (target CEFR ${cefr}).`,
    `Task type: ${options.taskKind}. ${options.taskPrompt ? `Prompt: "${options.taskPrompt}"` : ''}`,
    `Learner writing:\n"""\n${options.text.trim().slice(0, 2200)}\n"""`,
    'Grade and upgrade the writing. Keep explanations concise in natural Vietnamese.',
    'Return ONLY valid JSON:',
    '{',
    '  "overallScore": 78,',
    '  "cefrEstimate": "B1+",',
    '  "naturalVersion": "A clean, natural everyday B2 version preserving the learner\'s exact meaning.",',
    '  "nativeVersion": "A polished, professional C1/Native version.",',
    '  "corrections": [{"original": "exact wrong/awkward phrase", "improved": "better English phrase", "explainVi": "1 câu giải thích ngắn tiếng Việt"}],',
    '  "summaryVi": "2 câu nhận xét ngắn gọn bằng tiếng Việt về điểm mạnh và điểm cần sửa.",',
    '  "keyPhrases": [{"word": "upgraded phrase", "phonetic": "/IPA/", "viMeaning": "nghĩa tiếng Việt", "example": "Example sentence."}]',
    '}',
  ].join('\n');

  const res = await callRoutedAI({
    tier: 'deep',
    prompt,
    provider: options.provider,
    fallbackProviders: options.fallbackProviders,
    expectJson: true,
    temperature: 0.25,
    maxOutputTokens: 1600,
    timeoutMs: 25000,
  });

  const parsed = extractJsonObject<Record<string, unknown>>(res.text);
  const corrections: WritingCorrection[] = (Array.isArray(parsed.corrections) ? parsed.corrections : [])
    .slice(0, 6)
    .map((c: Record<string, unknown>) => ({
      original: String(c.original || '').trim(),
      improved: String(c.improved || '').trim(),
      explainVi: String(c.explainVi || '').trim(),
    }))
    .filter((c) => c.original && c.improved);

  const evaluation: WritingEvaluation = {
    overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 72))),
    cefrEstimate: String(parsed.cefrEstimate || cefr).trim(),
    naturalVersion: sanitizeAiText(String(parsed.naturalVersion || '')),
    nativeVersion: sanitizeAiText(String(parsed.nativeVersion || '')),
    corrections,
    summaryVi: String(parsed.summaryVi || 'Bài viết đã rõ ý, hãy xem bản nâng cấp bên dưới.').trim(),
    keyPhrases: normalizePhrases(parsed.keyPhrases),
  };

  // Feed writing mistakes directly into Active-Recall Learner Memory
  if (corrections.length > 0) {
    const fbLogs: FeedbackLog[] = corrections.map((c, idx) => ({
      id: `w_${Date.now()}_${idx}`,
      userSpoke: c.original,
      betterAlternative: c.improved,
      explanation: c.explainVi,
      type: 'grammar',
      timestamp: new Date().toLocaleTimeString(),
    }));
    recordSessionToMemoryLocal({
      role: 'workplace_comm',
      topicTitle: `Viết (${options.taskKind})`,
      transcript: [{ id: 'w1', role: 'user', text: options.text.slice(0, 400), done: true }],
      feedbackLogs: fbLogs,
      vocabCards: [],
    });
  }

  return evaluation;
}

/**
 * Analyzes a pasted transcript from Gemini Live (Pro) to give Fluently-style feedback,
 * filler word counts, flashcards, and a copyable coaching note for the next Gemini Pro session.
 */
export async function analyzeGeminiProTranscript(options: {
  rawTranscript: string;
  supportLevel: SupportLevel;
  provider: Provider | null;
  fallbackProviders?: Provider[];
}): Promise<GeminiProTranscriptAnalysis> {
  const cleaned = options.rawTranscript.trim();
  if (cleaned.length < 15) {
    throw new Error('Hãy dán ít nhất 1–2 câu từ buổi nói trên Gemini Pro.');
  }

  const { fillerCounts, totalFillers, wordCount } = countFillerWords(cleaned);
  const cefr = levelCode(options.supportLevel);

  const prompt = [
    `You are a senior English Speaking Analyst reviewing a conversation transcript pasted from the learner's Gemini Live Pro speaking session (target CEFR ${cefr}).`,
    'Identify ONLY the learner\'s utterances (ignore the AI tutor\'s lines if both are present).',
    'Give sharp, practical Vietnamese feedback, top 3-5 phrasing/grammar upgrades, 3 useful vocabulary cards, and a 2-sentence English instruction ("nextSessionNote") the learner can paste into their next Gemini Live Pro call to practice fixing today\'s weak spots.',
    `TRANSCRIPT:\n"""\n${cleaned.slice(0, 5000)}\n"""`,
    'Return ONLY valid JSON:',
    '{',
    '  "overallScore": 76,',
    '  "cefrEstimate": "B1+",',
    '  "strengthsVi": ["Điểm mạnh 1 (VI)", "Điểm mạnh 2 (VI)"],',
    '  "corrections": [{"original": "câu bạn nói", "improved": "câu tự nhiên hơn (EN)", "explainVi": "giải thích ngắn (VI)"}],',
    '  "extractedVocab": [{"word": "cụm từ đắt", "phonetic": "/IPA/", "viMeaning": "nghĩa tiếng Việt", "example": "Example sentence."}],',
    '  "nextSessionNote": "In today\'s call, please help me fix these 2 habits from my last session: ...",',
    '  "summaryVi": "2 câu tóm tắt ngắn gọn kết quả buổi nói."',
    '}',
  ].join('\n');

  const res = await callRoutedAI({
    tier: 'deep',
    prompt,
    provider: options.provider,
    fallbackProviders: options.fallbackProviders,
    expectJson: true,
    temperature: 0.25,
    maxOutputTokens: 1800,
    timeoutMs: 28000,
  });

  const parsed = extractJsonObject<Record<string, unknown>>(res.text);
  const corrections: WritingCorrection[] = (Array.isArray(parsed.corrections) ? parsed.corrections : [])
    .slice(0, 6)
    .map((c: Record<string, unknown>) => ({
      original: String(c.original || '').trim(),
      improved: String(c.improved || '').trim(),
      explainVi: String(c.explainVi || '').trim(),
    }))
    .filter((c) => c.original && c.improved);

  const extractedVocab = normalizePhrases(parsed.extractedVocab);
  const result: GeminiProTranscriptAnalysis = {
    userWordCount: wordCount,
    fillerCounts,
    totalFillers,
    overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 74))),
    cefrEstimate: String(parsed.cefrEstimate || cefr).trim(),
    strengthsVi: Array.isArray(parsed.strengthsVi)
      ? parsed.strengthsVi.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [],
    corrections,
    extractedVocab,
    nextSessionNote: sanitizeAiText(String(parsed.nextSessionNote || '')),
    summaryVi: String(parsed.summaryVi || 'Đã phân tích xong buổi nói từ Gemini Pro.').trim(),
  };

  // Update Active-Recall Learner Memory so both the app and future notes stay in sync
  const fbLogs: FeedbackLog[] = corrections.map((c, idx) => ({
    id: `gp_${Date.now()}_${idx}`,
    userSpoke: c.original,
    betterAlternative: c.improved,
    explanation: c.explainVi,
    type: 'grammar',
    timestamp: new Date().toLocaleTimeString(),
  }));
  recordSessionToMemoryLocal({
    role: 'friendly_chat',
    topicTitle: 'Gemini Live Pro Session',
    transcript: [{ id: 'gp1', role: 'user', text: cleaned.slice(0, 500), done: true }],
    feedbackLogs: fbLogs,
    vocabCards: extractedVocab.map((v, i) => ({
      id: `gpv_${Date.now()}_${i}`,
      word: v.word,
      phonetic: v.phonetic,
      definition: v.viMeaning,
      contextSentence: v.example,
      timestamp: new Date().toLocaleTimeString(),
    })),
  });

  return result;
}
