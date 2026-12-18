import React, { useEffect, useMemo, useState } from 'react';
import {
  CoachRole,
  ConnectionPhase,
  DailyGoalMinutes,
  FeedbackLog,
  Provider,
  SupportLevel,
  TranscriptEntry,
} from '../types';
import {
  SUPPORT_LEVEL_CONFIGS,
  buildContextualSuggestions,
  translateToVietnameseContextual,
} from '../services/level-support';
import { TutorAvatar3D } from './PracticeHomeTab';
import {
  Mic,
  MicOff,
  PhoneOff,
  Languages,
  Lightbulb,
  X,
  Flame,
  Loader2,
  AlertCircle,
  Volume2,
} from 'lucide-react';
import { speakText } from '../utils/exporters';

interface Props {
  isOpen: boolean;
  phase: ConnectionPhase;
  role: CoachRole;
  modeLabel: string;
  tutorName: string;
  sessionSeconds: number;
  todayActiveMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  isTalking: boolean;
  isProcessing: boolean;
  isMuted: boolean;
  micVolume: number;
  aiVolume: number;
  transcript: TranscriptEntry[];
  feedbackLogs: FeedbackLog[];
  supportLevel: SupportLevel;
  onChangeSupportLevel: (level: SupportLevel) => void;
  interests: string[];
  translationProvider: Provider | null;
  error: string | null;
  notice: string | null;
  onToggleMute: () => void;
  onEndCall: () => void;
  onOpenApiKeyWizard: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveCallScreen: React.FC<Props> = ({
  isOpen,
  phase,
  role,
  modeLabel,
  tutorName,
  sessionSeconds,
  todayActiveMinutes,
  dailyGoalMinutes,
  isTalking,
  isProcessing,
  isMuted,
  micVolume,
  aiVolume,
  transcript,
  feedbackLogs,
  supportLevel,
  onChangeSupportLevel,
  interests,
  translationProvider,
  error,
  notice,
  onToggleMute,
  onEndCall,
  onOpenApiKeyWizard,
}) => {
  const levelConfig = SUPPORT_LEVEL_CONFIGS[supportLevel];
  const [showTranslation, setShowTranslation] = useState<boolean>(levelConfig.autoShowViTranslation);
  const [showHints, setShowHints] = useState<boolean>(levelConfig.autoShowBilingualReplies);
  const [viTranslation, setViTranslation] = useState<string>('');
  const [translating, setTranslating] = useState<boolean>(false);
  const [dismissedCorrectionId, setDismissedCorrectionId] = useState<string | null>(null);

  useEffect(() => {
    setShowTranslation(levelConfig.autoShowViTranslation);
    setShowHints(levelConfig.autoShowBilingualReplies);
  }, [supportLevel, levelConfig.autoShowViTranslation, levelConfig.autoShowBilingualReplies]);

  // Extract latest AI caption and previous caption for karaoke layout
  const aiEntries = useMemo(
    () => transcript.filter((e) => e.role === 'model' && e.text.trim().length > 0),
    [transcript],
  );
  const latestAi = aiEntries[aiEntries.length - 1] || null;
  const previousAi = aiEntries.length >= 2 ? aiEntries[aiEntries.length - 2] : null;
  const latestUser = useMemo(() => {
    const users = transcript.filter((e) => e.role === 'user' && e.text.trim().length > 0);
    return users[users.length - 1] || null;
  }, [transcript]);

  // Translate latest AI caption when needed
  useEffect(() => {
    if (!isOpen || !showTranslation || !latestAi?.text) {
      return;
    }
    let cancelled = false;
    setTranslating(true);
    translateToVietnameseContextual(latestAi.text, translationProvider)
      .then((vi) => {
        if (!cancelled) setViTranslation(vi);
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showTranslation, latestAi?.id, latestAi?.text, translationProvider]);

  const suggestions = useMemo(
    () => buildContextualSuggestions(latestAi?.text || '', role, supportLevel, interests),
    [latestAi?.text, role, supportLevel, interests],
  );

  // Latest inline correction overlay
  const latestCorrection = feedbackLogs.length > 0 ? feedbackLogs[0] : null;
  const activeCorrection =
    latestCorrection && latestCorrection.id !== dismissedCorrectionId ? latestCorrection : null;

  if (!isOpen) return null;

  const userSpeaking = !isMuted && !isTalking && micVolume > 0.04;
  const aiGlowOpacity = isTalking ? Math.min(0.85, 0.35 + aiVolume * 1.4) : 0.14;
  const userGlowOpacity = userSpeaking ? Math.min(0.85, 0.35 + micVolume * 1.8) : 0.12;
  const goalReached = todayActiveMinutes >= dailyGoalMinutes;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D14] text-white flex justify-center overflow-hidden">
      <div className="relative w-full max-w-md h-[100dvh] flex flex-col justify-between overflow-hidden">
        {/* DYNAMIC AMBIENT GLOW — TOP (AI SPEAKING) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 inset-x-0 h-80 rounded-full blur-3xl transition-opacity duration-300"
          style={{
            background: 'radial-gradient(circle at 50% 25%, rgba(99, 102, 241, 0.72), rgba(37, 99, 235, 0.35) 55%, transparent 80%)',
            opacity: aiGlowOpacity,
            transform: isTalking ? `scale(${1 + Math.min(0.14, aiVolume * 0.4)})` : 'scale(1)',
          }}
        />

        {/* DYNAMIC AMBIENT GLOW — BOTTOM (USER SPEAKING) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 inset-x-0 h-80 rounded-full blur-3xl transition-opacity duration-200"
          style={{
            background: 'radial-gradient(circle at 50% 80%, rgba(37, 99, 235, 0.75), rgba(56, 189, 248, 0.32) 55%, transparent 80%)',
            opacity: userGlowOpacity,
            transform: userSpeaking ? `scale(${1 + Math.min(0.18, micVolume * 0.6)})` : 'scale(1)',
          }}
        />

        {/* 1. ULTRA-MINIMAL TOP BAR */}
        <header
          className="relative z-10 flex items-center justify-between px-4 pb-3"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <TutorAvatar3D name={tutorName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white truncate leading-tight">
                {tutorName} • {modeLabel}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-slate-300 tabular-nums mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    phase === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span>{formatTimer(sessionSeconds)}</span>
                {isTalking && <span className="text-indigo-300 font-semibold">• Đang nói</span>}
                {!isTalking && userSpeaking && <span className="text-sky-300 font-semibold">• Đang nghe bạn</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Bật micro' : 'Tắt micro'}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition active:scale-95 ${
                isMuted
                  ? 'bg-white text-slate-900'
                  : 'bg-white/12 hover:bg-white/20 text-white border border-white/15'
              }`}
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={onEndCall}
              aria-label="Kết thúc cuộc gọi"
              className="w-11 h-11 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/30 transition active:scale-95"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* NOTICE / ERROR BANNER IF ANY */}
        {(error || notice) && (
          <div className="relative z-20 px-4">
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                error
                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                  : 'bg-blue-500/15 border-blue-400/30 text-blue-100'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="leading-relaxed">{error || notice}</p>
                {error && /key|401|403|provider|quota/i.test(error) && (
                  <button
                    type="button"
                    onClick={onOpenApiKeyWizard}
                    className="mt-1.5 underline font-extrabold text-white"
                  >
                    Mở cài đặt API Key →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. KARAOKE CENTER CAPTIONS + INLINE CORRECTION */}
        <main className="relative z-10 flex-1 flex flex-col justify-center px-6 py-4 overflow-y-auto space-y-5">
          {phase === 'connecting' ? (
            <div className="flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
              <p className="text-lg font-extrabold text-white">Đang kết nối với {tutorName}...</p>
              <p className="text-xs text-slate-400">Hãy đảm bảo bạn đã cho phép quyền Micro</p>
            </div>
          ) : (
            <>
              {/* Previous AI line (faded) */}
              {previousAi && (
                <p className="text-sm font-medium text-slate-400/65 leading-relaxed line-clamp-2">
                  {previousAi.text}
                </p>
              )}

              {/* Current AI Karaoke Caption */}
              <div
                onClick={() => setShowTranslation((v) => !v)}
                className="cursor-pointer space-y-3"
                title="Chạm để bật/tắt dịch tiếng Việt"
              >
                <p className="text-[22px] sm:text-2xl font-extrabold text-white leading-snug tracking-tight">
                  {latestAi?.text ||
                    (isProcessing
                      ? `${tutorName} đang suy nghĩ...`
                      : `Chào bạn! Cứ nói tự nhiên nhé, ${tutorName} đang lắng nghe.`)}
                </p>

                {/* Adaptive Vietnamese translation underneath */}
                {showTranslation && latestAi?.text && (
                  <p className="text-sm font-medium text-blue-200/85 leading-relaxed">
                    {translating ? 'Đang dịch sang tiếng Việt...' : viTranslation}
                  </p>
                )}
              </div>

              {/* Latest user speech echo (subtle) */}
              {latestUser && (
                <p className="text-xs font-medium text-sky-300/80 italic">
                  Bạn: "{latestUser.text}"
                </p>
              )}

              {/* 3. INLINE GRAMMAR / VOCAB CORRECTION OVERLAY */}
              {activeCorrection && (
                <div className="rounded-3xl bg-white/10 backdrop-blur-xl border border-white/15 p-4 space-y-2 shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-300 text-[10px] font-extrabold uppercase tracking-wider">
                      {activeCorrection.type === 'grammar'
                        ? 'LỖI NGỮ PHÁP'
                        : activeCorrection.type === 'pronunciation'
                        ? 'PHÁT ÂM'
                        : 'TỪ VỰNG'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDismissedCorrectionId(activeCorrection.id)}
                      aria-label="Đóng thẻ sửa lỗi"
                      className="w-6 h-6 rounded-full bg-white/10 text-slate-300 flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-xs line-through text-rose-300 font-medium">
                    {activeCorrection.userSpoke}
                  </p>
                  <p className="text-sm font-extrabold text-emerald-400">
                    {activeCorrection.betterAlternative}
                  </p>
                  <p className="text-[11px] text-slate-200 leading-relaxed">
                    {activeCorrection.explanation}
                  </p>
                </div>
              )}
            </>
          )}
        </main>

        {/* ADAPTIVE BILINGUAL REPLY HINTS STRIP (A1-A2 auto, B1/B2-C1 on tap) */}
        {showHints && phase === 'connected' && (
          <div className="relative z-10 px-4 pb-2 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-slate-300">Gợi ý trả lời nhanh</span>
              <div className="flex items-center gap-1 bg-white/10 rounded-full p-0.5">
                {(
                  [
                    { id: 'basic', label: 'A1–A2' },
                    { id: 'intermediate', label: 'B1' },
                    { id: 'advanced', label: 'B2–C1' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onChangeSupportLevel(lvl.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold transition ${
                      supportLevel === lvl.id ? 'bg-brand text-white' : 'text-slate-300'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {suggestions.map((card) => (
                <div
                  key={card.id}
                  className="min-w-[235px] max-w-[260px] shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-white leading-snug">{card.en}</p>
                    <button
                      type="button"
                      onClick={() => speakText(card.en, 0.9)}
                      aria-label="Nghe câu gợi ý"
                      className="w-6 h-6 rounded-full bg-white/15 text-blue-200 flex items-center justify-center shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-blue-200/80 leading-snug">{card.vi}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. MINIMAL BOTTOM BAR */}
        <footer
          className="relative z-10 px-4 pt-2 flex items-center justify-between gap-2"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {/* Daily Goal Pill */}
          <div
            className={`min-h-[44px] px-4 rounded-full border flex items-center gap-2 text-xs font-extrabold tabular-nums transition ${
              goalReached
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-white/10 border-white/15 text-white'
            }`}
          >
            <Flame
              className={`w-4 h-4 ${
                goalReached ? 'text-orange-400 fill-orange-400 animate-bounce' : 'text-orange-400'
              }`}
            />
            <span>
              MỤC TIÊU NGÀY: {Math.round(todayActiveMinutes)} / {dailyGoalMinutes} phút
            </span>
          </div>

          {/* 2 Compact Round Buttons: Dịch VI & Gợi ý */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              aria-label="Dịch tiếng Việt"
              className={`min-h-[44px] px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 transition active:scale-95 ${
                showTranslation
                  ? 'bg-brand text-white border-brand'
                  : 'bg-white/10 text-slate-200 border-white/15'
              }`}
            >
              <Languages className="w-4 h-4" />
              <span>Dịch VI</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHints((v) => !v)}
              aria-label="Gợi ý trả lời"
              className={`w-11 h-11 rounded-full border flex items-center justify-center transition active:scale-95 ${
                showHints
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/10 text-amber-300 border-white/15'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
