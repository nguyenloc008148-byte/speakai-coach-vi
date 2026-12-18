import { describe, it, expect } from 'vitest';
import {
  buildProgressTimeline,
  computeRecurringMistakes,
  computeStudyMetrics,
} from './learning-store';
import { PlacementReport, SessionHistoryEntry, SpeechAnalysisEntry } from '../types';

function makeSession(id: string, dateIso: string, durationSeconds: number, overallBand = 6.5): SessionHistoryEntry {
  return {
    id,
    dateIso,
    role: 'workplace_comm',
    durationSeconds,
    wordsRecordedCount: 2,
    correctionsCount: 1,
    overallBand,
    reportStatus: 'ready',
    report: {
      overallBand,
      criteria: [
        { key: 'fluency', label: 'Fluency', band: overallBand, comment: 'Good' },
        { key: 'lexical', label: 'Lexical', band: overallBand, comment: 'Good' },
        { key: 'grammar', label: 'Grammar', band: overallBand - 0.5, comment: 'Watch tense' },
        { key: 'pronunciation', label: 'Pronunciation', band: overallBand, comment: 'Clear' },
      ],
      strengths: ['Clear'],
      improvements: ['Use past tense'],
    },
    feedbackLogs: [
      {
        id: `fb_${id}`,
        userSpoke: 'Yesterday I go to office',
        betterAlternative: 'Yesterday I went to the office',
        explanation: 'Dùng thì quá khứ đơn cho mốc Yesterday',
        type: 'grammar',
        timestamp: '10:00',
      },
    ],
  };
}

describe('learning-store analytics & streak', () => {
  it('computes consecutive daily streak, today minutes, and total minutes accurately', () => {
    const now = new Date('2026-12-18T14:00:00');
    const history: SessionHistoryEntry[] = [
      makeSession('s1', '2026-12-18T09:00:00', 600), // 10 min today
      makeSession('s2', '2026-12-17T19:00:00', 900), // 15 min yesterday
      makeSession('s3', '2026-12-16T08:00:00', 300), // 5 min 2 days ago
      makeSession('s4', '2026-12-14T08:00:00', 600), // gap on Dec 15 -> streak stops at 3
    ];

    const metrics = computeStudyMetrics(history, [], [], now);
    expect(metrics.streakDays).toBe(3);
    expect(metrics.todayMinutes).toBe(10);
    expect(metrics.totalMinutes).toBe(40);
    expect(metrics.totalSessions).toBe(4);
  });

  it('builds chronological 6-skill timeline and aggregates recurring mistakes', () => {
    const placement: PlacementReport = {
      id: 'pl1',
      dateIso: '2026-12-15T08:00:00.000Z',
      cefrLevel: 'B1',
      overallScore: 55,
      estimatedWpm: 100,
      skills: { pronunciation: 52, fluency: 54, grammar: 50, vocabulary: 58, speed: 60, coherence: 56 },
      topStrengths: ['Steady'],
      topWeaknesses: [],
      summaryVi: '',
      summaryEn: '',
      source: 'heuristic',
    };

    const analysis: SpeechAnalysisEntry = {
      id: 'sa1',
      dateIso: '2026-12-18T10:00:00.000Z',
      source: 'recording',
      durationSeconds: 90,
      transcript: 'Hello everyone',
      wpm: 120,
      fillerCount: 2,
      fillerDensityPct: 2.5,
      topFillers: ['um'],
      recurringWeaknesses: ['Dùng từ đệm um'],
      rewrites: [
        {
          id: 'rw1',
          userSpoke: 'Yesterday I go to office',
          betterNatural: 'Yesterday I went to the office',
          explanationVi: 'Dùng thì quá khứ đơn cho mốc Yesterday',
          category: 'grammar',
        },
      ],
      skills: { pronunciation: 70, fluency: 68, grammar: 65, vocabulary: 72, speed: 75, coherence: 70 },
      overallScore: 70,
      cefrLevel: 'B2',
      summaryVi: 'Tốt',
    };

    const history = [makeSession('s1', '2026-12-16T09:00:00.000Z', 420, 6.5)];
    const timeline = buildProgressTimeline(history, [placement], [analysis]);
    expect(timeline).toHaveLength(3);
    expect(timeline[0].source).toBe('placement');
    expect(timeline[2].source).toBe('analyzer');

    const mistakes = computeRecurringMistakes(history, [analysis], [placement]);
    expect(mistakes.length).toBeGreaterThan(0);
    expect(mistakes[0].count).toBe(2);
  });
});
