import React from 'react';
import { motion } from 'framer-motion';
import {
  GamificationState,
  LearningRoadmap,
  RoadmapTask,
} from '../types';
import {
  ACHIEVEMENT_DEFS,
  getTotalActiveMinutes,
} from '../services/gamification';
import {
  getActiveRoadmapDay,
  getRoadmapCompletionStats,
} from '../services/roadmap-generator';
import { useLang } from '../i18n/store';
import {
  Map as MapIcon,
  Lock,
  CheckCircle2,
  Play,
  Trophy,
  CalendarDays,
  Sparkles,
  Flag,
} from 'lucide-react';

interface Props {
  roadmap: LearningRoadmap | null;
  gamification: GamificationState;
  streakDays: number;
  onStartTask: (task: RoadmapTask, dayNumber: number) => void;
  onOpenRoadmapCreator: () => void;
  onStartReassessment: () => void;
}

export const JourneyTab: React.FC<Props> = ({
  roadmap,
  gamification,
  streakDays,
  onStartTask,
  onOpenRoadmapCreator,
  onStartReassessment,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const totalActiveMin = getTotalActiveMinutes(gamification);
  const activeDay = roadmap ? getActiveRoadmapDay(roadmap) : null;
  const stats = roadmap ? getRoadmapCompletionStats(roadmap) : null;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-5">
      {/* Journey Header Card */}
      <section className="fluently-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <MapIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-ink">
                {isVi ? 'Bản đồ Hành trình nói tiếng Anh' : 'Your Speaking Journey Map'}
              </h2>
              <p className="text-xs text-inkMuted mt-0.5">
                {roadmap
                  ? isVi
                    ? `Lộ trình ${roadmap.durationMonths} tháng (${roadmap.totalWeeks} tuần) • Mục tiêu ${roadmap.startCefr} → ${roadmap.targetCefr}`
                    : `${roadmap.durationMonths}-Month Plan (${roadmap.totalWeeks} weeks) • ${roadmap.startCefr} → ${roadmap.targetCefr}`
                  : isVi
                  ? 'Tạo lộ trình 1 / 2 / 3 tháng cá nhân hóa theo trình độ & sở thích'
                  : 'Generate a personalized 1 / 2 / 3-month speaking path'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenRoadmapCreator}
            className="fluently-btn-secondary px-3.5 py-2 text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 text-brand" />
            {roadmap ? (isVi ? 'Đổi lộ trình' : 'Edit Plan') : (isVi ? 'Tạo lộ trình' : 'Create Plan')}
          </button>
        </div>

        {roadmap && stats && (
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="bg-cardMuted rounded-2xl p-3 text-center">
              <div className="text-lg font-extrabold text-brand tabular-nums">{stats.percent}%</div>
              <div className="text-[11px] font-semibold text-inkMuted">{isVi ? 'Hoàn thành' : 'Completed'}</div>
            </div>
            <div className="bg-cardMuted rounded-2xl p-3 text-center">
              <div className="text-lg font-extrabold text-mint tabular-nums">{totalActiveMin}m</div>
              <div className="text-[11px] font-semibold text-inkMuted">{isVi ? 'Tổng phút nói' : 'Active Mins'}</div>
            </div>
            <div className="bg-cardMuted rounded-2xl p-3 text-center">
              <div className="text-lg font-extrabold text-streak tabular-nums">{streakDays}d</div>
              <div className="text-[11px] font-semibold text-inkMuted">{isVi ? 'Chuỗi hiện tại' : 'Streak'}</div>
            </div>
          </div>
        )}
      </section>

      {/* VISUAL MODULE PATH */}
      {!roadmap ? (
        <section className="fluently-call-bg border border-brand/20 rounded-3xl p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-brand text-white flex items-center justify-center shadow-brand-soft">
            <Sparkles className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-ink">
            {isVi ? 'Chưa có lộ trình học cá nhân hóa' : 'No Personalized Roadmap Yet'}
          </h3>
          <p className="text-xs sm:text-sm text-inkBody max-w-md mx-auto">
            {isVi
              ? 'Hệ thống tự động sinh khung lộ trình 4 / 8 / 12 tuần ngay trên máy (không bao giờ trắng màn hình kể cả khi hết quota AI).'
              : 'Instantly generates a 4 / 8 / 12-week path locally, with optional AI customization.'}
          </p>
          <button type="button" onClick={onOpenRoadmapCreator} className="fluently-btn-primary px-6 py-3.5 text-sm">
            <CalendarDays className="w-4 h-4" />
            {isVi ? 'Tạo lộ trình 1–3 tháng ngay' : 'Create 1–3 Month Path'}
          </button>
        </section>
      ) : (
        <section className="space-y-4">
          {roadmap.phases.map((phase, pIdx) => {
            const phaseDays = roadmap.days.filter(
              (d) => d.weekNumber >= phase.startWeek && d.weekNumber <= phase.endWeek,
            );
            const allTasks = phaseDays.flatMap((d) => d.tasks);
            const doneTasks = allTasks.filter((t) => t.completed);
            const requiredMinutes = Math.max(20, allTasks.reduce((s, t) => s + t.minutes, 0));
            const doneMinutes = doneTasks.reduce((s, t) => s + t.minutes, 0);
            const phasePct = Math.min(100, Math.round((doneMinutes / requiredMinutes) * 100));

            const isCurrentPhase =
              activeDay && activeDay.weekNumber >= phase.startWeek && activeDay.weekNumber <= phase.endWeek;
            const isCompleted = phasePct >= 100;
            const isLocked = pIdx > 0 && !isCurrentPhase && !isCompleted && doneTasks.length === 0;

            // Show up to 4 sample upcoming/active lessons inside this module
            const featuredDays = phaseDays.slice(0, 4);

            return (
              <motion.div
                key={phase.phaseIndex}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: pIdx * 0.06 }}
                className={`fluently-card p-4 sm:p-5 space-y-3.5 relative ${
                  isCurrentPhase ? 'ring-2 ring-brand/25 border-brand/50' : ''
                } ${isLocked ? 'opacity-75' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                        isCompleted
                          ? 'bg-mint text-white'
                          : isCurrentPhase
                          ? 'bg-brand text-white shadow-brand-soft'
                          : 'bg-cardMuted text-inkMuted'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : isLocked ? <Lock className="w-4 h-4" /> : pIdx + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-extrabold text-brand uppercase">
                          {isVi ? `Chặng ${pIdx + 1} • Tuần ${phase.startWeek}–${phase.endWeek}` : `Module ${pIdx + 1} • Weeks ${phase.startWeek}–${phase.endWeek}`}
                        </span>
                        {isCurrentPhase && (
                          <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-extrabold">
                            {isVi ? 'Đang học' : 'Current'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-ink mt-0.5">
                        {isVi ? phase.titleVi : phase.titleEn}
                      </h3>
                      <p className="text-xs text-inkMuted mt-0.5">{isVi ? phase.goalVi : phase.goalEn}</p>
                    </div>
                  </div>
                </div>

                {/* Module Active Minutes Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-inkMuted">{isVi ? 'Thời lượng nói của chặng' : 'Module speaking progress'}</span>
                    <span className="text-ink tabular-nums">
                      {doneMinutes} / {requiredMinutes} {isVi ? 'phút nói' : 'min'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-cardMuted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${isCompleted ? 'bg-mint' : 'bg-brand'}`}
                      style={{ width: `${Math.max(4, phasePct)}%` }}
                    />
                  </div>
                </div>

                {/* Interactive Path Nodes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {featuredDays.map((day) => {
                    const primaryTask = day.tasks[0];
                    if (!primaryTask) return null;
                    const dayDone = day.tasks.every((t) => t.completed);
                    return (
                      <button
                        key={day.dayNumber}
                        type="button"
                        onClick={() => onStartTask(primaryTask, day.dayNumber)}
                        className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition active:scale-[0.98] ${
                          dayDone
                            ? 'bg-mint-soft/70 border-mint/30'
                            : activeDay?.dayNumber === day.dayNumber
                            ? 'bg-brand-soft/70 border-brand/45'
                            : 'bg-cardMuted/60 hover:bg-cardMuted border-line'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] font-extrabold text-inkMuted">
                            {isVi ? `Ngày ${day.dayNumber}` : `Day ${day.dayNumber}`} • {primaryTask.minutes}m
                          </div>
                          <div className="text-xs font-bold text-ink truncate">
                            {isVi ? primaryTask.titleVi : primaryTask.titleEn}
                          </div>
                        </div>
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            dayDone ? 'bg-mint text-white' : 'bg-card border border-line text-brand'
                          }`}
                        >
                          {dayDone ? <CheckCircle2 className="w-4 h-4" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Milestone Re-assessment CTA at end of phase (Week 4 / 8 / 12) */}
                {phase.endWeek % 4 === 0 && (
                  <button
                    type="button"
                    onClick={onStartReassessment}
                    className="w-full py-2.5 px-4 rounded-2xl bg-sun-soft hover:bg-amber-100 dark:hover:bg-amber-900/30 border border-sun/35 text-amber-800 dark:text-amber-200 text-xs font-extrabold flex items-center justify-between transition"
                  >
                    <span className="flex items-center gap-2">
                      <Flag className="w-4 h-4 text-sun" />
                      {isVi
                        ? `Mốc Tuần ${phase.endWeek}: Bài Đánh giá lại (Re-assessment) so sánh trước – sau`
                        : `Week ${phase.endWeek} Milestone: Re-assessment (Before vs After)`}
                    </span>
                    <span>→</span>
                  </button>
                )}
              </motion.div>
            );
          })}
        </section>
      )}

      {/* ACHIEVEMENTS MILESTONES GALLERY */}
      <section className="fluently-card p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-extrabold text-ink flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-streak-soft text-streak flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </span>
            {isVi ? 'Huy hiệu cột mốc (Achievements)' : 'Milestone Achievements'}
          </h3>
          <span className="text-xs font-bold text-inkMuted tabular-nums">
            {gamification.unlockedAchievementIds.length} / {ACHIEVEMENT_DEFS.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {ACHIEVEMENT_DEFS.map((ach) => {
            const unlocked = gamification.unlockedAchievementIds.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`p-3 rounded-2xl border text-center space-y-1 transition ${
                  unlocked
                    ? 'bg-sun-soft/70 border-sun/40 shadow-sm'
                    : 'bg-cardMuted/60 border-line opacity-60 grayscale'
                }`}
              >
                <div className="text-2xl">{ach.icon}</div>
                <div className="text-xs font-extrabold text-ink leading-tight">
                  {isVi ? ach.titleVi : ach.titleEn}
                </div>
                <div className="text-[10px] text-inkMuted leading-snug">
                  {isVi ? ach.descVi : ach.descEn}
                </div>
                {unlocked && (
                  <div className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                    +{ach.xpBonus} XP ✓
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
