import {
  FeedbackLog,
  SessionReport,
  SessionStats,
  TranscriptEntry,
  VocabCard,
} from '../types';
import { analyzeFluency } from './shadowing';

export type SkillId =
  | 'pronunciation'
  | 'accent'
  | 'speed'
  | 'accuracy'
  | 'vocabulary'
  | 'coherence'
  | 'interaction'
  | 'confidence';

export interface SkillMetric {
  id: SkillId;
  labelVi: string;
  labelFa: string;
  labelEn: string;
  shortVi: string;
  shortFa: string;
  shortEn: string;
  score: number; // 0..100
  band: number; // 0..9.0 (0.5 steps)
  statusVi: string;
  statusFa: string;
  statusEn: string;
  color: 'emerald' | 'cyan' | 'indigo' | 'amber' | 'rose';
  detailVi: string;
  detailFa: string;
  detailEn: string;
}

export interface SessionAnalytics {
  overallBand: number;
  overallScore100: number;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  cefrTitleVi: string;
  cefrTitleFa: string;
  cefrTitleEn: string;
  wpm: number;
  paceStatus: 'slow' | 'moderate' | 'ideal' | 'fast';
  paceLabelVi: string;
  paceLabelFa: string;
  paceLabelEn: string;
  fillerCount: number;
  topFillers: string[];
  userWordCount: number;
  aiWordCount: number;
  userTurns: number;
  aiTurns: number;
  avgWordsPerTurn: number;
  longestTurnWords: number;
  userSharePct: number;
  aiSharePct: number;
  uniqueWordsCount: number;
  lexicalDiversityPct: number;
  advancedWordsCount: number;
  topAdvancedWords: string[];
  discourseMarkersUsed: string[];
  errorBreakdown: {
    grammar: number;
    vocabulary: number;
    pronunciation: number;
    total: number;
    accuracyPct: number;
  };
  skills: SkillMetric[];
  radarSkills: SkillMetric[]; // 6 core axes for the hexagonal radar chart
  strengthsVi: string[];
  strengthsFa: string[];
  strengthsEn: string[];
  actionPlanVi: string[];
  actionPlanFa: string[];
  actionPlanEn: string[];
}

const DISCOURSE_MARKERS = [
  'however',
  'moreover',
  'furthermore',
  'therefore',
  'consequently',
  'nevertheless',
  'nonetheless',
  'although',
  'even though',
  'whereas',
  'while',
  'on the other hand',
  'in addition',
  'for example',
  'for instance',
  'in fact',
  'actually',
  'basically',
  'personally',
  'in my opinion',
  'from my perspective',
  'as a result',
  'overall',
  'specifically',
  'especially',
  'meanwhile',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'not', 'are', 'from',
  'your', 'all', 'have', 'new', 'more', 'an', 'was', 'we', 'will', 'home',
  'can', 'us', 'about', 'if', 'page', 'my', 'has', 'but', 'our', 'one',
  'other', 'do', 'no', 'time', 'they', 'he', 'she', 'it', 'in', 'on', 'at',
  'to', 'of', 'is', 'be', 'as', 'or', 'by', 'so', 'up', 'out', 'what',
  'who', 'when', 'where', 'why', 'how', 'yes', 'yeah', 'okay', 'ok', 'well',
  'like', 'just', 'very', 'really', 'think', 'know', 'want', 'good', 'going',
]);

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundBand(val: number): number {
  return clamp(Math.round(val * 2) / 2, 1.0, 9.0);
}

function scoreToBand(score: number): number {
  const raw = 3.5 + (clamp(score, 0, 100) / 100) * 5.5;
  return roundBand(raw);
}

function bandToScore(band: number): number {
  return Math.round(clamp(((band - 3.0) / 6.0) * 100, 15, 98));
}

function getStatusAndColor(score: number): {
  statusVi: string;
  statusEn: string;
  color: SkillMetric['color'];
} {
  if (score >= 82) {
    return { statusVi: 'Xuất sắc', statusEn: 'Excellent', color: 'emerald' };
  }
  if (score >= 70) {
    return { statusVi: 'Tốt & Trôi chảy', statusEn: 'Good', color: 'cyan' };
  }
  if (score >= 58) {
    return { statusVi: 'Khá ổn', statusEn: 'Satisfactory', color: 'indigo' };
  }
  if (score >= 45) {
    return { statusVi: 'Cần luyện thêm', statusEn: 'Needs Practice', color: 'amber' };
  }
  return { statusVi: 'Cần tập trung cải thiện', statusEn: 'Needs Focus', color: 'rose' };
}

function getCefrInfo(band: number): {
  cefrLevel: SessionAnalytics['cefrLevel'];
  cefrTitleVi: string;
  cefrTitleEn: string;
} {
  if (band >= 8.0) {
    return {
      cefrLevel: 'C2',
      cefrTitleVi: 'C2 — Thành thạo (Gần như người bản xứ)',
      cefrTitleEn: 'C2 — Mastery / Near-Native Proficiency',
    };
  }
  if (band >= 7.0) {
    return {
      cefrLevel: 'C1',
      cefrTitleVi: 'C1 — Cao cấp (Diễn đạt tự tin, chính xác, mạch lạc)',
      cefrTitleEn: 'C1 — Effective Operational Proficiency (Advanced)',
    };
  }
  if (band >= 5.5) {
    return {
      cefrLevel: 'B2',
      cefrTitleVi: 'B2 — Trung cao cấp (Giao tiếp công việc & phỏng vấn độc lập)',
      cefrTitleEn: 'B2 — Vantage / Upper-Intermediate',
    };
  }
  if (band >= 4.5) {
    return {
      cefrLevel: 'B1',
      cefrTitleVi: 'B1 — Trung cấp (Giao tiếp ổn trong các tình huống quen thuộc)',
      cefrTitleEn: 'B1 — Threshold / Intermediate',
    };
  }
  if (band >= 3.5) {
    return {
      cefrLevel: 'A2',
      cefrTitleVi: 'A2 — Sơ trung cấp (Câu đơn giản, đúng ý cơ bản)',
      cefrTitleEn: 'A2 — Waystage / Elementary',
    };
  }
  return {
    cefrLevel: 'A1',
    cefrTitleVi: 'A1 — Cơ bản (Đang xây nền từ vựng và phản xạ)',
    cefrTitleEn: 'A1 — Breakthrough / Beginner',
  };
}

export function computeSessionAnalytics(
  stats: SessionStats,
  report: SessionReport | null,
  transcript: TranscriptEntry[] = [],
  feedbackLogs: FeedbackLog[] = [],
  vocabCards: VocabCard[] = [],
): SessionAnalytics {
  const overallBand = roundBand(report?.overallBand ?? stats.estimatedBandScore ?? 6.5);
  const overallScore100 = clamp(Math.round((overallBand / 9) * 100), 15, 100);
  const { cefrLevel, cefrTitleVi, cefrTitleEn } = getCefrInfo(overallBand);

  const findCriterionBand = (key: 'fluency' | 'lexical' | 'grammar' | 'pronunciation', fallback: number): number => {
    const found = report?.criteria?.find((c) => c.key === key);
    return found ? roundBand(found.band) : fallback;
  };
  const findCriterionComment = (key: 'fluency' | 'lexical' | 'grammar' | 'pronunciation'): string | null => {
    const found = report?.criteria?.find((c) => c.key === key);
    return found?.comment || null;
  };

  const userEntries = transcript.filter((e) => e.role === 'user' && e.text.trim().length > 0);
  const aiEntries = transcript.filter((e) => e.role === 'model' && e.text.trim().length > 0);

  const tokenize = (text: string): string[] =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9'\s-]/gi, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
      .filter((w) => w.length > 1);

  const userWords: string[] = [];
  let longestTurnWords = 0;
  for (const entry of userEntries) {
    const words = tokenize(entry.text);
    userWords.push(...words);
    if (words.length > longestTurnWords) longestTurnWords = words.length;
  }

  const aiWords: string[] = [];
  for (const entry of aiEntries) {
    aiWords.push(...tokenize(entry.text));
  }

  const userWordCount = userWords.length;
  const aiWordCount = aiWords.length;
  const userTurns = userEntries.length;
  const aiTurns = aiEntries.length;
  const avgWordsPerTurn = userTurns > 0 ? Math.round(userWordCount / userTurns) : 0;

  const totalCombinedWords = userWordCount + aiWordCount;
  const userSharePct =
    totalCombinedWords > 0
      ? clamp(Math.round((userWordCount / totalCombinedWords) * 100), 5, 95)
      : 45;
  const aiSharePct = 100 - userSharePct;

  const durationSec = Math.max(10, stats.durationSeconds || 30);
  let wpm = 0;
  if (userWordCount > 0) {
    const estimatedUserSpeakSec = Math.max(
      6,
      Math.min(durationSec * Math.max(0.32, userSharePct / 100), userWordCount * 0.62),
    );
    wpm = clamp(Math.round((userWordCount / estimatedUserSpeakSec) * 60), 45, 210);
  } else {
    wpm = Math.round(95 + (overallBand - 5.5) * 14);
  }

  const fluencyCheck = analyzeFluency(transcript, durationSec);
  const fillerCount = fluencyCheck.fillerCount;
  const topFillers = fluencyCheck.topFillers;

  let paceStatus: SessionAnalytics['paceStatus'] = 'ideal';
  let paceLabelVi = 'Tự nhiên & Chuẩn nhịp (110–155 WPM)';
  let paceLabelEn = 'Natural & Balanced Pace';
  if (wpm < 85) {
    paceStatus = 'slow';
    paceLabelVi = 'Hơi chậm / còn ngập ngừng (<85 WPM)';
    paceLabelEn = 'Slightly Slow / Hesitant';
  } else if (wpm < 110) {
    paceStatus = 'moderate';
    paceLabelVi = 'Vừa phải & Rõ ràng (85–110 WPM)';
    paceLabelEn = 'Moderate & Clear Pace';
  } else if (wpm > 160) {
    paceStatus = 'fast';
    paceLabelVi = 'Hơi nhanh — chú ý nhấn nhá rõ từ (>160 WPM)';
    paceLabelEn = 'Fast Pace (Watch articulation clarity)';
  }

  const uniqueSet = new Set(userWords);
  const uniqueWordsCount = uniqueSet.size;
  const rawTtr = userWordCount > 0 ? uniqueWordsCount / userWordCount : 0.68;
  const lengthBonus = userWordCount > 40 ? Math.min(0.22, Math.log10(userWordCount / 25) * 0.18) : 0;
  const lexicalDiversityPct = clamp(Math.round((rawTtr + lengthBonus) * 100), 35, 96);

  const notableUserWords = Array.from(uniqueSet).filter(
    (w) => w.length >= 7 && !STOP_WORDS.has(w),
  );
  const cardWords = vocabCards.map((c) => c.word.trim()).filter(Boolean);
  const topAdvancedWords = Array.from(new Set([...cardWords, ...notableUserWords])).slice(0, 8);
  const advancedWordsCount = Math.max(stats.wordsRecordedCount, topAdvancedWords.length);

  const fullUserText = userEntries.map((e) => e.text.toLowerCase()).join(' ');
  const discourseMarkersUsed = DISCOURSE_MARKERS.filter((marker) => {
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(fullUserText);
  });

  const grammarErrors = feedbackLogs.filter((f) => f.type === 'grammar').length;
  const vocabularyErrors = feedbackLogs.filter((f) => f.type === 'vocabulary').length;
  const pronunciationErrors = feedbackLogs.filter((f) => f.type === 'pronunciation').length;
  const totalErrors = Math.max(stats.correctionsCount, feedbackLogs.length);

  const baseTurnsForAccuracy = Math.max(userTurns, Math.ceil(durationSec / 18), 3);
  const errorRatio = totalErrors / (baseTurnsForAccuracy * 1.6);
  const accuracyPct = clamp(Math.round((1 - Math.min(0.75, errorRatio)) * 100), 35, 98);

  const fluencyBand = findCriterionBand('fluency', overallBand);
  const lexicalBand = findCriterionBand('lexical', overallBand);
  const grammarBand = findCriterionBand('grammar', overallBand);
  const pronBand = findCriterionBand('pronunciation', overallBand);

  const pronScore = clamp(
    Math.round(bandToScore(pronBand) - pronunciationErrors * 4 + (wpm >= 100 && wpm <= 155 ? 3 : 0)),
    35,
    98,
  );
  const fluencyScore = clamp(
    Math.round(bandToScore(fluencyBand) - Math.min(12, fillerCount * 2) + (avgWordsPerTurn >= 10 ? 4 : 0)),
    35,
    98,
  );
  const speedScore = clamp(
    Math.round(
      bandToScore(fluencyBand) * 0.6 +
        (wpm >= 110 && wpm <= 155 ? 36 : wpm >= 90 ? 28 : 18),
    ),
    35,
    98,
  );
  const accuracyScore = clamp(
    Math.round(bandToScore(grammarBand) * 0.65 + accuracyPct * 0.35),
    35,
    98,
  );
  const vocabScore = clamp(
    Math.round(
      bandToScore(lexicalBand) * 0.65 +
        lexicalDiversityPct * 0.25 +
        Math.min(12, advancedWordsCount * 3),
    ),
    38,
    98,
  );
  const coherenceScore = clamp(
    Math.round(
      bandToScore(fluencyBand) * 0.72 +
        Math.min(20, discourseMarkersUsed.length * 6) +
        (avgWordsPerTurn >= 12 ? 8 : 2),
    ),
    38,
    98,
  );
  const interactionScore = clamp(
    Math.round(
      (userSharePct >= 35 && userSharePct <= 75 ? 82 : 68) +
        Math.min(14, avgWordsPerTurn * 0.7) -
        (userTurns === 0 ? 15 : 0),
    ),
    40,
    98,
  );
  const confidenceScore = clamp(
    Math.round((speedScore + pronScore + interactionScore) / 3),
    40,
    98,
  );

  const buildSkill = (
    id: SkillId,
    labelVi: string,
    labelEn: string,
    shortVi: string,
    shortEn: string,
    score: number,
    detailVi: string,
    detailEn: string,
    overrideBand?: number,
  ): SkillMetric => {
    const clampedScore = clamp(Math.round(score), 20, 99);
    const band = overrideBand !== undefined ? roundBand(overrideBand) : scoreToBand(clampedScore);
    const { statusVi, statusEn, color } = getStatusAndColor(clampedScore);
    return {
      id,
      labelVi,
      labelFa: labelVi,
      labelEn,
      shortVi,
      shortFa: shortVi,
      shortEn,
      score: clampedScore,
      band,
      statusVi,
      statusFa: statusVi,
      statusEn,
      color,
      detailVi,
      detailFa: detailVi,
      detailEn,
    };
  };

  // First 6 skills map directly to the 6 radar chart axes:
  // Phát âm, Độ trôi chảy, Ngữ pháp, Từ vựng, Tốc độ nói, Mạch lạc
  const skills: SkillMetric[] = [
    buildSkill(
      'pronunciation',
      'Phát âm (Pronunciation)',
      'Pronunciation & Articulation',
      'Phát âm',
      'Pronunciation',
      pronScore,
      findCriterionComment('pronunciation') ||
        (pronunciationErrors === 0
          ? 'Diễn đạt rõ ràng, không ghi nhận lỗi phát âm nghiêm trọng.'
          : `Ghi nhận ${pronunciationErrors} lưu ý về phát âm trong buổi nói.`),
      findCriterionComment('pronunciation') ||
        (pronunciationErrors === 0
          ? 'Clear word articulation with no major pronunciation breakdowns.'
          : `${pronunciationErrors} pronunciation note(s) flagged during the session.`),
      pronBand,
    ),
    buildSkill(
      'accent',
      'Độ trôi chảy (Fluency)',
      'Fluency & Flow',
      'Độ trôi chảy',
      'Fluency',
      fluencyScore,
      findCriterionComment('fluency') ||
        (fillerCount > 0
          ? `Nhịp nói tương đối ổn; ghi nhận ${fillerCount} từ đệm (${topFillers.slice(0, 3).join(', ')}).`
          : 'Mạch nói tự nhiên, ít ngập ngừng và hạn chế tốt từ đệm.'),
      findCriterionComment('fluency') ||
        (fillerCount > 0
          ? `Steady flow with ${fillerCount} filler word(s) (${topFillers.slice(0, 3).join(', ')}).`
          : 'Smooth conversational flow with minimal filler words.'),
      fluencyBand,
    ),
    buildSkill(
      'accuracy',
      'Ngữ pháp (Grammar)',
      'Grammar & Accuracy',
      'Ngữ pháp',
      'Grammar',
      accuracyScore,
      findCriterionComment('grammar') ||
        (grammarErrors === 0
          ? `Độ chính xác cấu trúc cao (${accuracyPct}%), chưa ghi nhận lỗi ngữ pháp.`
          : `Ghi nhận ${grammarErrors} điểm cần sửa ngữ pháp (tỷ lệ chính xác ${accuracyPct}%).`),
      findCriterionComment('grammar') ||
        (grammarErrors === 0
          ? `High structural accuracy (${accuracyPct}%) with zero grammar flags.`
          : `${grammarErrors} grammar correction(s) logged (${accuracyPct}% accuracy rate).`),
      grammarBand,
    ),
    buildSkill(
      'vocabulary',
      'Từ vựng (Vocabulary)',
      'Vocabulary Range',
      'Từ vựng',
      'Vocabulary',
      vocabScore,
      findCriterionComment('lexical') ||
        `Độ đa dạng từ vựng đạt ${lexicalDiversityPct}% (${uniqueWordsCount} từ khác nhau, ${advancedWordsCount} từ/cụm nổi bật).`,
      findCriterionComment('lexical') ||
        `Lexical diversity index: ${lexicalDiversityPct}% (${uniqueWordsCount} unique words, ${advancedWordsCount} advanced items).`,
      lexicalBand,
    ),
    buildSkill(
      'speed',
      'Tốc độ nói (WPM Pace)',
      'Speaking Speed (WPM)',
      'Tốc độ nói',
      'Speed',
      speedScore,
      `Tốc độ ước tính ~${wpm} từ/phút — ${paceLabelVi}.`,
      `Estimated speaking pace: ~${wpm} WPM (${paceLabelEn}).`,
    ),
    buildSkill(
      'coherence',
      'Mạch lạc (Coherence)',
      'Coherence & Connectors',
      'Mạch lạc',
      'Coherence',
      coherenceScore,
      discourseMarkersUsed.length > 0
        ? `Dùng tốt các từ nối mạch lạc (${discourseMarkersUsed.slice(0, 4).join(', ')}).`
        : 'Nên thêm các từ nối như However, For instance, On the other hand để ý rõ ràng hơn.',
      discourseMarkersUsed.length > 0
        ? `Good use of discourse connectors (${discourseMarkersUsed.slice(0, 4).join(', ')}).`
        : 'Use more linking words like However, For instance, and Moreover to connect ideas.',
    ),
    buildSkill(
      'interaction',
      'Triển khai ý (Turn Development)',
      'Interaction & Turn Development',
      'Triển khai ý',
      'Interaction',
      interactionScore,
      avgWordsPerTurn > 0
        ? `Trung bình ${avgWordsPerTurn} từ/lượt nói (lượt dài nhất: ${longestTurnWords} từ).`
        : `Tỷ lệ thời lượng nói của bạn đạt ${userSharePct}%.`,
      avgWordsPerTurn > 0
        ? `Averaged ${avgWordsPerTurn} words per turn (longest turn: ${longestTurnWords} words).`
        : `Your conversation participation share was ${userSharePct}%.`,
    ),
    buildSkill(
      'confidence',
      'Sự tự tin (Confidence)',
      'Confidence & Delivery',
      'Sự tự tin',
      'Confidence',
      confidenceScore,
      confidenceScore >= 75
        ? 'Giữ nhịp hội thoại chủ động, tự tin khi phản hồi câu hỏi.'
        : 'Luyện nói đều 5–10 phút mỗi ngày sẽ giúp giảm ngập ngừng rõ rệt.',
      confidenceScore >= 75
        ? 'Confident conversational flow with minimal hesitation.'
        : 'Daily 5-minute speaking drills will reduce hesitation and boost confidence.',
    ),
  ];

  const radarSkills = skills.slice(0, 6);

  const strengthsVi: string[] = [...(report?.strengths ?? [])];
  const strengthsEn: string[] = [...(report?.strengths ?? [])];

  if (strengthsVi.length === 0) {
    const sortedDesc = [...skills].sort((a, b) => b.score - a.score);
    for (const top of sortedDesc.slice(0, 3)) {
      strengthsVi.push(`${top.labelVi}: ${top.score}/100 (Band ${top.band.toFixed(1)}) — ${top.detailVi}`);
      strengthsEn.push(`${top.labelEn}: ${top.score}/100 (Band ${top.band.toFixed(1)}) — ${top.detailEn}`);
    }
  }

  const actionPlanVi: string[] = [...(report?.improvements ?? [])];
  const actionPlanEn: string[] = [...(report?.improvements ?? [])];

  if (avgWordsPerTurn > 0 && avgWordsPerTurn < 15) {
    actionPlanVi.push(
      'Mở rộng câu trả lời theo công thức STAR hoặc PREP (Ý chính → Lý do → Ví dụ cụ thể) để tránh trả lời quá ngắn.',
    );
    actionPlanEn.push(
      'Expand answers using STAR or PREP (Point, Reason, Example) to avoid overly short turns.',
    );
  }
  if (fillerCount >= 3) {
    actionPlanVi.push(
      `Giảm từ đệm (${topFillers.slice(0, 3).join(', ')}): thay vì nói "um/uh", hãy nghỉ nhịp 1 giây rồi dùng câu nối như "Let me think for a second...".`,
    );
    actionPlanEn.push(
      `Reduce filler words (${topFillers.slice(0, 3).join(', ')}): pause briefly instead of saying "um/uh".`,
    );
  }
  if (discourseMarkersUsed.length < 2) {
    actionPlanVi.push(
      'Tăng độ mạch lạc: tập chèn 2–3 từ nối tự nhiên (However, For instance, As a result) trong buổi tới.',
    );
    actionPlanEn.push(
      'Boost coherence by weaving 2-3 discourse markers (However, For instance, As a result) into your next session.',
    );
  }
  if (wpm < 100) {
    actionPlanVi.push(
      'Cải thiện tốc độ nói: dùng phòng Luyện Shadowing 5 phút/ngày để đạt nhịp tự nhiên 110–150 WPM.',
    );
    actionPlanEn.push(
      'Use Shadowing Studio 5 minutes/day to build speech rhythm toward the 110–150 WPM target zone.',
    );
  }
  if (totalErrors > 0) {
    actionPlanVi.push(
      `Dùng nút "Nói lại câu này" ngay bên dưới để thực hành lại ${totalErrors} câu cần chỉnh cho mượt phản xạ.`,
    );
    actionPlanEn.push(
      `Use "Retry Speaking" below on the ${totalErrors} logged correction(s) to build muscle memory.`,
    );
  }
  if (actionPlanVi.length === 0) {
    actionPlanVi.push(
      'Thử thách bản thân ở chế độ Phỏng vấn theo JD hoặc Giao tiếp công sở để nâng vốn từ chuyên ngành.',
    );
    actionPlanEn.push(
      'Challenge yourself with Custom JD Interview or Workplace Communication next session.',
    );
  }

  return {
    overallBand,
    overallScore100,
    cefrLevel,
    cefrTitleVi,
    cefrTitleFa: cefrTitleVi,
    cefrTitleEn,
    wpm,
    paceStatus,
    paceLabelVi,
    paceLabelFa: paceLabelVi,
    paceLabelEn,
    fillerCount,
    topFillers,
    userWordCount,
    aiWordCount,
    userTurns,
    aiTurns,
    avgWordsPerTurn,
    longestTurnWords,
    userSharePct,
    aiSharePct,
    uniqueWordsCount,
    lexicalDiversityPct,
    advancedWordsCount,
    topAdvancedWords,
    discourseMarkersUsed,
    errorBreakdown: {
      grammar: grammarErrors,
      vocabulary: vocabularyErrors,
      pronunciation: pronunciationErrors,
      total: totalErrors,
      accuracyPct,
    },
    skills,
    radarSkills,
    strengthsVi,
    strengthsFa: strengthsVi,
    strengthsEn,
    actionPlanVi,
    actionPlanFa: actionPlanVi,
    actionPlanEn,
  };
}
