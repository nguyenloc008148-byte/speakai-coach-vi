import { describe, it, expect } from 'vitest';
import {
  addActiveSpeakingSeconds,
  claimQuestReward,
  computeStreakWithFreeze,
  defaultGamificationState,
  evaluateAchievements,
  getDailyQuests,
  getTodayActiveMinutes,
  getTotalActiveMinutes,
  getWeekActivityStrip,
} from './gamification';

describe('gamification: Active Speaking Time, Streak Freeze & Daily Quests', () => {
  it('tracks real active speaking seconds and converts accurately to minutes', () => {
    const now = new Date('2026-12-18T10:00:00');
    let state = defaultGamificationState(now);
    state = addActiveSpeakingSeconds(state, 90, now);
    state = addActiveSpeakingSeconds(state, 120, now);

    expect(getTodayActiveMinutes(state, now)).toBe(3.5);
    expect(getTotalActiveMinutes(state)).toBe(4);
  });

  it('auto-applies Streak Freeze when missing 1 day and preserves consecutive streak', () => {
    const now = new Date('2026-12-18T10:00:00');
    const state = {
      ...defaultGamificationState(now),
      streakFreezes: 1,
      activeSecondsByDate: {
        '2026-12-18': 600, // today
        // 2026-12-17 missed!
        '2026-12-16': 600,
        '2026-12-15': 600,
      },
    };

    const res = computeStreakWithFreeze(state, 10, now);
    expect(res.usedFreezeToday).toBe(true);
    expect(res.streakDays).toBe(4); // 18 + frozen 17 + 16 + 15
    expect(res.updatedState.streakFreezes).toBe(0);
    expect(res.updatedState.frozenDates).toContain('2026-12-17');
  });

  it('awards +1 Streak Freeze at every 5-day milestone up to max 2', () => {
    const now = new Date('2026-12-18T10:00:00');
    const state = {
      ...defaultGamificationState(now),
      streakFreezes: 1,
      lastFreezeAwardMilestone: 0,
      activeSecondsByDate: {
        '2026-12-18': 600,
        '2026-12-17': 600,
        '2026-12-16': 600,
        '2026-12-15': 600,
        '2026-12-14': 600,
      },
    };

    const res = computeStreakWithFreeze(state, 10, now);
    expect(res.streakDays).toBe(5);
    expect(res.updatedState.streakFreezes).toBe(2);
    expect(res.updatedState.lastFreezeAwardMilestone).toBe(5);
  });

  it('computes 3 daily quests, allows claiming XP once, and builds 7-day strip', () => {
    const now = new Date('2026-12-18T10:00:00');
    let state = defaultGamificationState(now);
    state = addActiveSpeakingSeconds(state, 600, now);
    state = { ...state, dailyRetryDrillsCount: 3 };

    const quests = getDailyQuests(state, 10, now);
    expect(quests).toHaveLength(3);
    expect(quests.find((q) => q.id === 'speak_goal')?.completed).toBe(true);
    expect(quests.find((q) => q.id === 'retry_drill')?.completed).toBe(true);
    expect(quests.find((q) => q.id === 'mini_or_flash')?.completed).toBe(false);

    state = claimQuestReward(state, 'speak_goal', 50, now);
    state = claimQuestReward(state, 'speak_goal', 50, now); // idempotent
    expect(state.xp).toBe(50);

    const strip = getWeekActivityStrip(state, 10, now);
    expect(strip).toHaveLength(7);
    expect(strip.some((d) => d.isToday && d.status === 'completed')).toBe(true);
  });

  it('unlocks streak and active-minute achievements with XP bonuses', () => {
    const now = new Date('2026-12-18T10:00:00');
    const state = {
      ...defaultGamificationState(now),
      activeSecondsByDate: { '2026-12-18': 3600 }, // 60 min
    };

    const res = evaluateAchievements(state, 3, [], []);
    const ids = res.newlyUnlocked.map((a) => a.id);
    expect(ids).toContain('streak_3');
    expect(ids).toContain('minutes_60');
    expect(res.state.xp).toBeGreaterThan(0);
  });
});
