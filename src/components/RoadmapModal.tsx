import React, { useEffect, useState } from 'react';
import {
  CefrLevel,
  DailyGoalMinutes,
  FocusGoalId,
  LearningRoadmap,
  PlacementReport,
  Provider,
  RecurringMistakeSummary,
  RoadmapDurationMonths,
  RoadmapTask,
} from '../types';
import {
  generateLearningRoadmap,
  getRoadmapCompletionStats,
  refineRoadmapWithAI,
  suggestTargetCefr,
} from '../services/roadmap-generator';
import { useLang } from '../i18n/store';
import {
  X,
  CalendarDays,
  Sparkles,
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronUp,
  Play,
  Loader2,
  RefreshCw,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  roadmap: LearningRoadmap | null;
  latestPlacement: PlacementReport | null;
  recurringMistakes: RecurringMistakeSummary[];
  provider: Provider | null;
  defaultDailyMinutes: DailyGoalMinutes;
  onSaveRoadmap: (roadmap: LearningRoadmap, dailyMinutes: DailyGoalMinutes) => void;
  onLaunchTask: (task: RoadmapTask, dayNumber: number) => void;
  onToggleTask: (dayNumber: number, taskId: string, completed: boolean) => void;
}

const FOCUS_OPTIONS: { id: FocusGoalId; labelVi: string; labelEn: string }[] = [
  { id: 'daily_comm', labelVi: 'Giao tiếp đời sống', labelEn: 'Everyday Communication' },
  { id: 'workplace', labelVi: 'Giao tiếp công việc', labelEn: 'Workplace English' },
  { id: 'job_interview', labelVi: 'Phỏng vấn xin việc', labelEn: 'Job Interviews (STAR)' },
  { id: 'ielts', labelVi: 'Luyện IELTS Speaking', labelEn: 'IELTS Speaking' },
  { id: 'pronunciation_fillers', labelVi: 'Giảm từ đệm & sửa phát âm', labelEn: 'Pronunciation & Fewer Fillers' },
];

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const RoadmapModal: React.FC<Props> = ({
  isOpen,
  onClose,
  roadmap,
  latestPlacement,
  recurringMistakes,
  provider,
  defaultDailyMinutes,
  onSaveRoadmap,
  onLaunchTask,
  onToggleTask,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const [mode, setMode] = useState<'setup' | 'view'>(roadmap ? 'view' : 'setup');
  const [durationMonths, setDurationMonths] = useState<RoadmapDurationMonths>(
    roadmap?.durationMonths || 2,
  );
  const [dailyMinutes, setDailyMinutes] = useState<DailyGoalMinutes>(
    roadmap?.dailyMinutes || defaultDailyMinutes || 15,
  );
  const [focusGoals, setFocusGoals] = useState<FocusGoalId[]>(
    roadmap?.focusGoals?.length ? roadmap.focusGoals : ['workplace', 'pronunciation_fillers'],
  );
  const [startCefr, setStartCefr] = useState<CefrLevel>(
    latestPlacement?.cefrLevel || roadmap?.startCefr || 'B1',
  );
  const [targetCefr, setTargetCefr] = useState<CefrLevel>(
    roadmap?.targetCefr || suggestTargetCefr(latestPlacement?.cefrLevel || 'B1', 2),
  );
  const [useAiRefine, setUseAiRefine] = useState<boolean>(Boolean(provider));
  const [isGenerating, setIsGenerating] = useState(false);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);

  useEffect(() => {
    if (isOpen) {
      setMode(roadmap ? 'view' : 'setup');
      if (latestPlacement && !roadmap) {
        setStartCefr(latestPlacement.cefrLevel);
        setTargetCefr(suggestTargetCefr(latestPlacement.cefrLevel, durationMonths));
      }
    }
  }, [isOpen, roadmap, latestPlacement]);

  if (!isOpen) return null;

  const toggleGoal = (id: FocusGoalId) => {
    setFocusGoals((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((g) => g !== id) : prev) : [...prev, id],
    );
  };

  const handleCreate = async () => {
    setIsGenerating(true);
    try {
      let generated = generateLearningRoadmap({
        durationMonths,
        dailyMinutes,
        focusGoals,
        startCefr,
        targetCefr,
        placement: latestPlacement,
        recurringMistakes,
      });
      if (useAiRefine && provider) {
        generated = await refineRoadmapWithAI(generated, provider, latestPlacement);
      }
      onSaveRoadmap(generated, dailyMinutes);
      setExpandedWeek(1);
      setMode('view');
    } finally {
      setIsGenerating(false);
    }
  };

  const stats = roadmap ? getRoadmapCompletionStats(roadmap) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-surface border border-slate-800 rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-2xl shadow-2xl max-h-[93dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarDays className="w-5 h-5 text-indigo-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              {mode === 'setup'
                ? isVi
                  ? 'Thiết lập Lộ trình cá nhân hóa'
                  : 'Create Personalized Roadmap'
                : isVi
                  ? `Lộ trình ${roadmap?.durationMonths} tháng (${roadmap?.startCefr} → ${roadmap?.targetCefr})`
                  : `${roadmap?.durationMonths}-Month Roadmap (${roadmap?.startCefr} → ${roadmap?.targetCefr})`}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {roadmap && mode === 'view' && (
              <button
                type="button"
                onClick={() => setMode('setup')}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-indigo-300 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đổi 1–2–3 tháng' : 'Rebuild'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-5">
          {mode === 'setup' ? (
            <div className="space-y-4">
              {/* Duration 1 / 2 / 3 months */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 block">
                  {isVi ? '1. Thời lượng mục tiêu' : '1. Target Duration'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { m: 1 as const, vi: '1 tháng', subVi: '4 tuần • Tăng tốc', en: '1 Month', subEn: '4 wks • Sprint' },
                      { m: 2 as const, vi: '2 tháng', subVi: '8 tuần • Cân bằng', en: '2 Months', subEn: '8 wks • Balanced' },
                      { m: 3 as const, vi: '3 tháng', subVi: '12 tuần • Toàn diện', en: '3 Months', subEn: '12 wks • Full' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.m}
                      type="button"
                      onClick={() => {
                        setDurationMonths(opt.m);
                        setTargetCefr(suggestTargetCefr(startCefr, opt.m));
                      }}
                      className={`p-3 rounded-2xl border text-left transition ${
                        durationMonths === opt.m
                          ? 'bg-indigo-600/25 border-indigo-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-sm font-bold">{isVi ? opt.vi : opt.en}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {isVi ? opt.subVi : opt.subEn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Daily goal minutes */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 block">
                  {isVi ? '2. Thời gian học mỗi ngày' : '2. Daily Study Goal'}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {([10, 15, 20, 30] as DailyGoalMinutes[]).map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setDailyMinutes(min)}
                      className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold transition ${
                        dailyMinutes === min
                          ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      {min} {isVi ? 'phút' : 'min'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Focus Goals (multi-select) */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 block">
                  {isVi ? '3. Mục tiêu trọng tâm (chọn nhiều)' : '3. Focus Goals (multi-select)'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {FOCUS_OPTIONS.map((g) => {
                    const active = focusGoals.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGoal(g.id)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-400'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {isVi ? g.labelVi : g.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start & Target CEFR */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1.5">
                    {isVi ? '4. Trình độ bắt đầu' : '4. Starting CEFR'}
                  </label>
                  <select
                    value={startCefr}
                    onChange={(e) => {
                      const next = e.target.value as CefrLevel;
                      setStartCefr(next);
                      setTargetCefr(suggestTargetCefr(next, durationMonths));
                    }}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-sm text-white"
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1.5">
                    {isVi ? 'Mục tiêu đầu ra' : 'Target CEFR'}
                  </label>
                  <select
                    value={targetCefr}
                    onChange={(e) => setTargetCefr(e.target.value as CefrLevel)}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-sm text-white"
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {provider && (
                <label className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/80 border border-slate-800 rounded-xl p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAiRefine}
                    onChange={(e) => setUseAiRefine(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>
                    {isVi
                      ? 'Tinh chỉnh thêm chủ đề tuần 1 bằng AI theo Top 3 lỗi của bài test (tự dự phòng cục bộ nếu hết quota)'
                      : 'Optionally refine Week 1 themes with AI based on placement errors (falls back locally if quota exceeded)'}
                  </span>
                </label>
              )}

              <p className="text-[11px] text-slate-400">
                {isVi
                  ? 'ℹ️ Tạo lại hoặc đổi mốc 1–2–3 tháng vẫn giữ nguyên toàn bộ lịch sử buổi học, từ vựng và kết quả test cũ.'
                  : 'ℹ️ Rebuilding or changing duration keeps all your past session history, flashcards, and placement records.'}
              </p>

              <button
                type="button"
                disabled={isGenerating}
                onClick={handleCreate}
                className="min-h-[52px] w-full rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isVi ? 'Đang khởi tạo lộ trình...' : 'Building roadmap...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isVi
                        ? `Tạo lộ trình ${durationMonths} tháng (${durationMonths * 4} tuần)`
                        : `Generate ${durationMonths}-Month Plan (${durationMonths * 4} Weeks)`}
                    </span>
                  </>
                )}
              </button>
            </div>
          ) : (
            roadmap && (
              <div className="space-y-4">
                {/* Summary & Progress */}
                {stats && (
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">
                        {isVi
                          ? `Tiến độ: ${stats.completedTasks}/${stats.totalTasks} nhiệm vụ (${stats.completedDays}/${stats.totalDays} ngày)`
                          : `Progress: ${stats.completedTasks}/${stats.totalTasks} tasks (${stats.completedDays}/${stats.totalDays} days)`}
                      </span>
                      <span className="font-bold text-emerald-300">{stats.percent}%</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 rounded-full"
                        style={{ width: `${Math.max(3, stats.percent)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Phases Overview */}
                <div className="space-y-2">
                  {roadmap.phases.map((ph) => (
                    <div
                      key={ph.phaseIndex}
                      className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-3"
                    >
                      <div className="text-xs font-bold text-indigo-200">
                        {isVi ? ph.titleVi : ph.titleEn}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        {isVi ? ph.goalVi : ph.goalEn}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Week-by-Week Accordion */}
                <div className="space-y-2">
                  {Array.from({ length: roadmap.totalWeeks }, (_, i) => i + 1).map((weekNum) => {
                    const weekDays = roadmap.days.filter((d) => d.weekNumber === weekNum);
                    const doneInWeek = weekDays.reduce(
                      (acc, d) => acc + d.tasks.filter((t) => t.completed).length,
                      0,
                    );
                    const totalInWeek = weekDays.reduce((acc, d) => acc + d.tasks.length, 0);
                    const isOpenWeek = expandedWeek === weekNum;
                    const hasMilestone = weekDays.some((d) => d.isMilestoneReassessment);

                    return (
                      <div
                        key={weekNum}
                        className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedWeek(isOpenWeek ? 0 : weekNum)}
                          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-white">
                              {isVi ? `Tuần ${weekNum}` : `Week ${weekNum}`}
                            </span>
                            {hasMilestone && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                ⭐ {isVi ? 'Đánh giá lại' : 'Re-assessment'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <span>
                              {doneInWeek}/{totalInWeek}
                            </span>
                            {isOpenWeek ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </div>
                        </button>

                        {isOpenWeek && (
                          <div className="px-3 pb-3 space-y-2 border-t border-slate-800/80 pt-2.5">
                            {weekDays.map((day) => (
                              <div
                                key={day.dayNumber}
                                className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-indigo-300">
                                    {isVi ? `Ngày ${day.dayNumber}` : `Day ${day.dayNumber}`} •{' '}
                                    {isVi ? day.themeVi : day.themeEn}
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {day.tasks.map((task) => (
                                    <div
                                      key={task.id}
                                      className="flex items-center justify-between gap-2 text-xs bg-slate-900/90 rounded-lg px-2.5 py-2"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onToggleTask(day.dayNumber, task.id, !task.completed)
                                          }
                                          className="shrink-0 text-slate-400 hover:text-emerald-400"
                                        >
                                          {task.completed ? (
                                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                          ) : (
                                            <Circle className="w-4 h-4" />
                                          )}
                                        </button>
                                        <span
                                          className={`truncate ${
                                            task.completed ? 'line-through text-slate-500' : 'text-slate-200'
                                          }`}
                                        >
                                          {isVi ? task.titleVi : task.titleEn}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onLaunchTask(task, day.dayNumber);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 text-indigo-200 font-semibold flex items-center gap-1 shrink-0"
                                      >
                                        <Play className="w-3 h-3" />
                                        <span>{isVi ? 'Học' : 'Go'}</span>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
