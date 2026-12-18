import {
  CoachRole,
  FeedbackLog,
  Provider,
  SessionReport,
  TranscriptEntry,
  VocabCard,
} from '../types';
import { callRoutedAI } from './model-router';

export const LEARNER_MEMORY_STORAGE_KEY = 'speakai_learner_memory_v1';

export interface MemoryMistakePattern {
  id: string;
  pattern: string;
  wrongExample: string;
  correctExample: string;
  category: 'grammar' | 'vocabulary' | 'pronunciation';
  count: number;
  lastSeenIso: string;
  masteryStreak: number;
  mastered: boolean;
}

export interface MemorySessionDigest {
  dateIso: string;
  role: CoachRole;
  topic: string;
  summaryVi: string;
  overallBand?: number;
}

export interface LearnerMemoryProfile {
  recentSessions: MemorySessionDigest[];
  recurringMistakes: MemoryMistakePattern[];
  activePhrases: string[];
  strengths: string[];
  updatedAtIso: string;
}

const MAX_SESSIONS = 5;
const MAX_MISTAKES = 10;
const MAX_ACTIVE_PHRASES = 8;

export function createEmptyLearnerMemory(): LearnerMemoryProfile {
  return {
    recentSessions: [],
    recurringMistakes: [],
    activePhrases: [],
    strengths: [],
    updatedAtIso: new Date().toISOString(),
  };
}

export function loadLearnerMemory(): LearnerMemoryProfile {
  try {
    if (typeof localStorage === 'undefined') return createEmptyLearnerMemory();
    const raw = localStorage.getItem(LEARNER_MEMORY_STORAGE_KEY);
    if (!raw) return createEmptyLearnerMemory();
    const parsed = JSON.parse(raw) as Partial<LearnerMemoryProfile>;
    return {
      recentSessions: Array.isArray(parsed.recentSessions) ? parsed.recentSessions.slice(0, MAX_SESSIONS) : [],
      recurringMistakes: Array.isArray(parsed.recurringMistakes) ? parsed.recurringMistakes.slice(0, MAX_MISTAKES) : [],
      activePhrases: Array.isArray(parsed.activePhrases) ? parsed.activePhrases.slice(0, MAX_ACTIVE_PHRASES) : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
    };
  } catch {
    return createEmptyLearnerMemory();
  }
}

export function saveLearnerMemory(profile: LearnerMemoryProfile): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LEARNER_MEMORY_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLearnerMemory(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(LEARNER_MEMORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function normalizePatternKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

/**
 * Checks whether the learner naturally used any previously tracked correct forms
 * or active phrases during the session transcript, advancing mastery streak.
 */
function checkActiveRecallMastery(
  memory: LearnerMemoryProfile,
  transcript: TranscriptEntry[],
): LearnerMemoryProfile {
  const userText = transcript
    .filter((t) => t.role === 'user')
    .map((t) => t.text.toLowerCase())
    .join(' ');

  if (!userText.trim()) return memory;

  const updatedMistakes = memory.recurringMistakes.map((m) => {
    const target = m.correctExample.toLowerCase().trim();
    if (!target || target.length < 4) return m;
    // Match exact target phrase (e.g. "depends on", "prepared for") when user said it cleanly
    const cleanTarget = target.replace(/[.,!?"]/g, '').trim();
    if (cleanTarget.length >= 4 && userText.includes(cleanTarget)) {
      const nextStreak = m.masteryStreak + 1;
      return {
        ...m,
        masteryStreak: nextStreak,
        mastered: nextStreak >= 2,
      };
    }
    return m;
  });

  return {
    ...memory,
    recurringMistakes: updatedMistakes,
  };
}

/**
 * Fast, deterministic local memory update executed right when a session finishes.
 * Works 100% offline with zero API cost.
 */
export function recordSessionToMemoryLocal(params: {
  role: CoachRole;
  topicTitle?: string;
  transcript: TranscriptEntry[];
  feedbackLogs: FeedbackLog[];
  vocabCards: VocabCard[];
  report?: SessionReport | null;
}): LearnerMemoryProfile {
  const nowIso = new Date().toISOString();
  let memory = checkActiveRecallMastery(loadLearnerMemory(), params.transcript);

  // Merge new mistakes
  const mistakeList = [...memory.recurringMistakes];
  for (const fb of params.feedbackLogs) {
    const wrong = (fb.userSpoke || '').trim();
    const correct = (fb.betterAlternative || '').trim();
    if (!wrong || !correct) continue;

    const patternText = (fb.explanation || `${wrong} -> ${correct}`).trim().slice(0, 120);
    const key = normalizePatternKey(correct);
    const existingIdx = mistakeList.findIndex(
      (m) => normalizePatternKey(m.correctExample) === key || normalizePatternKey(m.pattern) === normalizePatternKey(patternText),
    );

    if (existingIdx >= 0) {
      const existing = mistakeList[existingIdx];
      mistakeList[existingIdx] = {
        ...existing,
        count: existing.count + 1,
        lastSeenIso: nowIso,
        masteryStreak: 0,
        mastered: false,
      };
    } else {
      mistakeList.unshift({
        id: `m_${Math.random().toString(36).slice(2, 9)}`,
        pattern: patternText,
        wrongExample: wrong.slice(0, 90),
        correctExample: correct.slice(0, 90),
        category: fb.type || 'grammar',
        count: 1,
        lastSeenIso: nowIso,
        masteryStreak: 0,
        mastered: false,
      });
    }
  }

  // Prioritize unmastered frequent mistakes first
  mistakeList.sort((a, b) => {
    if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
    if (b.count !== a.count) return b.count - a.count;
    return b.lastSeenIso.localeCompare(a.lastSeenIso);
  });

  // Merge active phrases from vocabCards
  const phraseSet = new Set<string>();
  const nextPhrases: string[] = [];
  for (const v of params.vocabCards) {
    const w = (v.word || '').trim();
    if (w && !phraseSet.has(w.toLowerCase())) {
      phraseSet.add(w.toLowerCase());
      nextPhrases.push(w);
    }
  }
  for (const existingPhrase of memory.activePhrases) {
    if (!phraseSet.has(existingPhrase.toLowerCase())) {
      phraseSet.add(existingPhrase.toLowerCase());
      nextPhrases.push(existingPhrase);
    }
  }

  // Add concise session digest
  const topic = (params.topicTitle || params.role.replace(/_/g, ' ')).trim();
  const userTurns = params.transcript.filter((t) => t.role === 'user').length;
  const summaryVi =
    params.report?.improvements?.[0] ||
    (params.feedbackLogs.length > 0
      ? `Đã luyện "${topic}" (${userTurns} lượt nói), cần chú ý ${params.feedbackLogs.length} lỗi diễn đạt.`
      : `Hoàn thành buổi luyện "${topic}" (${userTurns} lượt nói).`);

  const nextSessions: MemorySessionDigest[] = [
    {
      dateIso: nowIso,
      role: params.role,
      topic,
      summaryVi: summaryVi.slice(0, 140),
      overallBand: params.report?.overallBand,
    },
    ...memory.recentSessions,
  ].slice(0, MAX_SESSIONS);

  const nextStrengths =
    params.report?.strengths && params.report.strengths.length > 0
      ? params.report.strengths.slice(0, 3)
      : memory.strengths;

  const nextMemory: LearnerMemoryProfile = {
    recentSessions: nextSessions,
    recurringMistakes: mistakeList.slice(0, MAX_MISTAKES),
    activePhrases: nextPhrases.slice(0, MAX_ACTIVE_PHRASES),
    strengths: nextStrengths,
    updatedAtIso: nowIso,
  };

  saveLearnerMemory(nextMemory);
  return nextMemory;
}

/**
 * Optional deep AI pass (runs asynchronously after report finishes) to distill
 * high-signal recurring error patterns using the 2-tier router (`deep` tier).
 */
export async function synthesizeSessionMemoryWithAI(params: {
  provider: Provider | null;
  fallbackProviders?: Provider[];
  transcript: TranscriptEntry[];
  feedbackLogs: FeedbackLog[];
}): Promise<LearnerMemoryProfile> {
  const current = loadLearnerMemory();
  const userLines = params.transcript
    .filter((t) => t.role === 'user')
    .map((t) => t.text.trim())
    .filter(Boolean);

  if (!params.provider || userLines.length < 2) {
    return current;
  }

  const prompt = [
    'Analyze this English learner transcript and extract at most 2 high-impact recurring mistakes (grammar, collocation, or phrasing) and 2 useful target phrases they should practice next time.',
    'Return ONLY valid JSON:',
    '{"mistakes":[{"pattern":"short rule in Vietnamese","wrongExample":"...","correctExample":"...","category":"grammar|vocabulary|pronunciation"}],"phrases":["phrase 1","phrase 2"]}',
    `USER UTTERANCES:\n${userLines.slice(-12).join('\n').slice(0, 2200)}`,
    params.feedbackLogs.length > 0
      ? `LOGGED FEEDBACK:\n${params.feedbackLogs
          .slice(0, 6)
          .map((f) => `${f.userSpoke} -> ${f.betterAlternative}`)
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const res = await callRoutedAI({
      tier: 'deep',
      prompt,
      provider: params.provider,
      fallbackProviders: params.fallbackProviders,
      expectJson: true,
      temperature: 0.2,
      timeoutMs: 20000,
    });

    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(res.text);
    const raw = fence ? fence[1].trim() : res.text.trim();
    const first = raw.indexOf('{');
    const last = raw.lastIndexOf('}');
    const parsed = JSON.parse(first >= 0 && last > first ? raw.slice(first, last + 1) : raw) as {
      mistakes?: Array<{
        pattern?: string;
        wrongExample?: string;
        correctExample?: string;
        category?: string;
      }>;
      phrases?: string[];
    };

    const nowIso = new Date().toISOString();
    const mergedMistakes = [...current.recurringMistakes];

    if (Array.isArray(parsed.mistakes)) {
      for (const m of parsed.mistakes.slice(0, 2)) {
        const wrong = String(m.wrongExample || '').trim();
        const correct = String(m.correctExample || '').trim();
        const pattern = String(m.pattern || '').trim();
        if (!wrong || !correct || !pattern) continue;

        const key = normalizePatternKey(correct);
        if (!mergedMistakes.some((x) => normalizePatternKey(x.correctExample) === key)) {
          mergedMistakes.unshift({
            id: `ai_${Math.random().toString(36).slice(2, 9)}`,
            pattern: pattern.slice(0, 120),
            wrongExample: wrong.slice(0, 90),
            correctExample: correct.slice(0, 90),
            category:
              m.category === 'vocabulary' || m.category === 'pronunciation'
                ? m.category
                : 'grammar',
            count: 1,
            lastSeenIso: nowIso,
            masteryStreak: 0,
            mastered: false,
          });
        }
      }
    }

    const mergedPhrases = Array.from(
      new Set([
        ...(Array.isArray(parsed.phrases) ? parsed.phrases.map((p) => String(p).trim()).filter(Boolean) : []),
        ...current.activePhrases,
      ]),
    ).slice(0, MAX_ACTIVE_PHRASES);

    const updated: LearnerMemoryProfile = {
      ...current,
      recurringMistakes: mergedMistakes.slice(0, MAX_MISTAKES),
      activePhrases: mergedPhrases,
      updatedAtIso: nowIso,
    };
    saveLearnerMemory(updated);
    return updated;
  } catch {
    return current;
  }
}

/**
 * Generates a concise Active-Recall Coaching Directive injected into the live
 * tutor's system prompt so the AI naturally tests past weak spots & target phrases.
 */
export function buildActiveRecallDirective(memory?: LearnerMemoryProfile): string {
  const profile = memory ?? loadLearnerMemory();
  const activeMistakes = profile.recurringMistakes.filter((m) => !m.mastered).slice(0, 2);
  const targetPhrases = profile.activePhrases.slice(0, 3);
  const lastSession = profile.recentSessions[0];

  if (activeMistakes.length === 0 && targetPhrases.length === 0 && !lastSession) {
    return '';
  }

  const lines: string[] = [
    'LEARNER MEMORY & ACTIVE-RECALL COACHING (PERSONALIZATION):',
  ];

  if (lastSession) {
    lines.push(`- Last practiced: "${lastSession.topic}" (${lastSession.summaryVi})`);
  }

  if (activeMistakes.length > 0) {
    lines.push('- Recurring mistakes to actively re-test naturally during this call:');
    for (const m of activeMistakes) {
      lines.push(`  * Avoid "${m.wrongExample}" -> guide learner to use "${m.correctExample}" (${m.pattern})`);
    }
    lines.push(
      '- Coaching rule: Subtly steer 1-2 questions so the learner gets a chance to use those corrected structures. If they use it correctly, give brief, warm praise!',
    );
  }

  if (targetPhrases.length > 0) {
    lines.push(`- Recently learned phrases to encourage using naturally: ${targetPhrases.join(', ')}`);
  }

  return lines.join('\n');
}
