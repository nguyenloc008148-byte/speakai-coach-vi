import { describe, it, expect } from 'vitest';
import {
  adaptRoadmapAfterActivity,
  generateLearningRoadmap,
  getActiveRoadmapDay,
  getRoadmapCompletionStats,
  markRoadmapTaskCompleted,
  rankPrioritySkills,
} from './roadmap-generator';
import { PlacementReport } from '../types';

const mockPlacement: PlacementReport = {
  id: 'pl_1',
  dateIso: '2026-12-10T10:00:00.000Z',
  cefrLevel: 'B1',
  overallScore: 56,
  estimatedWpm: 102,
  skills: {
    pronunciation: 42,
    fluency: 48,
    grammar: 62,
    vocabulary: 65,
    speed: 68,
    coherence: 60,
  },
  topStrengths: ['Good basic vocabulary'],
  topWeaknesses: [
    {
      category: 'pronunciation',
      title: 'Thiếu âm đuôi -ed/-s',
      userQuote: 'I work yesterday',
      betterVersion: 'I worked yesterday',
      explanationVi: 'Cần bật rõ âm /t/ cuối từ worked.',
    },
  ],
  summaryVi: 'Test summary',
  summaryEn: 'Test summary',
  source: 'heuristic',
};

describe('roadmap-generator', () => {
  it('generates exact weeks and days for 1, 2, and 3 month plans', () => {
    const r1 = generateLearningRoadmap({
      durationMonths: 1,
      dailyMinutes: 15,
      focusGoals: ['daily_comm'],
      startCefr: 'B1',
      targetCefr: 'B2',
    });
    expect(r1.totalWeeks).toBe(4);
    expect(r1.days).toHaveLength(28);
    expect(r1.days.filter((d) => d.isWeeklyReview)).toHaveLength(4);
    expect(r1.days.filter((d) => d.isMilestoneReassessment).map((d) => d.weekNumber)).toEqual([4]);

    const r2 = generateLearningRoadmap({
      durationMonths: 2,
      dailyMinutes: 20,
      focusGoals: ['workplace', 'job_interview'],
      startCefr: 'B1',
      targetCefr: 'B2',
    });
    expect(r2.totalWeeks).toBe(8);
    expect(r2.days).toHaveLength(56);
    expect(r2.days.filter((d) => d.isMilestoneReassessment).map((d) => d.weekNumber)).toEqual([4, 8]);

    const r3 = generateLearningRoadmap({
      durationMonths: 3,
      dailyMinutes: 30,
      focusGoals: ['ielts', 'pronunciation_fillers'],
      startCefr: 'A2',
      targetCefr: 'B2',
    });
    expect(r3.totalWeeks).toBe(12);
    expect(r3.days).toHaveLength(84);
    expect(r3.phases).toHaveLength(3);
    expect(r3.days.filter((d) => d.isMilestoneReassessment).map((d) => d.weekNumber)).toEqual([4, 8, 12]);
  });

  it('prioritizes weakest placement skills first', () => {
    const ranked = rankPrioritySkills(mockPlacement, ['daily_comm'], []);
    expect(ranked[0]).toBe('pronunciation');
    expect(ranked[1]).toBe('fluency');
  });

  it('adapts roadmap when a speaking session completes and injects recurring mistake focus', () => {
    const roadmap = generateLearningRoadmap({
      durationMonths: 1,
      dailyMinutes: 15,
      focusGoals: ['workplace'],
      startCefr: 'B1',
      targetCefr: 'B2',
      placement: mockPlacement,
    });

    const day1Before = getActiveRoadmapDay(roadmap);
    expect(day1Before.dayNumber).toBe(1);
    const voiceTask = day1Before.tasks.find((t) => t.action === 'voice_session');
    expect(voiceTask?.completed).toBe(false);

    const adapted = adaptRoadmapAfterActivity(roadmap, {
      action: 'voice_session',
      role: 'workplace_comm',
      newMistakeNotes: ['Thiếu thì quá khứ đơn khi kể dự án cũ'],
    });

    const day1After = adapted.days[0];
    const updatedVoiceTask = day1After.tasks.find((t) => t.id === voiceTask?.id);
    expect(updatedVoiceTask?.completed).toBe(true);
    expect(adapted.adaptiveFocusNotes[0]).toContain('Thiếu thì quá khứ đơn');

    // Upcoming Day 2 voice task should include the adaptive focus note
    const day2Voice = adapted.days[1].tasks.find((t) => t.action === 'voice_session');
    expect(day2Voice?.descriptionVi).toContain('Thiếu thì quá khứ đơn');

    // Manual toggle & completion stats
    const toggled = markRoadmapTaskCompleted(adapted, 1, day1After.tasks[0].id, true);
    const stats = getRoadmapCompletionStats(toggled);
    expect(stats.completedTasks).toBe(2);
    expect(stats.percent).toBeGreaterThan(0);
  });
});
