import React, { useMemo, useState } from 'react';
import {
  CefrLevel,
  CoachRole,
  DailyGoalMinutes,
  GamificationState,
  LearningRoadmap,
  OnboardingProfile,
  PlacementReport,
  RecurringMistakeSummary,
  RoadmapDurationMonths,
} from '../types';
import { ACHIEVEMENT_DEFS, DailyQuestItem } from '../services/gamification';
import { CircularGoalRing } from './FluentlyEffects';
import {
  Play,
  Lock,
  Award,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  X,
  Trophy,
  Target,
} from 'lucide-react';

interface Props {
  cefr: CefrLevel;
  overallScore: number;
  totalActiveMinutes: number;
  roadmap: LearningRoadmap | null;
  roadmapMonths: RoadmapDurationMonths;
  onChangeRoadmapMonths: (months: RoadmapDurationMonths) => void;
  onboarding: OnboardingProfile;
  recurringMistakes: RecurringMistakeSummary[];
  latestPlacement: PlacementReport | null;
  gamification: GamificationState;
  dailyQuests: DailyQuestItem[];
  dailyGoalMinutes: DailyGoalMinutes;
  onClaimQuest: (questId: 'speak_goal' | 'retry_drill' | 'mini_or_flash', xpReward: number) => void;
  onStartModuleCall: (role: CoachRole, topicPrompt?: string) => void;
  onStartReassessment: () => void;
}

const CEFR_META: Record<CefrLevel, { labelVi: string; next?: CefrLevel }> = {
  A1: { labelVi: 'Sơ cấp', next: 'A2' },
  A2: { labelVi: 'Cơ bản', next: 'B1' },
  B1: { labelVi: 'Trung cấp', next: 'B2' },
  B2: { labelVi: 'Khá', next: 'C1' },
  C1: { labelVi: 'Nâng cao', next: 'C2' },
  C2: { labelVi: 'Thành thạo' },
};

const INTEREST_LABELS: Record<string, string> = {
  tech_ai: 'Công nghệ & AI',
  daily_life: 'Đời sống hàng ngày',
  travel: 'Du lịch',
  business: 'Kinh doanh',
  career: 'Sự nghiệp',
  movies_music: 'Phim & Nhạc',
  health_fitness: 'Sức khỏe',
  food_culture: 'Ẩm thực',
};

interface ModuleCardData {
  index: number;
  title: string;
  targetMinutes: number;
  completedMinutes: number;
  unlocked: boolean;
  tags: Array<{ label: string; tone: 'blue' | 'amber' | 'rose' | 'mint' }>;
  role: CoachRole;
  isMonthMilestone?: boolean;
  monthNumber?: number;
}

export const ProgressModulesTab: React.FC<Props> = ({
  cefr,
  overallScore,
  totalActiveMinutes,
  roadmapMonths,
  onChangeRoadmapMonths,
  onboarding,
  recurringMistakes,
  gamification,
  dailyQuests,
  onClaimQuest,
  onStartModuleCall,
  onStartReassessment,
}) => {
  const [showQuestsSheet, setShowQuestsSheet] = useState(false);

  const meta = CEFR_META[cefr] || CEFR_META.B1;
  const levelProgressPct = Math.max(12, Math.min(96, overallScore > 0 ? overallScore : 42));
  const gapToNext = Math.max(4, 100 - levelProgressPct);

  const modules = useMemo<ModuleCardData[]>(() => {
    const count = roadmapMonths * 3; // 3, 6, or 9 modules for 1, 2, 3 months
    const minsPerModule = 30;
    const interestTag =
      INTEREST_LABELS[onboarding.interests[0]] || onboarding.customInterest || 'Giao tiếp hàng ngày';
    const mistake1 = recurringMistakes[0]?.pattern || 'Thì quá khứ';
    const mistake2 = recurringMistakes[1]?.pattern || 'Âm đuôi /s/';

    const templates: Array<{ title: string; role: CoachRole; defaultTags: string[] }> = [
      { title: 'Phản xạ tự nhiên & Sửa lỗi cốt lõi', role: 'friendly_chat', defaultTags: [mistake1, mistake2, 'Từ đệm um/uh', interestTag] },
      { title: 'Mở rộng câu & Vốn từ thực tế', role: 'vocabulary_builder', defaultTags: ['Từ nối ý', 'Nâng cấp từ A2→B2', interestTag] },
      { title: 'Giao tiếp công sở & Phỏng vấn tự tin', role: 'workplace_comm', defaultTags: ['Họp nhóm', 'Trả lời STAR', 'Ngữ điệu tự nhiên'] },
      { title: 'Tranh luận & Diễn đạt quan điểm', role: 'debate_partner', defaultTags: ['Phản biện lịch sự', 'Cấu trúc điều kiện', 'Tốc độ nói ổn định'] },
      { title: 'Phỏng vấn chuyên sâu & Đàm phán', role: 'job_interview', defaultTags: ['Xử lý câu hỏi khó', 'Từ vựng chuyên ngành', 'Tự tin trả lời'] },
      { title: 'Kể chuyện mạch lạc & Thuyết trình', role: 'storytelling', defaultTags: ['Mạch lạc ý tưởng', 'Nhấn trọng âm', 'Tóm tắt súc tích'] },
      { title: 'IELTS & Tư duy học thuật', role: 'ielts_examiner', defaultTags: ['Part 2 dài 2 phút', 'Từ vựng C1', 'Lập luận đa chiều'] },
      { title: 'Giao tiếp tình huống thực chiến', role: 'roleplay_scenario', defaultTags: ['Xử lý bất ngờ', 'Thành ngữ bản xứ', 'Phản xạ nhanh'] },
      { title: 'Hoàn thiện phong thái bản xứ', role: 'friendly_chat', defaultTags: ['Tinh chỉnh phát âm', 'Giảm 100% từ đệm', 'Tự nhiên như bản xứ'] },
    ];

    const list: ModuleCardData[] = [];
    for (let i = 0; i < count; i++) {
      const tpl = templates[i % templates.length];
      const consumedBefore = i * minsPerModule;
      const doneInThis = Math.max(0, Math.min(minsPerModule, Math.round(totalActiveMinutes - consumedBefore)));
      const unlocked = i === 0 || totalActiveMinutes >= consumedBefore;
      const tones: Array<'blue' | 'amber' | 'rose' | 'mint'> = ['rose', 'amber', 'blue', 'mint'];

      list.push({
        index: i + 1,
        title: tpl.title,
        targetMinutes: minsPerModule,
        completedMinutes: doneInThis,
        unlocked,
        tags: tpl.defaultTags.slice(0, 4).map((label, idx) => ({
          label,
          tone: tones[idx % tones.length],
        })),
        role: tpl.role,
        isMonthMilestone: (i + 1) % 3 === 0,
        monthNumber: Math.ceil((i + 1) / 3),
      });
    }
    return list;
  }, [roadmapMonths, totalActiveMinutes, onboarding, recurringMistakes]);

  const tagClass = (tone: 'blue' | 'amber' | 'rose' | 'mint') => {
    if (tone === 'rose') return 'bg-coral-soft text-rose-700 dark:text-rose-300';
    if (tone === 'amber') return 'bg-sun-soft text-amber-800 dark:text-amber-300';
    if (tone === 'mint') return 'bg-mint-soft text-emerald-700 dark:text-emerald-300';
    return 'bg-brand-soft text-brand';
  };

  const unclaimedQuestsCount = dailyQuests.filter((q) => q.completed && !q.claimed).length;

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <header className="pt-1 flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-ink tracking-tight">Tiến độ</h1>
        <span className="text-xs font-bold text-inkMuted tabular-nums">
          Tổng nói: {Math.round(totalActiveMinutes)} phút
        </span>
      </header>

      {/* TOP OVERVIEW CARD */}
      <section className="fluently-card p-5 space-y-4">
        <div className="flex items-center gap-4">
          <CircularGoalRing progressPct={levelProgressPct} size={76} strokeWidth={7} completed={levelProgressPct >= 100}>
            <span className="text-base font-extrabold text-ink">{levelProgressPct}%</span>
          </CircularGoalRing>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-extrabold">
              Trình độ hiện tại
            </span>
            <h2 className="text-lg font-extrabold text-ink mt-1">
              {cefr} — {meta.labelVi}
            </h2>
            <p className="text-xs text-inkMuted mt-0.5">
              {meta.next
                ? `Còn ${gapToNext}% nữa để chạm mốc ${meta.next}`
                : 'Bạn đang ở đẳng cấp cao nhất C2!'}
            </p>
          </div>
        </div>

        {/* 1 / 2 / 3 MONTHS SELECTOR */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-cardMuted">
          {([1, 2, 3] as RoadmapDurationMonths[]).map((m) => {
            const active = roadmapMonths === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onChangeRoadmapMonths(m)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition ${
                  active
                    ? 'bg-card text-brand shadow-fluently'
                    : 'text-inkMuted hover:text-ink'
                }`}
              >
                {m} tháng
              </button>
            );
          })}
        </div>
      </section>

      {/* VERTICAL MODULES LIST */}
      <section className="space-y-3">
        {modules.map((mod) => {
          const pct = Math.min(100, Math.round((mod.completedMinutes / mod.targetMinutes) * 100));
          const left = Math.max(0, mod.targetMinutes - mod.completedMinutes);
          const done = mod.completedMinutes >= mod.targetMinutes;

          return (
            <div key={mod.index} className="space-y-3">
              <div
                className={`fluently-card p-4 space-y-3 transition ${
                  !mod.unlocked ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                          done
                            ? 'bg-mint-soft text-mint'
                            : mod.unlocked
                            ? 'bg-brand-soft text-brand'
                            : 'bg-cardMuted text-inkMuted'
                        }`}
                      >
                        Chặng {mod.index}
                      </span>
                      {done && <CheckCircle2 className="w-4 h-4 text-mint" />}
                    </div>
                    <h3 className="text-sm font-extrabold text-ink mt-1.5">{mod.title}</h3>
                  </div>

                  {!mod.unlocked && (
                    <div className="w-8 h-8 rounded-xl bg-cardMuted text-inkMuted flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                  )}
                </div>

                {mod.unlocked && (
                  <>
                    <p className="text-xs text-inkBody leading-relaxed">
                      {done
                        ? 'Bạn đã hoàn thành chặng này!'
                        : `Bạn đã nói ${mod.completedMinutes} phút. Nói thêm ${left} phút nữa để hoàn thành chặng này.`}
                    </p>

                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-full bg-cardMuted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            done ? 'bg-mint' : 'bg-brand'
                          }`}
                          style={{ width: `${Math.max(pct, 4)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-bold text-inkMuted tabular-nums">
                        <span>{mod.completedMinutes} / {mod.targetMinutes} phút</span>
                        <span>{pct}%</span>
                      </div>
                    </div>
                  </>
                )}

                {/* Personalized topic & weakness tags */}
                <div className="flex flex-wrap gap-1.5">
                  {mod.tags.map((tg, idx) => (
                    <span
                      key={idx}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${tagClass(tg.tone)}`}
                    >
                      {tg.label}
                    </span>
                  ))}
                </div>

                {mod.unlocked && (
                  <button
                    type="button"
                    onClick={() => onStartModuleCall(mod.role, mod.title)}
                    className="w-full min-h-[46px] rounded-2xl bg-brand hover:bg-brand-hover text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-brand-soft transition active:scale-[0.98]"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Luyện tiếp chặng này</span>
                  </button>
                )}
              </div>

              {/* Monthly CEFR Reassessment Milestone */}
              {mod.isMonthMilestone && (
                <button
                  type="button"
                  onClick={onStartReassessment}
                  className="w-full px-4 py-3 rounded-2xl bg-brand-soft/70 border border-dashed border-brand/35 flex items-center justify-between text-left transition active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-brand shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold text-brand">
                        Cập nhật điểm CEFR — Cuối tháng {mod.monthNumber}
                      </p>
                      <p className="text-[11px] text-inkMuted">Đánh giá lại trình độ để nâng cấp lộ trình</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-brand shrink-0" />
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* COMPACT LINK TO BADGES & DAILY QUESTS */}
      <button
        type="button"
        onClick={() => setShowQuestsSheet(true)}
        className="w-full fluently-card px-4 py-3.5 flex items-center justify-between text-left hover:border-brand/40 transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sun-soft text-sun flex items-center justify-center">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-ink">Huy hiệu & Nhiệm vụ ngày</p>
            <p className="text-[11px] text-inkMuted">
              {gamification.xp} XP • {gamification.unlockedAchievementIds.length}/{ACHIEVEMENT_DEFS.length} huy hiệu
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {unclaimedQuestsCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-streak text-white text-[10px] font-extrabold">
              +{unclaimedQuestsCount}
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-inkMuted" />
        </div>
      </button>

      {/* BADGES & DAILY QUESTS BOTTOM SHEET */}
      {showQuestsSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-5 shadow-fluently-lg max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-sun" />
                <h3 className="text-base font-extrabold text-ink">Huy hiệu & Nhiệm vụ ngày</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuestsSheet(false)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold text-inkMuted uppercase tracking-wider">Nhiệm vụ hôm nay</p>
              {dailyQuests.map((q) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-2xl bg-cardMuted/70 border border-line flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">{q.titleVi}</p>
                    <p className="text-[11px] text-inkMuted mt-0.5">
                      {q.progress} / {q.target} • +{q.xpReward} XP
                    </p>
                  </div>
                  {q.claimed ? (
                    <span className="text-xs font-extrabold text-mint shrink-0">Đã nhận ✓</span>
                  ) : q.completed ? (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(q.id, q.xpReward)}
                      className="px-3 py-1.5 rounded-xl bg-mint text-white text-xs font-extrabold shrink-0"
                    >
                      Nhận XP
                    </button>
                  ) : (
                    <Target className="w-4 h-4 text-inkMuted shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold text-inkMuted uppercase tracking-wider">Huy hiệu đã mở khóa</p>
              <div className="grid grid-cols-2 gap-2.5">
                {ACHIEVEMENT_DEFS.map((ach) => {
                  const unlocked = gamification.unlockedAchievementIds.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-3 rounded-2xl border ${
                        unlocked
                          ? 'bg-sun-soft/60 border-sun/30'
                          : 'bg-cardMuted/40 border-line opacity-55'
                      }`}
                    >
                      <div className="text-lg">{ach.icon}</div>
                      <p className="text-xs font-extrabold text-ink mt-1">{ach.titleVi}</p>
                      <p className="text-[10px] text-inkMuted mt-0.5 leading-snug">{ach.descVi}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
