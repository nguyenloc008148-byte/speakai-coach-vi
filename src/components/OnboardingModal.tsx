import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DailyGoalMinutes,
  OnboardingProfile,
  RoadmapDurationMonths,
  SpeechSpeed,
} from '../types';
import { useLang } from '../i18n/store';
import {
  TUTOR_VOICE_PROFILES,
  TutorVoiceProfile,
  getTutorVoiceProfile,
  prefetchTutorVoice,
  previewTutorVoice,
  stopVoicePreview,
} from '../services/voice-preview';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
  Clock,
  CalendarDays,
  Volume2,
  Square,
  Loader2,
  Sliders,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  initialProfile: OnboardingProfile;
  voice?: string;
  geminiApiKey?: string | null;
  audioGain?: number;
  onSelectVoice?: (voice: string) => void;
  onClose: () => void;
  onComplete: (profile: OnboardingProfile, startPlacementNow: boolean) => void;
}

const GOAL_OPTIONS = [
  { id: 'job_interview', icon: '💼', vi: 'Phỏng vấn xin việc', en: 'Job Interviews' },
  { id: 'workplace', icon: '🏢', vi: 'Họp & Giao tiếp công sở', en: 'Meetings & Workplace' },
  { id: 'presentation', icon: '🎤', vi: 'Thuyết trình & Tranh biện', en: 'Presentations & Debate' },
  { id: 'daily_comm', icon: '✈️', vi: 'Giao tiếp đời sống & Du lịch', en: 'Daily Life & Travel' },
  { id: 'ielts', icon: '🎯', vi: 'IELTS Speaking', en: 'IELTS Speaking' },
  { id: 'pronunciation_fillers', icon: '🗣️', vi: 'Giảm ậm ờ & Sửa phát âm', en: 'Cut Fillers & Pronunciation' },
];

const INTEREST_OPTIONS = [
  { id: 'tech_ai', icon: '🤖', vi: 'Công nghệ / AI', en: 'Tech & AI' },
  { id: 'marketing_biz', icon: '📈', vi: 'Marketing & Kinh doanh', en: 'Marketing & Business' },
  { id: 'finance', icon: '💳', vi: 'Tài chính', en: 'Finance' },
  { id: 'games_movies', icon: '🎬', vi: 'Game / Phim ảnh', en: 'Games & Movies' },
  { id: 'travel', icon: '🌍', vi: 'Du lịch', en: 'Travel' },
  { id: 'sports', icon: '⚽', vi: 'Thể thao', en: 'Sports' },
  { id: 'daily_life', icon: '☕', vi: 'Đời sống & Cà phê', en: 'Daily Life' },
];

const BLOCKER_OPTIONS = [
  { id: 'translate_in_head', vi: 'Bí từ / hay phải dịch trong đầu', en: 'Running out of words / translating mentally' },
  { id: 'afraid_grammar', vi: 'Ngại sai ngữ pháp nên nói ngập ngừng', en: 'Afraid of grammar mistakes' },
  { id: 'pronunciation_shy', vi: 'Thiếu tự tin phát âm & âm đuôi', en: 'Low confidence in pronunciation' },
  { id: 'filler_words', vi: 'Hay dùng từ đệm (um, uh, like...)', en: 'Too many filler words (um, uh, like)' },
  { id: 'fast_natives', vi: 'Nghe người bản xứ nói nhanh không kịp', en: 'Struggling with fast native speech' },
];

export const OnboardingModal: React.FC<Props> = ({
  isOpen,
  initialProfile,
  voice = 'Aoede',
  geminiApiKey = null,
  audioGain,
  onSelectVoice,
  onClose,
  onComplete,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<OnboardingProfile>(initialProfile);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(
    () => getTutorVoiceProfile(voice || initialProfile.tutorName).id,
  );
  const [previewVoiceId, setPreviewVoiceId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || step !== 5) {
      stopVoicePreview();
      setPreviewVoiceId(null);
      setPreviewState('idle');
      setPreviewNotice(null);
    } else if (geminiApiKey) {
      void prefetchTutorVoice(selectedVoiceId || TUTOR_VOICE_PROFILES[0].id, geminiApiKey, draft.speechSpeed);
    }
  }, [isOpen, step, geminiApiKey, selectedVoiceId, draft.speechSpeed]);

  useEffect(() => {
    return () => {
      stopVoicePreview();
    };
  }, []);

  if (!isOpen) return null;

  const handleSelectTutorVoice = (profile: TutorVoiceProfile) => {
    setSelectedVoiceId(profile.id);
    setDraft((d) => ({ ...d, tutorName: profile.displayName, tutorGender: profile.gender }));
    onSelectVoice?.(profile.id);
  };

  const handleTogglePreview = (profile: TutorVoiceProfile) => {
    if (previewVoiceId === profile.id && previewState !== 'idle') {
      stopVoicePreview();
      setPreviewVoiceId(null);
      setPreviewState('idle');
      return;
    }

    setPreviewVoiceId(profile.id);
    setPreviewNotice(null);
    void previewTutorVoice({
      voiceId: profile.id,
      speechSpeed: draft.speechSpeed,
      gain: audioGain,
      geminiApiKey,
      onStateChange: (st) => {
        setPreviewState(st);
        if (st === 'idle') {
          setPreviewVoiceId((curr) => (curr === profile.id ? null : curr));
        }
      },
      onNotice: (note) => setPreviewNotice(note),
    });
  };

  const toggleGoal = (id: string) => {
    setDraft((prev) => {
      const exists = prev.goals.includes(id);
      const next = exists ? prev.goals.filter((g) => g !== id) : [...prev.goals, id];
      return { ...prev, goals: next.length > 0 ? next : [id] };
    });
  };

  const toggleInterest = (id: string) => {
    setDraft((prev) => {
      const exists = prev.interests.includes(id);
      const next = exists ? prev.interests.filter((i) => i !== id) : [...prev.interests, id];
      return { ...prev, interests: next };
    });
  };

  const finish = (startPlacementNow: boolean) => {
    stopVoicePreview();
    onSelectVoice?.(selectedVoiceId);
    onComplete({ ...draft, completed: true, updatedAtIso: new Date().toISOString() }, startPlacementNow);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-xl bg-card border border-line rounded-3xl shadow-fluently-lg overflow-hidden my-auto"
      >
        {/* Top Progress Header */}
        <div className="px-5 pt-5 pb-3 border-b border-line flex items-center justify-between gap-3">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-brand flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {isVi ? `Cá nhân hóa lộ trình • Bước ${step}/5` : `Personalize Plan • Step ${step}/5`}
              </span>
              <span className="text-inkMuted tabular-nums">{step * 20}%</span>
            </div>
            <div className="h-2 w-full bg-cardMuted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-brand rounded-full"
                initial={false}
                animate={{ width: `${step * 20}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close onboarding"
            className="w-9 h-9 rounded-full bg-cardMuted hover:bg-line/70 flex items-center justify-center text-inkMuted hover:text-ink transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sliding Step Content */}
        <div className="p-5 sm:p-6 min-h-[360px] max-h-[68vh] overflow-y-auto">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    {isVi ? 'Mục tiêu nói tiếng Anh của bạn là gì?' : 'What are your main speaking goals?'}
                  </h2>
                  <p className="text-xs text-inkMuted mt-1">
                    {isVi ? 'Chọn một hoặc nhiều mục tiêu để AI thiết kế lộ trình sát nhất.' : 'Pick one or more goals so AI tailors your sessions.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {GOAL_OPTIONS.map((g) => {
                    const active = draft.goals.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGoal(g.id)}
                        className={`min-h-[54px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-brand-soft border-brand text-brand shadow-sm'
                            : 'bg-card hover:bg-cardMuted border-line text-inkBody'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 text-sm font-bold">
                          <span className="text-lg">{g.icon}</span>
                          <span>{isVi ? g.vi : g.en}</span>
                        </span>
                        {active && (
                          <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    {isVi ? 'Ngành nghề & Sở thích của bạn' : 'Your Role & Personal Interests'}
                  </h2>
                  <p className="text-xs text-inkMuted mt-1">
                    {isVi
                      ? 'Gia sư sẽ luôn lồng ghép chủ đề bạn yêu thích để buổi nói không bao giờ nhàm chán.'
                      : 'Your tutor weaves your favorite topics into daily conversations.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-inkBody mb-1.5">
                    {isVi ? 'Ngành nghề / Vai trò hiện tại (tùy chọn)' : 'Current Role / Industry (optional)'}
                  </label>
                  <input
                    type="text"
                    value={draft.roleOrIndustry}
                    onChange={(e) => setDraft((d) => ({ ...d, roleOrIndustry: e.target.value }))}
                    placeholder={isVi ? 'VD: Software Engineer, Marketing, Sinh viên năm cuối...' : 'e.g. Software Engineer, Product Manager...'}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-cardMuted border border-line text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-inkBody mb-2">
                    {isVi ? 'Sở thích cá nhân' : 'Personal Interests'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {INTEREST_OPTIONS.map((item) => {
                      const active = draft.interests.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleInterest(item.id)}
                          className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-brand text-white border-brand shadow-sm'
                              : 'bg-cardMuted text-inkBody border-line hover:border-brand/40'
                          }`}
                        >
                          {item.icon} {isVi ? item.vi : item.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-inkBody mb-1.5">
                    {isVi ? 'Hoặc tự nhập sở thích riêng' : 'Or add a custom interest'}
                  </label>
                  <input
                    type="text"
                    value={draft.customInterest}
                    onChange={(e) => setDraft((d) => ({ ...d, customInterest: e.target.value }))}
                    placeholder={isVi ? 'VD: Nhiếp ảnh, Khởi nghiệp, Podcast, Nấu ăn...' : 'e.g. Photography, Startups, Cooking...'}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-cardMuted border border-line text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card transition"
                  />
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    {isVi ? 'Mức độ tự tin & Trở ngại lớn nhất' : 'Confidence & Biggest Blocker'}
                  </h2>
                  <p className="text-xs text-inkMuted mt-1">
                    {isVi ? 'Giúp AI chọn đúng mức dịch tiếng Việt và gợi ý phù hợp.' : 'Helps AI tune Vietnamese hints and speaking speed.'}
                  </p>
                </div>

                <div className="bg-cardMuted rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-inkBody">{isVi ? 'Độ tự tin khi nói tiếng Anh' : 'Current speaking confidence'}</span>
                    <span className="text-brand tabular-nums">{draft.confidenceLevel} / 5</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {([1, 2, 3, 4, 5] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, confidenceLevel: lvl }))}
                        className={`min-h-[42px] rounded-xl text-sm font-extrabold border transition ${
                          draft.confidenceLevel === lvl
                            ? 'bg-brand text-white border-brand shadow-sm'
                            : 'bg-card text-inkBody border-line hover:border-brand/40'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between text-[11px] text-inkMuted">
                    <span>{isVi ? 'Rất ngại nói' : 'Shy'}</span>
                    <span>{isVi ? 'Khá tự tin' : 'Confident'}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-inkBody">
                    {isVi ? 'Trở ngại lớn nhất của bạn hiện tại:' : 'Your biggest speaking blocker:'}
                  </label>
                  {BLOCKER_OPTIONS.map((b) => {
                    const active = draft.biggestBlocker === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, biggestBlocker: b.id }))}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between transition ${
                          active
                            ? 'bg-brand-soft border-brand text-brand'
                            : 'bg-card hover:bg-cardMuted border-line text-inkBody'
                        }`}
                      >
                        <span>{isVi ? b.vi : b.en}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    {isVi ? 'Cam kết thời gian nói thật mỗi ngày' : 'Daily Active Speaking Commitment'}
                  </h2>
                  <p className="text-xs text-inkMuted mt-1">
                    {isVi
                      ? 'Chỉ tính thời gian bạn thực sự cất tiếng nói — đều đặn mỗi ngày hiệu quả gấp 3 lần học dồn.'
                      : 'Only counts time you actively speak — daily consistency beats cramming.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-inkBody flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-brand" />
                    {isVi ? 'Mục tiêu mỗi ngày' : 'Daily Goal'}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {([5, 10, 15, 20] as DailyGoalMinutes[]).map((m) => {
                      const active = draft.dailyGoalMinutes === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, dailyGoalMinutes: m }))}
                          className={`py-3 rounded-2xl border text-center transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-brand text-white border-brand shadow-brand-soft'
                              : 'bg-cardMuted text-ink border-line hover:border-brand/40'
                          }`}
                        >
                          <div className="text-lg font-extrabold tabular-nums">{m}</div>
                          <div className={`text-[11px] font-semibold ${active ? 'text-white/90' : 'text-inkMuted'}`}>
                            {isVi ? 'phút/ngày' : 'min/day'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-inkBody flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-streak" />
                    {isVi ? 'Thời lượng lộ trình' : 'Roadmap Duration'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { m: 1 as RoadmapDurationMonths, vi: '1 tháng', subVi: 'Tăng tốc (4 tuần)', en: '1 Month', subEn: 'Sprint (4 wks)' },
                      { m: 2 as RoadmapDurationMonths, vi: '2 tháng', subVi: 'Cân bằng (8 tuần)', en: '2 Months', subEn: 'Balanced (8 wks)' },
                      { m: 3 as RoadmapDurationMonths, vi: '3 tháng', subVi: 'Toàn diện (12 tuần)', en: '3 Months', subEn: 'Complete (12 wks)' },
                    ].map((opt) => {
                      const active = draft.roadmapMonths === opt.m;
                      return (
                        <button
                          key={opt.m}
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, roadmapMonths: opt.m }))}
                          className={`p-3.5 rounded-2xl border text-left transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-brand-soft border-brand text-brand'
                              : 'bg-card hover:bg-cardMuted border-line text-ink'
                          }`}
                        >
                          <div className="text-sm font-extrabold">{isVi ? opt.vi : opt.en}</div>
                          <div className="text-[11px] text-inkMuted mt-0.5">{isVi ? opt.subVi : opt.subEn}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    {isVi ? 'Tùy biến Gia sư AI của riêng bạn' : 'Customize Your AI Tutor'}
                  </h2>
                  <p className="text-xs text-inkMuted mt-1">
                    {isVi ? 'Bạn luôn có thể thay đổi lại bất cứ lúc nào trong Cài đặt.' : 'You can change these anytime in Settings.'}
                  </p>
                </div>

                <div className="space-y-2">
                  {TUTOR_VOICE_PROFILES.map((profile) => {
                    const active = selectedVoiceId === profile.id;
                    const isThisLoading = previewVoiceId === profile.id && previewState === 'loading';
                    const isThisPlaying = previewVoiceId === profile.id && previewState === 'playing';
                    return (
                      <div
                        key={profile.id}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition ${
                          active
                            ? 'bg-brand-soft border-brand text-brand shadow-sm'
                            : 'bg-card hover:bg-cardMuted border-line text-ink'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectTutorVoice(profile)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                        >
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                              active
                                ? 'bg-brand border-brand text-white'
                                : 'bg-cardMuted border-line text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-sm text-ink truncate">
                                {profile.displayName}
                              </span>
                              {profile.recommended && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-brand text-white shrink-0">
                                  {isVi ? 'Khuyên dùng' : 'Top pick'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-inkMuted truncate mt-0.5">
                              {isVi ? profile.traitsVi : profile.traitsEn}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTogglePreview(profile)}
                          aria-label={
                            isThisPlaying
                              ? `Dừng nghe thử ${profile.displayName}`
                              : `Nghe thử giọng ${profile.displayName}`
                          }
                          className={`min-h-[34px] px-2.5 rounded-full border text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
                            isThisPlaying || isThisLoading
                              ? 'bg-brand text-white border-brand'
                              : 'bg-cardMuted text-brand border-line hover:border-brand/50'
                          }`}
                        >
                          {isThisLoading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{isVi ? 'Đang tải' : 'Loading'}</span>
                            </>
                          ) : isThisPlaying ? (
                            <>
                              <Square className="w-2.5 h-2.5 fill-current" />
                              <span>{isVi ? 'Dừng' : 'Stop'}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{isVi ? 'Nghe thử' : 'Preview'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {previewNotice && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-xl px-3 py-2 leading-snug">
                    {previewNotice}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-inkBody flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-brand" />
                    {isVi ? 'Tốc độ nói của gia sư' : 'Tutor speaking speed'}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {([0.8, 0.9, 1.0, 1.15] as SpeechSpeed[]).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, speechSpeed: spd }))}
                        className={`py-2.5 rounded-xl border text-xs font-bold tabular-nums transition ${
                          draft.speechSpeed === spd
                            ? 'bg-brand text-white border-brand'
                            : 'bg-cardMuted text-inkBody border-line'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-inkBody flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-mint" />
                    {isVi ? 'Phong cách sửa lỗi' : 'Correction style'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, correctionStyle: 'gentle_end_of_turn' }))}
                      className={`p-3 rounded-2xl border text-left text-xs transition ${
                        draft.correctionStyle === 'gentle_end_of_turn'
                          ? 'bg-mint-soft border-mint text-emerald-800 dark:text-emerald-200 font-bold'
                          : 'bg-cardMuted border-line text-inkBody'
                      }`}
                    >
                      ✨ {isVi ? 'Nhẹ nhàng cuối lượt nói' : 'Gentle end-of-turn tips'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, correctionStyle: 'end_of_session_summary' }))}
                      className={`p-3 rounded-2xl border text-left text-xs transition ${
                        draft.correctionStyle === 'end_of_session_summary'
                          ? 'bg-mint-soft border-mint text-emerald-800 dark:text-emerald-200 font-bold'
                          : 'bg-cardMuted border-line text-inkBody'
                      }`}
                    >
                      📋 {isVi ? 'Gom báo cáo cuối buổi (giữ mạch nói)' : 'End-of-session summary only'}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Controls */}
        <div className="px-4 sm:px-5 py-4 border-t border-line bg-cardMuted/50 flex items-center justify-between gap-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="fluently-btn-secondary px-3.5 py-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              {isVi ? 'Quay lại' : 'Back'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-inkMuted hover:text-ink px-2 py-2 whitespace-nowrap shrink-0"
            >
              {isVi ? 'Để sau' : 'Skip'}
            </button>
          )}

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="fluently-btn-primary px-6 py-2.5 text-sm whitespace-nowrap shrink-0"
            >
              {isVi ? 'Tiếp tục' : 'Continue'}
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => finish(false)}
                className="fluently-btn-secondary px-3 py-2.5 text-xs whitespace-nowrap shrink-0"
              >
                {isVi ? 'Vào học' : 'Home'}
              </button>
              <button
                type="button"
                onClick={() => finish(true)}
                className="fluently-btn-primary px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0"
              >
                {isVi ? 'Kiểm tra (~3 phút)' : '3-min Check'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
