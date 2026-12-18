import React from 'react';
import { motion } from 'framer-motion';
import {
  DailyGoalMinutes,
  LearningRoadmap,
  OnboardingProfile,
  PlacementReport,
  RoadmapTask,
} from '../types';
import {
  getActiveRoadmapDay,
  getRoadmapCompletionStats,
} from '../services/roadmap-generator';
import {
  DailyQuestItem,
  WeekDayStripItem,
} from '../services/gamification';
import { CircularGoalRing, CountUpNumber } from './FluentlyEffects';
import { useLang } from '../i18n/store';
import {
  Flame,
  Shield,
  Play,
  CheckCircle2,
  Circle,
  Sparkles,
  CalendarDays,
  ChevronRight,
  KeyRound,
  Settings,
  ClipboardCheck,
  Gift,
  SlidersHorizontal,
} from 'lucide-react';

interface Props {
  hasProviders: boolean;
  onboarding: OnboardingProfile;
  todayActiveMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  streakDays: number;
  streakFreezes: number;
  xp: number;
  weekStrip: WeekDayStripItem[];
  dailyQuests: DailyQuestItem[];
  onClaimQuest: (questId: DailyQuestItem['id'], xpReward: number) => void;
  latestPlacement: PlacementReport | null;
  roadmap: LearningRoadmap | null;
  onStartTask: (task: RoadmapTask, dayNumber: number) => void;
  onToggleTask: (dayNumber: number, taskId: string, completed: boolean) => void;
  onOpenOnboarding: () => void;
  onOpenPlacement: () => void;
  onOpenRoadmap: () => void;
  onOpenJourneyTab: () => void;
  onOpenSettings: () => void;
  onOpenKeyGuide: () => void;
  onQuickStartPractice: () => void;
}

function getGreeting(isVi: boolean): string {
  const h = new Date().getHours();
  if (h < 12) return isVi ? 'Chào buổi sáng' : 'Good morning';
  if (h < 18) return isVi ? 'Chào buổi chiều' : 'Good afternoon';
  return isVi ? 'Chào buổi tối' : 'Good evening';
}

export const HomeTab: React.FC<Props> = ({
  hasProviders,
  onboarding,
  todayActiveMinutes,
  dailyGoalMinutes,
  streakDays,
  streakFreezes,
  xp,
  weekStrip,
  dailyQuests,
  onClaimQuest,
  latestPlacement,
  roadmap,
  onStartTask,
  onToggleTask,
  onOpenOnboarding,
  onOpenPlacement,
  onOpenRoadmap,
  onOpenJourneyTab,
  onOpenSettings,
  onOpenKeyGuide,
  onQuickStartPractice,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const activeDay = roadmap ? getActiveRoadmapDay(roadmap) : null;
  const roadmapStats = roadmap ? getRoadmapCompletionStats(roadmap) : null;
  const goalPct = Math.min(100, Math.round((todayActiveMinutes / Math.max(1, dailyGoalMinutes)) * 100));
  const goalMet = todayActiveMinutes >= dailyGoalMinutes;

  const heroTask =
    activeDay?.tasks.find((t) => !t.completed && t.action === 'voice_session') ||
    activeDay?.tasks.find((t) => !t.completed) ||
    activeDay?.tasks[0] ||
    null;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* HERO: Active Speaking Ring + Streak & Weekly Flame Strip */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="fluently-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-brand">{getGreeting(isVi)} 👋</span>
              {latestPlacement && (
                <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-extrabold">
                  CEFR {latestPlacement.cefrLevel}
                </span>
              )}
            </div>
            <h2 className="text-xl font-extrabold text-ink tracking-tight leading-snug">
              {goalMet
                ? isVi
                  ? 'Tuyệt vời! Bạn đã đạt mục tiêu nói hôm nay 🎉'
                  : "Awesome! Today's speaking goal reached 🎉"
                : isVi
                ? 'Sẵn sàng cất tiếng nói tiếng Anh?'
                : 'Ready to speak English today?'}
            </h2>
            <p className="text-xs text-inkMuted leading-relaxed">
              {isVi
                ? `Gia sư ${onboarding.tutorName} đang chờ bạn — chỉ tính thời gian bạn thực sự nói.`
                : `Tutor ${onboarding.tutorName} is ready — only active speaking time counts.`}
            </p>

            {/* Streak + Freeze + XP Badges */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-streak-soft text-streak text-xs font-extrabold tabular-nums">
                <Flame className="w-3.5 h-3.5 fill-current" />
                {streakDays} {isVi ? 'ngày' : 'd'}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-extrabold tabular-nums"
                title={isVi ? 'Lá chắn Đóng băng chuỗi (tặng +1 mỗi 5 ngày liên tiếp, tối đa 2)' : 'Streak Freeze shields'}
              >
                <Shield className="w-3.5 h-3.5" />
                {streakFreezes} {isVi ? 'lá chắn' : 'shield'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sun-soft text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums">
                ⚡ <CountUpNumber value={xp} suffix=" XP" />
              </span>
            </div>
          </div>

          {/* Circular Active Speaking Progress Ring */}
          <CircularGoalRing progressPct={goalPct} size={106} strokeWidth={9} completed={goalMet}>
            <div className="text-lg font-extrabold text-ink tabular-nums leading-none">
              <CountUpNumber value={todayActiveMinutes} decimals={1} />
            </div>
            <div className="text-[10px] font-bold text-inkMuted mt-0.5 tabular-nums">
              / {dailyGoalMinutes} {isVi ? 'phút' : 'min'}
            </div>
            <div className="text-[9px] font-extrabold text-brand uppercase mt-0.5">
              {isVi ? 'Nói thật' : 'Active'}
            </div>
          </CircularGoalRing>
        </div>

        {/* 7-Day Weekly Streak Strip (T2 -> CN) */}
        <div className="pt-3 border-t border-line">
          <div className="grid grid-cols-7 gap-1.5">
            {weekStrip.map((d) => (
              <div
                key={d.dateKey}
                className={`flex flex-col items-center py-2 rounded-2xl border transition ${
                  d.isToday
                    ? 'bg-brand-soft/70 border-brand/40'
                    : 'bg-cardMuted/60 border-transparent'
                }`}
              >
                <span className={`text-[10px] font-bold ${d.isToday ? 'text-brand' : 'text-inkMuted'}`}>
                  {isVi ? d.labelVi : d.labelEn}
                </span>
                <div
                  className={`mt-1 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    d.status === 'completed'
                      ? 'bg-streak text-white shadow-sm'
                      : d.status === 'frozen'
                      ? 'bg-brand text-white'
                      : d.status === 'partial'
                      ? 'bg-sun-soft text-amber-700 border border-sun/40'
                      : 'bg-card border border-line text-inkMuted'
                  }`}
                >
                  {d.status === 'completed' ? '🔥' : d.status === 'frozen' ? '🛡️' : d.status === 'partial' ? '•' : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* NO API KEY WELCOME BANNER */}
      {!hasProviders && (
        <section className="bg-mint-soft border border-mint/35 rounded-3xl p-4 space-y-3 shadow-fluently">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-mint" />
              {isVi ? 'Gắn API Key miễn phí để mở khóa cuộc gọi AI' : 'Add a Free API Key to unlock live AI calls'}
            </h3>
            <p className="text-xs text-emerald-800/85 dark:text-emerald-200/80 leading-relaxed">
              {isVi
                ? 'Hỗ trợ Google Gemini Free Tier (thoại thời gian thực), Groq & OpenRouter. API Key chỉ lưu cục bộ trên máy bạn, không bao giờ tải lên Cloud.'
                : 'Supports Google Gemini Free Tier, Groq, and OpenRouter. Keys stay strictly in localStorage on your device.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenKeyGuide}
              className="min-h-[42px] flex-1 px-3 py-2 rounded-2xl bg-mint hover:bg-emerald-600 text-white text-xs font-extrabold transition"
            >
              {isVi ? 'Hướng dẫn lấy Key miễn phí' : 'Get Free Key'}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[42px] flex-1 px-3 py-2 rounded-2xl bg-card hover:bg-cardMuted border border-mint/35 text-ink text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <Settings className="w-3.5 h-3.5 text-mint" />
              {isVi ? 'Mở Cài đặt' : 'Open Settings'}
            </button>
          </div>
        </section>
      )}

      {/* ONBOARDING / PLACEMENT QUICK BANNER */}
      {(!onboarding.completed || !latestPlacement) && (
        <section className="fluently-call-bg border border-brand/20 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand text-white text-[10px] font-extrabold uppercase">
              <Sparkles className="w-3 h-3" />
              {!onboarding.completed
                ? isVi
                  ? 'Bước 1 • Cá nhân hóa'
                  : 'Step 1 • Personalize'
                : isVi
                ? 'Bước 2 • Đánh giá đầu vào'
                : 'Step 2 • Level Test'}
            </span>
            <h3 className="text-base font-extrabold text-ink">
              {!onboarding.completed
                ? isVi
                  ? 'Thiết lập mục tiêu, sở thích & Gia sư AI (1 phút)'
                  : 'Set your goals, interests & AI Tutor (1 min)'
                : isVi
                ? 'Gọi đánh giá trình độ 4 phút chuẩn Fluently'
                : 'Take your 4-min Fluently Level Call'}
            </h3>
            <p className="text-xs text-inkMuted">
              {!onboarding.completed
                ? isVi
                  ? 'Khảo sát 5 bước giúp AI chọn đúng chủ đề bạn thích và mức dịch tiếng Việt phù hợp.'
                  : '5 quick cards to tailor topics, speed & Vietnamese support.'
                : isVi
                ? 'Nhận ước lượng CEFR A1–C1, phân bổ vốn từ và Top 3 lỗi ưu tiên sửa ngay.'
                : 'Get your CEFR A1–C1 estimate, vocab breakdown & Top 3 priority fixes.'}
            </p>
          </div>
          <button
            type="button"
            onClick={!onboarding.completed ? onOpenOnboarding : onOpenPlacement}
            className="fluently-btn-primary px-5 py-3 text-xs sm:text-sm shrink-0"
          >
            {!onboarding.completed ? (
              <>
                <SlidersHorizontal className="w-4 h-4" />
                {isVi ? 'Bắt đầu thiết lập' : 'Personalize'}
              </>
            ) : (
              <>
                <ClipboardCheck className="w-4 h-4" />
                {isVi ? 'Đánh giá ngay' : 'Start Test'}
              </>
            )}
          </button>
        </section>
      )}

      {/* TODAY'S SPEAKING MISSION (HERO CTA) */}
      <section className="fluently-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold text-brand uppercase tracking-wide">
              {activeDay
                ? isVi
                  ? `Bài học hôm nay • Ngày ${activeDay.dayNumber} (Tuần ${activeDay.weekNumber})`
                  : `Today's Lesson • Day ${activeDay.dayNumber} (Week ${activeDay.weekNumber})`
                : isVi
                ? 'Luyện nói ngay'
                : 'Start Speaking'}
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-ink mt-0.5">
              {activeDay
                ? isVi
                  ? activeDay.themeVi
                  : activeDay.themeEn
                : isVi
                ? `Trò chuyện tự do cùng ${onboarding.tutorName}`
                : `Free Conversation with ${onboarding.tutorName}`}
            </h3>
          </div>
          {roadmap && (
            <button
              type="button"
              onClick={onOpenJourneyTab}
              className="text-xs font-bold text-brand hover:underline flex items-center gap-0.5 shrink-0"
            >
              {isVi ? 'Xem bản đồ' : 'View Map'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => (heroTask && activeDay ? onStartTask(heroTask, activeDay.dayNumber) : onQuickStartPractice())}
          className="fluently-btn-primary w-full py-4 text-sm sm:text-base"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>
            {heroTask
              ? isVi
                ? `Bắt đầu: ${heroTask.titleVi}`
                : `Start: ${heroTask.titleEn}`
              : isVi
              ? 'Bắt đầu buổi luyện nói ngay'
              : 'Start Speaking Session Now'}
          </span>
        </button>

        {/* Active Day Tasks Checklist */}
        {activeDay && activeDay.tasks.length > 0 && (
          <div className="space-y-2 pt-1">
            {activeDay.tasks.map((task) => (
              <div
                key={task.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                  task.completed
                    ? 'bg-mint-soft/70 border-mint/30'
                    : 'bg-cardMuted/70 border-line hover:border-brand/35'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(activeDay.dayNumber, task.id, !task.completed)}
                  className="shrink-0 text-mint"
                  aria-label="Toggle task completion"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-mint" />
                  ) : (
                    <Circle className="w-5 h-5 text-inkMuted" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={`text-xs sm:text-sm font-bold ${task.completed ? 'line-through text-inkMuted' : 'text-ink'}`}>
                    {isVi ? task.titleVi : task.titleEn}
                  </div>
                  <div className="text-[11px] text-inkMuted truncate">
                    {task.minutes} {isVi ? 'phút' : 'min'} • {isVi ? task.descriptionVi : task.descriptionEn}
                  </div>
                </div>
                {!task.completed && (
                  <button
                    type="button"
                    onClick={() => onStartTask(task, activeDay.dayNumber)}
                    className="px-3 py-1.5 rounded-full bg-brand-soft text-brand hover:bg-brand hover:text-white text-xs font-extrabold transition shrink-0"
                  >
                    {isVi ? 'Học' : 'Go'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {!roadmap && (
          <button
            type="button"
            onClick={onOpenRoadmap}
            className="w-full py-2.5 rounded-2xl bg-cardMuted hover:bg-brand-soft border border-line text-xs font-bold text-brand flex items-center justify-center gap-1.5 transition"
          >
            <CalendarDays className="w-4 h-4" />
            {isVi ? 'Tạo lộ trình 1 / 2 / 3 tháng cá nhân hóa' : 'Generate Personalized 1–3 Month Roadmap'}
          </button>
        )}
        {roadmap && roadmapStats && (
          <div className="flex items-center justify-between text-[11px] text-inkMuted pt-1">
            <span>
              {isVi ? 'Tiến độ lộ trình:' : 'Roadmap progress:'}{' '}
              <strong className="text-ink tabular-nums">{roadmapStats.percent}%</strong>
            </span>
            <button type="button" onClick={onOpenRoadmap} className="text-brand font-bold hover:underline">
              {isVi ? 'Tùy chỉnh lộ trình' : 'Edit Roadmap'}
            </button>
          </div>
        )}
      </section>

      {/* 3 DAILY QUESTS (XP Rewards) */}
      <section className="fluently-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-extrabold text-ink flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-sun-soft text-sun flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </span>
            {isVi ? '3 Nhiệm vụ ngày hôm nay' : "Today's 3 Daily Quests"}
          </h3>
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
            {dailyQuests.filter((q) => q.completed).length} / 3
          </span>
        </div>

        <div className="space-y-2.5">
          {dailyQuests.map((q) => {
            const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
            return (
              <div key={q.id} className="p-3 rounded-2xl bg-cardMuted/70 border border-line space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-ink">{isVi ? q.titleVi : q.titleEn}</div>
                    <div className="text-[11px] text-inkMuted tabular-nums">
                      {q.progress} / {q.target} • +{q.xpReward} XP
                    </div>
                  </div>
                  {q.completed && !q.claimed ? (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(q.id, q.xpReward)}
                      className="px-3.5 py-1.5 rounded-full bg-sun hover:bg-amber-500 text-white text-xs font-extrabold shadow-sm transition active:scale-[0.96] shrink-0"
                    >
                      {isVi ? `Nhận +${q.xpReward} XP` : `Claim +${q.xpReward} XP`}
                    </button>
                  ) : q.claimed ? (
                    <span className="px-2.5 py-1 rounded-full bg-mint-soft text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">
                      ✓ {isVi ? 'Đã nhận' : 'Claimed'}
                    </span>
                  ) : (
                    <span className="text-xs font-extrabold text-inkMuted tabular-nums shrink-0">{pct}%</span>
                  )}
                </div>
                <div className="h-2 w-full bg-card rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${q.completed ? 'bg-mint' : 'bg-brand'}`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
