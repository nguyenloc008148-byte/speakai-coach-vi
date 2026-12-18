import {
  CefrLevel,
  DailyGoalMinutes,
  LearningRoadmap,
  PlacementReport,
  ProgressTimelinePoint,
  RecurringMistakeSummary,
  SessionHistoryEntry,
  SkillScoreMap,
  SpeechAnalysisEntry,
} from '../types';
import { computeSessionAnalytics } from '../utils/session-analytics';

export const PLACEMENT_STORAGE_KEY = 'speakai_placement_reports';
export const ROADMAP_STORAGE_KEY = 'speakai_learning_roadmap';
export const SPEECH_ANALYSES_STORAGE_KEY = 'speakai_speech_analyses';
export const DAILY_GOAL_STORAGE_KEY = 'speakai_daily_goal_minutes';
export const PLACEMENT_SKIPPED_KEY = 'speakai_placement_skipped';

const MAX_ANALYSES = 30;
const MAX_PLACEMENTS = 12;

function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export function loadPlacementReports(): PlacementReport[] {
  try {
    const raw = safeGetItem(PLACEMENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlacementReport(report: PlacementReport): PlacementReport[] {
  const existing = loadPlacementReports().filter((r) => r.id !== report.id);
  const next = [report, ...existing].slice(0, MAX_PLACEMENTS);
  safeSetItem(PLACEMENT_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function savePlacementReportsList(reports: PlacementReport[]): void {
  safeSetItem(PLACEMENT_STORAGE_KEY, JSON.stringify(reports.slice(0, MAX_PLACEMENTS)));
}

export function loadRoadmap(): LearningRoadmap | null {
  try {
    const raw = safeGetItem(ROADMAP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.days) && Array.isArray(parsed.phases)) {
      return parsed as LearningRoadmap;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRoadmap(roadmap: LearningRoadmap | null): void {
  if (!roadmap) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(ROADMAP_STORAGE_KEY);
    } catch {
      // ignore
    }
    return;
  }
  safeSetItem(ROADMAP_STORAGE_KEY, JSON.stringify(roadmap));
}

export function loadSpeechAnalyses(): SpeechAnalysisEntry[] {
  try {
    const raw = safeGetItem(SPEECH_ANALYSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSpeechAnalysis(entry: SpeechAnalysisEntry): SpeechAnalysisEntry[] {
  const existing = loadSpeechAnalyses().filter((e) => e.id !== entry.id);
  const next = [entry, ...existing].slice(0, MAX_ANALYSES);
  safeSetItem(SPEECH_ANALYSES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function saveSpeechAnalysesList(entries: SpeechAnalysisEntry[]): void {
  safeSetItem(SPEECH_ANALYSES_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ANALYSES)));
}

export function loadDailyGoalMinutes(): DailyGoalMinutes {
  const raw = safeGetItem(DAILY_GOAL_STORAGE_KEY);
  const n = Number(raw);
  if (n === 5 || n === 7 || n === 10 || n === 14 || n === 15 || n === 20 || n === 30) return n;
  return 10;
}

export function saveDailyGoalMinutes(minutes: DailyGoalMinutes): void {
  safeSetItem(DAILY_GOAL_STORAGE_KEY, String(minutes));
}

export function loadPlacementSkipped(): boolean {
  return safeGetItem(PLACEMENT_SKIPPED_KEY) === '1';
}

export function savePlacementSkipped(skipped: boolean): void {
  safeSetItem(PLACEMENT_SKIPPED_KEY, skipped ? '1' : '0');
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface StudyActivityMetrics {
  streakDays: number;
  todayMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  activeDaysCount: number;
}

/**
 * Computes consecutive daily streak, today's spoken minutes, and total minutes
 * from voice sessions, speech analyses, and placement assessments.
 */
export function computeStudyMetrics(
  history: SessionHistoryEntry[],
  analyses: SpeechAnalysisEntry[] = [],
  placements: PlacementReport[] = [],
  now: Date = new Date(),
): StudyActivityMetrics {
  const todayKey = toLocalDateKey(now);
  const daySecondsMap = new Map<string, number>();

  const addActivity = (dateIso: string, seconds: number) => {
    const key = toLocalDateKey(dateIso);
    if (!key) return;
    daySecondsMap.set(key, (daySecondsMap.get(key) || 0) + Math.max(0, seconds));
  };

  for (const h of history) {
    addActivity(h.dateIso, Math.max(30, h.durationSeconds || 0));
  }
  for (const a of analyses) {
    addActivity(a.dateIso, Math.max(30, a.durationSeconds || 0));
  }
  for (const p of placements) {
    addActivity(p.dateIso, 240); // ~4 min placement test
  }

  let totalSeconds = 0;
  for (const sec of daySecondsMap.values()) {
    totalSeconds += sec;
  }

  const todaySeconds = daySecondsMap.get(todayKey) || 0;
  const todayMinutes = Math.round(todaySeconds / 60);
  const totalMinutes = Math.round(totalSeconds / 60);

  // Streak: count consecutive days ending today (or yesterday if not yet practiced today)
  let streakDays = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!daySecondsMap.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySecondsMap.has(toLocalDateKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    streakDays,
    todayMinutes,
    totalMinutes,
    totalSessions: history.length + analyses.length,
    activeDaysCount: daySecondsMap.size,
  };
}

export function scoreToCefr(score: number): CefrLevel {
  if (score >= 88) return 'C2';
  if (score >= 76) return 'C1';
  if (score >= 62) return 'B2';
  if (score >= 48) return 'B1';
  if (score >= 34) return 'A2';
  return 'A1';
}

export function extractSessionSixSkills(entry: SessionHistoryEntry): SkillScoreMap {
  const analytics = computeSessionAnalytics(
    {
      durationSeconds: entry.durationSeconds,
      wordsRecordedCount: entry.wordsRecordedCount,
      correctionsCount: entry.correctionsCount,
      estimatedBandScore: entry.overallBand,
    },
    entry.report,
    entry.transcript || [],
    entry.feedbackLogs || [],
    entry.vocabCards || [],
  );

  const byId = new Map(analytics.skills.map((s) => [s.id, s.score]));
  return {
    pronunciation: byId.get('pronunciation') ?? 60,
    fluency: byId.get('accent') ?? 60,
    grammar: byId.get('accuracy') ?? 60,
    vocabulary: byId.get('vocabulary') ?? 60,
    speed: byId.get('speed') ?? 60,
    coherence: byId.get('coherence') ?? 60,
  };
}

/**
 * Builds chronological 6-skill progress timeline combining placement tests,
 * live speaking sessions, and standalone Speech Analyzer entries.
 */
export function buildProgressTimeline(
  history: SessionHistoryEntry[],
  placements: PlacementReport[] = [],
  analyses: SpeechAnalysisEntry[] = [],
): ProgressTimelinePoint[] {
  const points: ProgressTimelinePoint[] = [];

  for (const p of placements) {
    points.push({
      id: `pl_${p.id}`,
      dateIso: p.dateIso,
      label: p.isReassessment ? 'Re-test' : 'Placement',
      source: 'placement',
      overallScore: p.overallScore,
      cefrLevel: p.cefrLevel,
      skills: p.skills,
    });
  }

  for (const h of history) {
    const skills = extractSessionSixSkills(h);
    const avg = Math.round(
      (skills.pronunciation +
        skills.fluency +
        skills.grammar +
        skills.vocabulary +
        skills.speed +
        skills.coherence) /
        6,
    );
    points.push({
      id: `se_${h.id}`,
      dateIso: h.dateIso,
      label: new Date(h.dateIso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      source: 'session',
      overallScore: avg,
      cefrLevel: scoreToCefr(avg),
      skills,
    });
  }

  for (const a of analyses) {
    points.push({
      id: `an_${a.id}`,
      dateIso: a.dateIso,
      label: 'Analyzer',
      source: 'analyzer',
      overallScore: a.overallScore,
      cefrLevel: a.cefrLevel,
      skills: a.skills,
    });
  }

  return points
    .sort((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime())
    .slice(-20);
}

/**
 * Aggregates recurring mistakes across session feedback logs, speech analyses, and placement tests.
 */
export function computeRecurringMistakes(
  history: SessionHistoryEntry[],
  analyses: SpeechAnalysisEntry[] = [],
  placements: PlacementReport[] = [],
): RecurringMistakeSummary[] {
  const buckets = new Map<string, RecurringMistakeSummary>();

  const upsert = (
    category: RecurringMistakeSummary['category'],
    pattern: string,
    example: string,
    better: string,
    explanation: string,
  ) => {
    const cleanPattern = pattern.trim().slice(0, 90);
    if (!cleanPattern) return;
    const key = `${category}:${cleanPattern.toLowerCase().slice(0, 42)}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      if (example) existing.latestExample = example;
      if (better) existing.betterVersion = better;
    } else {
      buckets.set(key, {
        id: key,
        category,
        pattern: cleanPattern,
        count: 1,
        latestExample: example,
        betterVersion: better,
        explanation,
      });
    }
  };

  for (const h of history) {
    for (const log of h.feedbackLogs || []) {
      if (!log.userSpoke && !log.betterAlternative) continue;
      const pattern = log.explanation?.trim() || `${log.type}: ${log.userSpoke.slice(0, 40)}`;
      upsert(log.type, pattern, log.userSpoke, log.betterAlternative, log.explanation);
    }
  }

  for (const a of analyses) {
    for (const rw of a.rewrites || []) {
      const pattern = rw.explanationVi?.trim() || rw.userSpoke.slice(0, 45);
      upsert(rw.category, pattern, rw.userSpoke, rw.betterNatural, rw.explanationVi);
    }
  }

  if (placements[0]) {
    for (const w of placements[0].topWeaknesses || []) {
      upsert(w.category, w.title, w.userQuote, w.betterVersion, w.explanationVi);
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
}

export function getCurrentCefrAndSkills(
  placements: PlacementReport[],
  timeline: ProgressTimelinePoint[],
): { cefr: CefrLevel; overallScore: number; skills: SkillScoreMap; hasData: boolean } {
  if (timeline.length > 0) {
    const latest = timeline[timeline.length - 1];
    return {
      cefr: latest.cefrLevel,
      overallScore: latest.overallScore,
      skills: latest.skills,
      hasData: true,
    };
  }
  if (placements.length > 0) {
    const latest = placements[0];
    return {
      cefr: latest.cefrLevel,
      overallScore: latest.overallScore,
      skills: latest.skills,
      hasData: true,
    };
  }
  return {
    cefr: 'B1',
    overallScore: 0,
    skills: {
      pronunciation: 0,
      fluency: 0,
      grammar: 0,
      vocabulary: 0,
      speed: 0,
      coherence: 0,
    },
    hasData: false,
  };
}
