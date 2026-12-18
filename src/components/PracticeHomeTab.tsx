import React, { useState } from 'react';
import {
  AuthUserProfile,
  CoachRole,
  DailyGoalMinutes,
  InterviewConfig,
  OnboardingProfile,
  PlacementReport,
} from '../types';
import { WeekDayStripItem } from '../services/gamification';
import { CircularGoalRing } from './FluentlyEffects';
import { INTERVIEW_PRESETS } from '../services/interview-presets';
import { SkillStudioTab } from '../services/skills-studio';
import {
  Flame,
  Play,
  BookOpen,
  Headphones,
  ChevronRight,
  KeyRound,
  ShieldCheck,
  X,
  Check,
  Sparkles,
  User,
} from 'lucide-react';

interface Props {
  hasApiKey: boolean;
  onboarding: OnboardingProfile;
  authUser: AuthUserProfile | null;
  todayActiveMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  streakDays: number;
  streakFreezes: number;
  weekStrip: WeekDayStripItem[];
  latestPlacement: PlacementReport | null;
  interviewConfig: InterviewConfig;
  onUpdateInterviewConfig: (next: InterviewConfig) => void;
  onOpenApiKeyWizard: () => void;
  onOpenMoreTab: () => void;
  onSelectTutorAvatar: (name: string, gender: 'female' | 'male', voice: string) => void;
  onStartPlacement: () => void;
  onStartQuickCall: (role: CoachRole, customTopic?: string) => void;
  onOpenVocabularyMode: () => void;
  onOpenSkillStudio: (tab: SkillStudioTab) => void;
}

export const TUTOR_CHARACTERS = [
  {
    name: 'Chloe',
    gender: 'female' as const,
    voice: 'Aoede',
    accent: 'Mỹ • Ấm áp',
    bg: 'from-sky-400 to-indigo-500',
    hair: '#3B2314',
    skin: '#FCD5B5',
    shirt: '#FFFFFF',
  },
  {
    name: 'Leo',
    gender: 'male' as const,
    voice: 'Puck',
    accent: 'Anh • Năng động',
    bg: 'from-emerald-400 to-teal-600',
    hair: '#1E293B',
    skin: '#F5C6A5',
    shirt: '#E0F2FE',
  },
  {
    name: 'Maya',
    gender: 'female' as const,
    voice: 'Kore',
    accent: 'Mỹ • Sắc sảo',
    bg: 'from-violet-400 to-fuchsia-600',
    hair: '#1F1B24',
    skin: '#E6B18A',
    shirt: '#FEF3C7',
  },
  {
    name: 'Ryan',
    gender: 'male' as const,
    voice: 'Charon',
    accent: 'Úc • Trầm ấm',
    bg: 'from-amber-400 to-orange-500',
    hair: '#5C3A21',
    skin: '#F8D4BA',
    shirt: '#DBEAFE',
  },
];

export const TutorAvatar3D: React.FC<{ name: string; size?: 'sm' | 'md' | 'lg' }> = ({
  name,
  size = 'lg',
}) => {
  const tutor = TUTOR_CHARACTERS.find((t) => t.name === name) || TUTOR_CHARACTERS[0];
  const dims =
    size === 'sm' ? 'w-10 h-10' : size === 'md' ? 'w-14 h-14' : 'w-[88px] h-[88px]';

  return (
    <div
      className={`${dims} rounded-[24px] bg-gradient-to-br ${tutor.bg} p-1 shadow-lg relative overflow-hidden shrink-0 ring-2 ring-white/30`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <radialGradient id={`glow-${tutor.name}`} cx="35%" cy="25%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" rx="22" fill={`url(#glow-${tutor.name})`} />
        {/* Shoulders */}
        <path d="M18 96 C20 74, 34 68, 50 68 C66 68, 80 74, 82 96 Z" fill={tutor.shirt} />
        {/* Neck */}
        <rect x="43" y="58" width="14" height="14" rx="6" fill={tutor.skin} />
        {/* Hair back for female */}
        {tutor.gender === 'female' && (
          <path
            d="M24 44 C24 22, 76 22, 76 44 L78 66 C70 68, 30 68, 22 66 Z"
            fill={tutor.hair}
          />
        )}
        {/* Face */}
        <circle cx="50" cy="44" r="21" fill={tutor.skin} />
        {/* Hair top */}
        <path
          d={
            tutor.gender === 'female'
              ? 'M28 40 C29 22, 71 22, 72 40 C64 31, 38 30, 28 40 Z'
              : 'M29 39 C30 20, 70 20, 71 39 C63 32, 37 32, 29 39 Z'
          }
          fill={tutor.hair}
        />
        {/* Eyes */}
        <circle cx="42" cy="45" r="2.6" fill="#0F172A" />
        <circle cx="58" cy="45" r="2.6" fill="#0F172A" />
        <circle cx="43" cy="44" r="0.9" fill="#FFFFFF" />
        <circle cx="59" cy="44" r="0.9" fill="#FFFFFF" />
        {/* Cheeks */}
        <ellipse cx="36" cy="50" rx="3.5" ry="2" fill="#FB7185" opacity="0.35" />
        <ellipse cx="64" cy="50" rx="3.5" ry="2" fill="#FB7185" opacity="0.35" />
        {/* Warm smile */}
        <path
          d="M43 53 Q50 59 57 53"
          fill="none"
          stroke="#7C2D12"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Headset mic */}
        <path
          d="M28 44 C28 54, 34 57, 44 57"
          fill="none"
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="45" cy="57" r="2.2" fill="#2563EB" />
      </svg>
    </div>
  );
};

const QUICK_CHIPS: Array<{
  id: string;
  emoji: string;
  label: string;
  action: 'call' | 'interview' | 'custom';
  role?: CoachRole;
}> = [
  { id: 'chat', emoji: '💬', label: 'Trò chuyện', action: 'call', role: 'friendly_chat' },
  { id: 'interview', emoji: '💼', label: 'Phỏng vấn xin việc', action: 'interview', role: 'job_interview' },
  { id: 'work', emoji: '🏢', label: 'Giao tiếp công sở', action: 'call', role: 'workplace_comm' },
  { id: 'ielts', emoji: '🎯', label: 'IELTS', action: 'call', role: 'ielts_examiner' },
  { id: 'custom', emoji: '✨', label: 'Tự tạo chủ đề', action: 'custom', role: 'friendly_chat' },
];

export const PracticeHomeTab: React.FC<Props> = ({
  hasApiKey,
  onboarding,
  authUser,
  todayActiveMinutes,
  dailyGoalMinutes,
  streakDays,
  streakFreezes,
  weekStrip,
  latestPlacement,
  interviewConfig,
  onUpdateInterviewConfig,
  onOpenApiKeyWizard,
  onOpenMoreTab,
  onSelectTutorAvatar,
  onStartPlacement,
  onStartQuickCall,
  onOpenVocabularyMode,
  onOpenSkillStudio,
}) => {
  const [showStreakSheet, setShowStreakSheet] = useState(false);
  const [showTutorSheet, setShowTutorSheet] = useState(false);
  const [showInterviewSheet, setShowInterviewSheet] = useState(false);
  const [showCustomSheet, setShowCustomSheet] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState('');

  const remainingMinutes = Math.max(0, Math.ceil(dailyGoalMinutes - todayActiveMinutes));
  const goalPct = Math.min(100, Math.round((todayActiveMinutes / Math.max(1, dailyGoalMinutes)) * 100));
  const goalCompleted = todayActiveMinutes >= dailyGoalMinutes;
  const userName = authUser?.displayName?.split(' ')[0] || 'bạn';

  return (
    <div className="space-y-5">
      {/* BLOCK 1: MINIMAL TOP BAR (1 ROW) */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <CircularGoalRing progressPct={goalPct} size={38} strokeWidth={4} completed={goalCompleted}>
            <span className="text-[10px] font-extrabold text-ink">
              {goalCompleted ? '✓' : `${Math.round(todayActiveMinutes)}`}
            </span>
          </CircularGoalRing>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-inkMuted leading-none">
              MỤC TIÊU HÔM NAY
            </p>
            <p className="text-sm font-extrabold text-ink tabular-nums mt-0.5 truncate">
              {Math.round(todayActiveMinutes)} / {dailyGoalMinutes} phút
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowStreakSheet(true)}
            aria-label="Xem chuỗi ngày học"
            className="min-h-[40px] px-3 rounded-full bg-streak-soft border border-streak/25 text-streak font-extrabold text-xs flex items-center gap-1.5 transition active:scale-95"
          >
            <Flame className="w-4 h-4 fill-streak text-streak" />
            <span className="tabular-nums">{streakDays}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMoreTab}
            aria-label="Tài khoản và cài đặt"
            className="w-10 h-10 rounded-full bg-card border border-line flex items-center justify-center overflow-hidden shadow-fluently transition active:scale-95"
          >
            {authUser?.photoURL ? (
              <img src={authUser.photoURL} alt={userName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-5 h-5 text-inkBody" />
            )}
          </button>
        </div>
      </header>

      {/* BLOCK 2: LARGE ROYAL BLUE HERO CARD */}
      <section className="space-y-3">
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#2563EB] to-[#4F46E5] p-5 text-white shadow-brand-soft">
          {/* Subtle decorative light orbs */}
          <div
            aria-hidden="true"
            className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/10 blur-xl pointer-events-none"
          />

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-2">
              {!latestPlacement ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                    <Sparkles className="w-3 h-3" />
                    Bước đầu tiên
                  </span>
                  <h2 className="text-[20px] font-extrabold leading-snug tracking-tight">
                    Đo trình độ nói trong 3 phút
                  </h2>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    Gọi nhanh với gia sư {onboarding.tutorName} để đo CEFR & tạo lộ trình riêng.
                  </p>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                    Trình độ {latestPlacement.cefrLevel} • Gia sư {onboarding.tutorName}
                  </span>
                  <h2 className="text-[20px] font-extrabold leading-snug tracking-tight">
                    {goalCompleted
                      ? `Tuyệt vời ${userName}! Đạt mục tiêu rồi 🎉`
                      : `Chào ${userName}, nói thêm ${remainingMinutes} phút nữa nhé!`}
                  </h2>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTutorSheet(true)}
              title="Đổi nhân vật gia sư AI"
              className="flex flex-col items-center gap-1 shrink-0 active:scale-95 transition"
            >
              <TutorAvatar3D name={onboarding.tutorName} size="lg" />
              <span className="text-[10px] font-bold text-blue-100 bg-black/15 px-2 py-0.5 rounded-full">
                {onboarding.tutorName} ▾
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!latestPlacement) {
                onStartPlacement();
              } else {
                onStartQuickCall('friendly_chat');
              }
            }}
            className="mt-4 w-full min-h-[52px] rounded-2xl bg-white hover:bg-blue-50 text-[#2563EB] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-[#2563EB]" />
            <span>{!latestPlacement ? 'Kiểm tra trình độ' : 'Bắt đầu gọi'}</span>
          </button>
        </div>

        {/* COMPACT API KEY BANNER (ONLY WHEN NO KEY) */}
        {!hasApiKey && (
          <button
            type="button"
            onClick={onOpenApiKeyWizard}
            className="w-full min-h-[50px] px-4 py-3 rounded-[20px] bg-sun-soft border border-sun/35 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 text-left transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sun/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <span className="text-xs font-extrabold leading-snug">
                Bước đầu tiên: Gắn khóa AI miễn phí (30 giây)
              </span>
            </div>
            <ChevronRight className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
          </button>
        )}
      </section>

      {/* BLOCK 3: TUTOR'S MODE */}
      <section className="space-y-3">
        <h3 className="text-sm font-extrabold text-ink px-0.5">Chế độ gia sư</h3>

        {/* Row 1: 2 visual square cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenVocabularyMode}
            className="fluently-card p-4 text-left flex flex-col justify-between min-h-[126px] hover:border-brand/40 transition active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-2xl bg-mint-soft text-mint flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-extrabold text-ink">Luyện Từ vựng</p>
              <p className="text-[11px] text-inkMuted mt-0.5">4 từ mục tiêu • Nói kích hoạt</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartQuickCall('friendly_chat')}
            className="fluently-card p-4 text-left flex flex-col justify-between min-h-[126px] hover:border-brand/40 transition active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-extrabold text-ink">Gia sư 1-1</p>
              <p className="text-[11px] text-inkMuted mt-0.5">Sửa lỗi & dẫn dắt</p>
            </div>
          </button>
        </div>

        {/* Row 2: 3 Skills + Gemini Pro Analyzer (ultra-compact 4-tile row) */}
        <div className="grid grid-cols-4 gap-2 pt-0.5">
          {(
            [
              { tab: 'listening' as const, emoji: '🎧', label: 'Nghe' },
              { tab: 'reading' as const, emoji: '📖', label: 'Đọc' },
              { tab: 'writing' as const, emoji: '✍️', label: 'Viết' },
              { tab: 'gemini_analyze' as const, emoji: '📊', label: 'Chấm Pro' },
            ]
          ).map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onOpenSkillStudio(item.tab)}
              className="fluently-card py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 hover:border-brand/40 transition active:scale-95"
            >
              <span className="text-base leading-none">{item.emoji}</span>
              <span className="text-[11px] font-extrabold text-ink whitespace-nowrap">
                {item.label}
              </span>
            </button>
          ))}
        </div>

        {/* Row 3: Compact pill chips */}
        <div className="flex flex-wrap gap-2 pt-1">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                if (chip.action === 'interview') {
                  setShowInterviewSheet(true);
                } else if (chip.action === 'custom') {
                  setShowCustomSheet(true);
                } else if (chip.role) {
                  onStartQuickCall(chip.role);
                }
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-full bg-card border border-line hover:border-brand/45 text-xs font-bold text-ink flex items-center gap-1.5 shadow-fluently transition active:scale-95"
            >
              <span>{chip.emoji}</span>
              <span>{chip.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* STREAK 7-DAY BOTTOM SHEET */}
      {showStreakSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-5 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-streak-soft text-streak flex items-center justify-center">
                  <Flame className="w-5 h-5 fill-streak" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-ink">Chuỗi {streakDays} ngày liên tiếp</h3>
                  <p className="text-xs text-inkMuted">Nói đủ {dailyGoalMinutes} phút/ngày để giữ lửa</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStreakSheet(false)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekStrip.map((day) => {
                const goalMet = day.status === 'completed';
                const isFrozen = day.status === 'frozen';
                return (
                  <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
                    <span className="text-[11px] font-bold text-inkMuted">{day.labelVi}</span>
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold border ${
                        goalMet
                          ? 'bg-streak text-white border-streak'
                          : isFrozen
                          ? 'bg-sky-500/15 text-sky-500 border-sky-400/40'
                          : day.isToday
                          ? 'bg-brand-soft text-brand border-brand'
                          : 'bg-cardMuted text-inkMuted border-line'
                      }`}
                    >
                      {goalMet ? <Check className="w-4 h-4" /> : isFrozen ? '❄️' : Math.round(day.minutes)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-cardMuted p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-sky-500 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-ink">Lá chắn đóng băng chuỗi</p>
                  <p className="text-[11px] text-inkMuted">Tự động bảo vệ chuỗi nếu bạn bận 1 ngày</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-card border border-line text-xs font-extrabold text-sky-600 dark:text-sky-400">
                {streakFreezes} / 2
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TUTOR AVATAR PICKER SHEET */}
      {showTutorSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Chọn Gia sư AI</h3>
              <button
                type="button"
                onClick={() => setShowTutorSheet(false)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {TUTOR_CHARACTERS.map((tutor) => {
                const selected = onboarding.tutorName === tutor.name;
                return (
                  <button
                    key={tutor.name}
                    type="button"
                    onClick={() => {
                      onSelectTutorAvatar(tutor.name, tutor.gender, tutor.voice);
                      setShowTutorSheet(false);
                    }}
                    className={`p-3.5 rounded-2xl border flex items-center gap-3 text-left transition ${
                      selected
                        ? 'bg-brand-soft border-brand'
                        : 'bg-cardMuted/60 border-line hover:border-brand/40'
                    }`}
                  >
                    <TutorAvatar3D name={tutor.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-ink">{tutor.name}</p>
                      <p className="text-[11px] text-inkMuted truncate">{tutor.accent}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* QUICK INTERVIEW SHEET */}
      {showInterviewSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-ink">Phỏng vấn xin việc</h3>
                <p className="text-xs text-inkMuted">Chọn nhanh vị trí hoặc dán mô tả ngắn (JD)</p>
              </div>
              <button
                type="button"
                onClick={() => setShowInterviewSheet(false)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {INTERVIEW_PRESETS.slice(0, 5).map((preset) => {
                const active = interviewConfig.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateInterviewConfig({
                        ...interviewConfig,
                        presetId: preset.id,
                        position: preset.config.position,
                        jobDescription: preset.config.jobDescription,
                      })
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      active
                        ? 'bg-brand text-white border-brand'
                        : 'bg-cardMuted text-inkBody border-line'
                    }`}
                  >
                    {preset.labelVi}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={interviewConfig.position}
                onChange={(e) =>
                  onUpdateInterviewConfig({ ...interviewConfig, position: e.target.value })
                }
                placeholder="Vị trí ứng tuyển (VD: Frontend Engineer, Marketing...)"
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-cardMuted border border-line text-sm text-ink outline-none focus:border-brand"
              />
              <textarea
                rows={2}
                value={interviewConfig.jobDescription}
                onChange={(e) =>
                  onUpdateInterviewConfig({ ...interviewConfig, jobDescription: e.target.value })
                }
                placeholder="Yêu cầu công việc / JD ngắn gọn (tùy chọn)..."
                className="w-full p-3.5 rounded-2xl bg-cardMuted border border-line text-xs text-ink outline-none focus:border-brand resize-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setShowInterviewSheet(false);
                onStartQuickCall('job_interview');
              }}
              className="w-full min-h-[50px] rounded-2xl bg-brand hover:bg-brand-hover text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Bắt đầu phỏng vấn ngay</span>
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM TOPIC SHEET */}
      {showCustomSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Tự tạo chủ đề nói</h3>
              <button
                type="button"
                onClick={() => setShowCustomSheet(false)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={customTopicInput}
              onChange={(e) => setCustomTopicInput(e.target.value)}
              placeholder="VD: Đặt phòng khách sạn, Thuyết trình dự án AI..."
              className="w-full min-h-[48px] px-4 rounded-2xl bg-cardMuted border border-line text-sm text-ink outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => {
                const topic = customTopicInput.trim();
                setShowCustomSheet(false);
                onStartQuickCall('friendly_chat', topic || undefined);
              }}
              className="w-full min-h-[50px] rounded-2xl bg-brand hover:bg-brand-hover text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Vào nói chủ đề này</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
