import {
  CefrLevel,
  DailyGoalMinutes,
  GamificationState,
  OnboardingProfile,
  PlacementReport,
  SessionHistoryEntry,
  ThemeMode,
} from '../types';
import { toLocalDateKey } from './learning-store';

export const GAMIFICATION_STORAGE_KEY = 'speakai_gamification_v1';
export const ONBOARDING_STORAGE_KEY = 'speakai_onboarding_v1';
export const THEME_STORAGE_KEY = 'speakai_theme_mode';

export const MAX_STREAK_FREEZES = 2;

export function defaultOnboardingProfile(): OnboardingProfile {
  return {
    completed: false,
    goals: ['workplace'],
    roleOrIndustry: '',
    interests: ['tech_ai', 'daily_life'],
    customInterest: '',
    confidenceLevel: 3,
    biggestBlocker: 'translate_in_head',
    dailyGoalMinutes: 10,
    roadmapMonths: 1,
    tutorName: 'Chloe',
    tutorGender: 'female',
    speechSpeed: 1.0,
    correctionStyle: 'gentle_end_of_turn',
    updatedAtIso: new Date().toISOString(),
  };
}

export function defaultGamificationState(now: Date = new Date()): GamificationState {
  return {
    xp: 0,
    activeSecondsByDate: {},
    streakFreezes: 1,
    frozenDates: [],
    lastFreezeAwardMilestone: 0,
    dailyQuestsDate: toLocalDateKey(now),
    dailyRetryDrillsCount: 0,
    dailyMiniGameOrFlashcardCount: 0,
    claimedQuestIds: [],
    unlockedAchievementIds: [],
    totalRetryDrills: 0,
    totalMiniGames: 0,
  };
}

function safeGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, val: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

export function loadThemeMode(): ThemeMode {
  const saved = safeGet(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function saveThemeMode(mode: ThemeMode): void {
  safeSet(THEME_STORAGE_KEY, mode);
  applyThemeMode(mode);
}

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (mode === 'dark') {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#0F141E' : '#F6F8FB');
  }
}

export function loadOnboardingProfile(): OnboardingProfile {
  try {
    const raw = safeGet(ONBOARDING_STORAGE_KEY);
    if (!raw) return defaultOnboardingProfile();
    const parsed = JSON.parse(raw);
    return { ...defaultOnboardingProfile(), ...parsed };
  } catch {
    return defaultOnboardingProfile();
  }
}

export function saveOnboardingProfile(profile: OnboardingProfile): void {
  safeSet(ONBOARDING_STORAGE_KEY, JSON.stringify({ ...profile, updatedAtIso: new Date().toISOString() }));
}

export function loadGamificationState(now: Date = new Date()): GamificationState {
  try {
    const raw = safeGet(GAMIFICATION_STORAGE_KEY);
    if (!raw) return defaultGamificationState(now);
    const parsed = JSON.parse(raw);
    const merged: GamificationState = {
      ...defaultGamificationState(now),
      ...parsed,
      activeSecondsByDate:
        parsed && typeof parsed.activeSecondsByDate === 'object' && parsed.activeSecondsByDate
          ? parsed.activeSecondsByDate
          : {},
      frozenDates: Array.isArray(parsed?.frozenDates) ? parsed.frozenDates : [],
      claimedQuestIds: Array.isArray(parsed?.claimedQuestIds) ? parsed.claimedQuestIds : [],
      unlockedAchievementIds: Array.isArray(parsed?.unlockedAchievementIds) ? parsed.unlockedAchievementIds : [],
    };
    return resetDailyQuestsIfNewDay(merged, now);
  } catch {
    return defaultGamificationState(now);
  }
}

export function saveGamificationState(state: GamificationState): void {
  safeSet(GAMIFICATION_STORAGE_KEY, JSON.stringify(state));
}

export function resetDailyQuestsIfNewDay(state: GamificationState, now: Date = new Date()): GamificationState {
  const todayKey = toLocalDateKey(now);
  if (state.dailyQuestsDate === todayKey) return state;
  return {
    ...state,
    dailyQuestsDate: todayKey,
    dailyRetryDrillsCount: 0,
    dailyMiniGameOrFlashcardCount: 0,
    claimedQuestIds: [],
  };
}

/**
 * Adds real active speaking seconds (only when user is actually speaking).
 */
export function addActiveSpeakingSeconds(
  state: GamificationState,
  seconds: number,
  now: Date = new Date(),
): GamificationState {
  if (!Number.isFinite(seconds) || seconds <= 0) return state;
  const fresh = resetDailyQuestsIfNewDay(state, now);
  const todayKey = toLocalDateKey(now);
  const prev = fresh.activeSecondsByDate[todayKey] || 0;
  const nextSeconds = Math.round(prev + seconds);
  return {
    ...fresh,
    activeSecondsByDate: {
      ...fresh.activeSecondsByDate,
      [todayKey]: nextSeconds,
    },
  };
}

export function getTodayActiveSeconds(state: GamificationState, now: Date = new Date()): number {
  const todayKey = toLocalDateKey(now);
  return Math.max(0, state.activeSecondsByDate[todayKey] || 0);
}

export function getTodayActiveMinutes(state: GamificationState, now: Date = new Date()): number {
  return Number((getTodayActiveSeconds(state, now) / 60).toFixed(1));
}

export function getTotalActiveMinutes(state: GamificationState): number {
  const totalSec = Object.values(state.activeSecondsByDate).reduce((sum, s) => sum + Math.max(0, s || 0), 0);
  return Math.round(totalSec / 60);
}

export interface StreakComputation {
  streakDays: number;
  todayGoalMet: boolean;
  usedFreezeToday: boolean;
  updatedState: GamificationState;
}

/**
 * Computes consecutive streak days using active speaking goal (min 60s or dailyGoalMinutes),
 * automatically consuming a Streak Freeze if the user missed yesterday (max 1 missed day per shield)
 * and awarding +1 Streak Freeze every 5 consecutive days (up to MAX_STREAK_FREEZES = 2).
 */
export function computeStreakWithFreeze(
  state: GamificationState,
  dailyGoalMinutes: DailyGoalMinutes,
  now: Date = new Date(),
): StreakComputation {
  const thresholdSec = Math.max(60, Math.round(dailyGoalMinutes * 60 * 0.5)); // 50% of goal or >= 1 min active speaking counts toward streak, full goal lights flame bright
  const fullGoalSec = Math.max(60, dailyGoalMinutes * 60);
  const todayKey = toLocalDateKey(now);
  const todaySec = state.activeSecondsByDate[todayKey] || 0;
  const todayGoalMet = todaySec >= fullGoalSec;

  const isDayActive = (key: string) => (state.activeSecondsByDate[key] || 0) >= thresholdSec;
  const frozenSet = new Set(state.frozenDates);

  let nextFreezes = Math.min(MAX_STREAK_FREEZES, Math.max(0, state.streakFreezes));
  let usedFreezeToday = false;

  // Check if yesterday was missed while day-before-yesterday was active -> auto-apply Streak Freeze
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const dayBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);
  const yKey = toLocalDateKey(yesterday);
  const dbKey = toLocalDateKey(dayBefore);

  if (!isDayActive(yKey) && !frozenSet.has(yKey) && (isDayActive(dbKey) || frozenSet.has(dbKey)) && nextFreezes > 0) {
    frozenSet.add(yKey);
    nextFreezes -= 1;
    usedFreezeToday = true;
  }

  // Count consecutive streak days ending today (or yesterday if today not yet completed)
  let streakDays = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!isDayActive(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = toLocalDateKey(cursor);
    if (isDayActive(key) || frozenSet.has(key)) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // Award +1 Streak Freeze every 5 consecutive days (up to MAX_STREAK_FREEZES)
  let lastMilestone = state.lastFreezeAwardMilestone || 0;
  const currentMilestone = Math.floor(streakDays / 5) * 5;
  if (currentMilestone >= 5 && currentMilestone > lastMilestone) {
    nextFreezes = Math.min(MAX_STREAK_FREEZES, nextFreezes + 1);
    lastMilestone = currentMilestone;
  }

  const updatedState: GamificationState = {
    ...state,
    streakFreezes: nextFreezes,
    frozenDates: Array.from(frozenSet).slice(-30),
    lastFreezeAwardMilestone: lastMilestone,
  };

  return {
    streakDays,
    todayGoalMet,
    usedFreezeToday,
    updatedState,
  };
}

export interface WeekDayStripItem {
  dateKey: string;
  labelVi: string;
  labelEn: string;
  isToday: boolean;
  status: 'completed' | 'frozen' | 'partial' | 'empty';
  minutes: number;
}

/**
 * Returns Monday (T2) -> Sunday (CN) strip for the current week.
 */
export function getWeekActivityStrip(
  state: GamificationState,
  dailyGoalMinutes: DailyGoalMinutes,
  now: Date = new Date(),
): WeekDayStripItem[] {
  const labelsVi = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const labelsEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayIdx = (now.getDay() + 6) % 7; // 0 = Monday .. 6 = Sunday
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayIdx);
  const todayKey = toLocalDateKey(now);
  const frozenSet = new Set(state.frozenDates);
  const goalSec = Math.max(60, dailyGoalMinutes * 60);

  return labelsVi.map((labelVi, idx) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const key = toLocalDateKey(d);
    const sec = state.activeSecondsByDate[key] || 0;
    let status: WeekDayStripItem['status'] = 'empty';
    if (sec >= goalSec) status = 'completed';
    else if (frozenSet.has(key)) status = 'frozen';
    else if (sec >= 30) status = 'partial';

    return {
      dateKey: key,
      labelVi,
      labelEn: labelsEn[idx],
      isToday: key === todayKey,
      status,
      minutes: Number((sec / 60).toFixed(1)),
    };
  });
}

export interface DailyQuestItem {
  id: 'speak_goal' | 'retry_drill' | 'mini_or_flash';
  titleVi: string;
  titleEn: string;
  progress: number;
  target: number;
  xpReward: number;
  completed: boolean;
  claimed: boolean;
}

export function getDailyQuests(
  state: GamificationState,
  dailyGoalMinutes: DailyGoalMinutes,
  now: Date = new Date(),
): DailyQuestItem[] {
  const fresh = resetDailyQuestsIfNewDay(state, now);
  const todayMin = getTodayActiveMinutes(fresh, now);

  return [
    {
      id: 'speak_goal',
      titleVi: `Đạt mục tiêu ${dailyGoalMinutes} phút nói thật`,
      titleEn: `Reach ${dailyGoalMinutes} min of active speaking`,
      progress: Math.min(dailyGoalMinutes, todayMin),
      target: dailyGoalMinutes,
      xpReward: 50,
      completed: todayMin >= dailyGoalMinutes,
      claimed: fresh.claimedQuestIds.includes('speak_goal'),
    },
    {
      id: 'retry_drill',
      titleVi: 'Sửa 3 câu với Retry Drill',
      titleEn: 'Fix 3 sentences with Retry Drill',
      progress: Math.min(3, fresh.dailyRetryDrillsCount),
      target: 3,
      xpReward: 35,
      completed: fresh.dailyRetryDrillsCount >= 3,
      claimed: fresh.claimedQuestIds.includes('retry_drill'),
    },
    {
      id: 'mini_or_flash',
      titleVi: 'Chơi 1 mini-game hoặc ôn 5 thẻ từ',
      titleEn: 'Finish 1 mini-game or 5 flashcards',
      progress: Math.min(1, fresh.dailyMiniGameOrFlashcardCount),
      target: 1,
      xpReward: 30,
      completed: fresh.dailyMiniGameOrFlashcardCount >= 1,
      claimed: fresh.claimedQuestIds.includes('mini_or_flash'),
    },
  ];
}

export function claimQuestReward(
  state: GamificationState,
  questId: DailyQuestItem['id'],
  xpReward: number,
  now: Date = new Date(),
): GamificationState {
  const fresh = resetDailyQuestsIfNewDay(state, now);
  if (fresh.claimedQuestIds.includes(questId)) return fresh;
  return {
    ...fresh,
    xp: fresh.xp + xpReward,
    claimedQuestIds: [...fresh.claimedQuestIds, questId],
  };
}

export interface AchievementDef {
  id: string;
  icon: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  xpBonus: number;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: 'streak_3',
    icon: '🔥',
    titleVi: 'Khởi động 3 ngày',
    titleEn: '3-Day Spark',
    descVi: 'Giữ chuỗi luyện nói 3 ngày liên tiếp',
    descEn: 'Keep a 3-day speaking streak',
    xpBonus: 50,
  },
  {
    id: 'streak_7',
    icon: '⚡',
    titleVi: 'Tuần lễ bền bỉ',
    titleEn: '7-Day Habit',
    descVi: 'Giữ chuỗi 7 ngày liên tiếp',
    descEn: 'Keep a 7-day speaking streak',
    xpBonus: 120,
  },
  {
    id: 'streak_14',
    icon: '🏅',
    titleVi: 'Chiến binh 14 ngày',
    titleEn: '14-Day Champion',
    descVi: 'Giữ chuỗi 14 ngày không bỏ cuộc',
    descEn: 'Keep a 14-day speaking streak',
    xpBonus: 250,
  },
  {
    id: 'streak_30',
    icon: '👑',
    titleVi: 'Huyền thoại 30 ngày',
    titleEn: '30-Day Legend',
    descVi: 'Hoàn thành 1 tháng nói tiếng Anh liên tục',
    descEn: '30 consecutive days of English speaking',
    xpBonus: 500,
  },
  {
    id: 'minutes_60',
    icon: '🎙️',
    titleVi: '60 phút nói thật',
    titleEn: '60 Active Minutes',
    descVi: 'Tích lũy tổng cộng 60 phút nói thật',
    descEn: 'Reach 60 total minutes of active speaking',
    xpBonus: 100,
  },
  {
    id: 'minutes_300',
    icon: '🚀',
    titleVi: '300 phút tự tin',
    titleEn: '300 Active Minutes',
    descVi: 'Tích lũy 5 giờ nói tiếng Anh chủ động',
    descEn: 'Reach 300 total minutes of active speaking',
    xpBonus: 300,
  },
  {
    id: 'cefr_up',
    icon: '📈',
    titleVi: 'Thăng hạng CEFR',
    titleEn: 'CEFR Level Up',
    descVi: 'Tăng ít nhất 1 bậc CEFR khi đánh giá lại',
    descEn: 'Advance at least 1 CEFR level on re-assessment',
    xpBonus: 200,
  },
  {
    id: 'clean_interview',
    icon: '💼',
    titleVi: 'Phỏng vấn không ậm ờ',
    titleEn: 'Clean Interview',
    descVi: 'Hoàn thành buổi phỏng vấn với Band >= 6.5',
    descEn: 'Complete a job interview session with Band >= 6.5',
    xpBonus: 150,
  },
];

const CEFR_RANK: Record<CefrLevel, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };

export function evaluateAchievements(
  state: GamificationState,
  streakDays: number,
  placements: PlacementReport[],
  history: SessionHistoryEntry[],
): { state: GamificationState; newlyUnlocked: AchievementDef[] } {
  const totalMinutes = getTotalActiveMinutes(state);
  const unlocked = new Set(state.unlockedAchievementIds);
  const newlyUnlocked: AchievementDef[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !unlocked.has(id)) {
      unlocked.add(id);
      const def = ACHIEVEMENT_DEFS.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  check('streak_3', streakDays >= 3);
  check('streak_7', streakDays >= 7);
  check('streak_14', streakDays >= 14);
  check('streak_30', streakDays >= 30);
  check('minutes_60', totalMinutes >= 60);
  check('minutes_300', totalMinutes >= 300);

  if (placements.length >= 2) {
    const oldest = placements[placements.length - 1];
    const latest = placements[0];
    check('cefr_up', CEFR_RANK[latest.cefrLevel] > CEFR_RANK[oldest.cefrLevel]);
  }

  const hasCleanInterview = history.some((h) => h.role === 'job_interview' && h.overallBand >= 6.5);
  check('clean_interview', hasCleanInterview);

  const bonusXp = newlyUnlocked.reduce((s, a) => s + a.xpBonus, 0);

  return {
    newlyUnlocked,
    state: {
      ...state,
      xp: state.xp + bonusXp,
      unlockedAchievementIds: Array.from(unlocked),
    },
  };
}
