import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CoachRole,
  ConnectionPhase,
  DailyGoalMinutes,
  FeedbackLog,
  Provider,
  SupportLevel,
  TranscriptEntry,
} from '../types';
import { CallMode } from '../hooks/useGeminiLive';
import {
  SUPPORT_LEVEL_CONFIGS,
  buildContextualSuggestions,
  translateToVietnameseContextual,
} from '../services/level-support';
import { TutorAvatar3D } from './PracticeHomeTab';
import { speakEnglishTTS, unlockAudioSync } from '../utils/audio-unlock';
import { AudioBoostSettings } from '../utils/audio-boost';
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
  Send,
  CheckCircle2,
  Hand,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  mode?: CallMode;
  phase: ConnectionPhase;
  role: CoachRole;
  tutorName: string;
  sessionSeconds: number;
  sessionSpokenSeconds?: number;
  todayActiveMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  isTalking: boolean;
  isListening?: boolean;
  isHandsFreeMode?: boolean;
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
  audioBoost: AudioBoostSettings;
  onUpdateAudioBoost: (next: AudioBoostSettings) => void;
  onToggleMute: () => void;
  onCommitSpeech?: () => void;
  onInterruptAi?: () => void;
  onEndCall: () => void;
  onOpenApiKeyWizard: () => void;
}

const ASSESSMENT_MIN_SECONDS = 30;

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveCallScreen: React.FC<Props> = ({
  isOpen,
  mode = 'practice',
  phase,
  role,
  tutorName,
  sessionSeconds,
  sessionSpokenSeconds = 0,
  todayActiveMinutes,
  dailyGoalMinutes,
  isTalking,
  isListening = false,
  isHandsFreeMode = false,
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
  audioBoost,
  onUpdateAudioBoost,
  onToggleMute,
  onCommitSpeech,
  onInterruptAi,
  onEndCall,
  onOpenApiKeyWizard,
}) => {
  const levelConfig = SUPPORT_LEVEL_CONFIGS[supportLevel];
  const [showTranslation, setShowTranslation] = useState<boolean>(levelConfig.autoShowViTranslation);
  const [showHintsSheet, setShowHintsSheet] = useState<boolean>(false);
  const [showAudioPopup, setShowAudioPopup] = useState<boolean>(false);
  const [viTranslation, setViTranslation] = useState<string>('');
  const [translating, setTranslating] = useState<boolean>(false);
  const [dismissedCorrectionId, setDismissedCorrectionId] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);

  useEffect(() => {
    setShowTranslation(levelConfig.autoShowViTranslation);
  }, [supportLevel, levelConfig.autoShowViTranslation]);

  useEffect(() => {
    if (!isOpen) {
      setShowHintsSheet(false);
      setShowAudioPopup(false);
      setAudioWarning(null);
      setDismissedCorrectionId(null);
    }
  }, [isOpen]);

  // Extract latest AI caption and previous caption for clean karaoke layout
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

  // Auto-hide quick correction card after 8 seconds so screen stays spotless
  const latestCorrection = feedbackLogs.length > 0 ? feedbackLogs[0] : null;
  useEffect(() => {
    if (!latestCorrection || latestCorrection.id === dismissedCorrectionId) return;
    const timer = window.setTimeout(() => {
      setDismissedCorrectionId(latestCorrection.id);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [latestCorrection, dismissedCorrectionId]);

  const activeCorrection =
    latestCorrection && latestCorrection.id !== dismissedCorrectionId ? latestCorrection : null;

  const suggestions = useMemo(
    () => buildContextualSuggestions(latestAi?.text || '', role, supportLevel, interests).slice(0, 2),
    [latestAi?.text, role, supportLevel, interests],
  );

  if (!isOpen) return null;

  const userSpeaking = !isMuted && !isTalking && (micVolume > 0.04 || isListening);
  const aiGlowOpacity = isTalking ? Math.min(0.82, 0.35 + aiVolume * 1.1) : 0.14;
  const userGlowOpacity = userSpeaking ? Math.min(0.82, 0.32 + Math.max(0.18, micVolume) * 1.4) : 0.1;

  const isAssessment = mode === 'assessment';
  const assessmentReady = sessionSpokenSeconds >= ASSESSMENT_MIN_SECONDS;
  const goalReached = todayActiveMinutes >= dailyGoalMinutes;

  const statusText =
    phase === 'connecting'
      ? `Đang kết nối ${tutorName}...`
      : isTalking
      ? `${tutorName} đang nói...`
      : isProcessing
      ? `${tutorName} đang suy nghĩ...`
      : isMuted
      ? 'Micro đang tắt'
      : 'Đến lượt bạn nói...';

  const hasLiveUserDraft = Boolean(
    isHandsFreeMode && !isTalking && !isProcessing && latestUser && !latestUser.done && latestUser.text.trim().length > 0,
  );

  const handleReplayAi = () => {
    if (!latestAi?.text) return;
    unlockAudioSync();
    setAudioWarning(null);
    speakEnglishTTS(latestAi.text, {
      rate: 0.95,
      onError: (msg) => setAudioWarning(msg),
    });
  };

  const visibleWarning = error || audioWarning || notice;

  return (
    <div
      onPointerDown={() => unlockAudioSync()}
      className="fixed inset-0 z-50 bg-[#F8FAFF] dark:bg-[#0B0D14] text-slate-900 dark:text-white flex justify-center overflow-hidden transition-colors duration-200"
    >
      <div className="relative w-full max-w-md h-[100dvh] flex flex-col justify-between overflow-hidden">
        {/* BREATHING AMBIENT GLOW — TOP (AI SPEAKING: SOFT BLUE / VIOLET) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 inset-x-0 h-80 rounded-full blur-3xl transition-all duration-300"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(99, 102, 241, 0.48), rgba(59, 130, 246, 0.28) 55%, transparent 80%)',
            opacity: aiGlowOpacity,
            transform: isTalking ? `scale(${1 + Math.min(0.14, aiVolume * 0.35)})` : 'scale(1)',
          }}
        />

        {/* BREATHING AMBIENT GLOW — BOTTOM (USER SPEAKING: SOFT EMERALD / TEAL) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 inset-x-0 h-80 rounded-full blur-3xl transition-all duration-200"
          style={{
            background:
              'radial-gradient(circle at 50% 80%, rgba(16, 185, 129, 0.45), rgba(20, 184, 166, 0.25) 55%, transparent 80%)',
            opacity: userGlowOpacity,
            transform: userSpeaking ? `scale(${1 + Math.min(0.18, Math.max(0.08, micVolume) * 0.55)})` : 'scale(1)',
          }}
        />

        {/* ZONE 1: ULTRA-THIN TOP BAR */}
        <header
          className="relative z-10 flex items-center justify-between px-4 pb-2 shrink-0"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <TutorAvatar3D name={tutorName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                {tutorName}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    phase === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span>{formatTimer(sessionSeconds)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAudioPopup((v) => !v)}
              aria-label="Chỉnh âm lượng AI và loa ngoài"
              title="Âm lượng AI & Loa ngoài"
              className={`w-10 h-10 rounded-full flex items-center justify-center border transition active:scale-95 relative ${
                showAudioPopup
                  ? 'bg-brand text-white border-brand shadow-sm'
                  : audioBoost.speakerphonePriority
                  ? 'bg-brand-soft text-brand border-brand/30 shadow-sm'
                  : 'bg-white/85 dark:bg-white/10 text-slate-700 dark:text-white border-slate-200 dark:border-white/15 shadow-sm'
              }`}
            >
              <Volume2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Bật micro' : 'Tắt micro'}
              className={`w-10 h-10 rounded-full flex items-center justify-center border transition active:scale-95 ${
                isMuted
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                  : 'bg-white/85 dark:bg-white/10 text-slate-700 dark:text-white border-slate-200 dark:border-white/15 shadow-sm'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onEndCall}
              aria-label="Kết thúc cuộc gọi"
              className="w-10 h-10 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-500/25 transition active:scale-95"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* QUICK AUDIO BOOST & SPEAKERPHONE POPUP */}
        <AnimatePresence>
          {showAudioPopup && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="relative z-30 px-4 pt-1"
            >
              <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-white/15 p-3.5 shadow-fluently-lg space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-brand" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Âm lượng AI
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-brand tabular-nums">
                      {Math.round(audioBoost.aiVolumeGain * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAudioPopup(false)}
                      aria-label="Đóng bảng âm lượng"
                      className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <input
                    type="range"
                    min={100}
                    max={300}
                    step={10}
                    value={Math.round(audioBoost.aiVolumeGain * 100)}
                    onChange={(e) =>
                      onUpdateAudioBoost({
                        ...audioBoost,
                        aiVolumeGain: Number(e.target.value) / 100,
                      })
                    }
                    aria-label="Âm lượng AI (100% – 300%)"
                    className="w-full accent-brand cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-semibold text-slate-400 tabular-nums">
                    <span>100%</span>
                    <span>180% (Khuyên dùng)</span>
                    <span>300%</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                      Loa ngoài to rõ
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Khuyên dùng khi không đeo tai nghe
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={audioBoost.speakerphonePriority}
                    aria-label="Loa ngoài to rõ (Khuyên dùng khi không đeo tai nghe)"
                    onClick={() =>
                      onUpdateAudioBoost({
                        ...audioBoost,
                        speakerphonePriority: !audioBoost.speakerphonePriority,
                      })
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      audioBoost.speakerphonePriority
                        ? 'bg-brand'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        audioBoost.speakerphonePriority ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* SUBTLE WARNING / AUDIO NOTICE LINE (ONLY WHEN NEEDED) */}
        {visibleWarning && (
          <div className="relative z-20 px-4 pt-1">
            <div
              className={`rounded-2xl px-3 py-2 text-[11px] font-medium flex items-center gap-2 border ${
                error || audioWarning
                  ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200'
                  : 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-400/30 text-blue-700 dark:text-blue-100'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1 leading-snug">{visibleWarning}</span>
              {error && /key|401|403|provider|quota/i.test(error) && (
                <button
                  type="button"
                  onClick={onOpenApiKeyWizard}
                  className="underline font-extrabold shrink-0"
                >
                  API Key
                </button>
              )}
            </div>
          </div>
        )}

        {/* ZONE 2: SPOTLESS CENTER SPACE (~75% HEIGHT) */}
        <main className="relative z-10 flex-1 flex flex-col justify-center px-6 py-4 overflow-y-auto space-y-5">
          {phase === 'connecting' ? (
            <div className="flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-brand-soft text-brand flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                Đang gọi cho {tutorName}...
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gia sư sẽ tự động cất tiếng chào ngay sau khi kết nối
              </p>
            </div>
          ) : (
            <>
              {/* Live Voice Status Indicator + Interrupt/Speak Now button */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                    isTalking
                      ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-200'
                      : userSpeaking
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-200'
                      : 'bg-white/80 dark:bg-white/10 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isTalking ? (
                    <span className="flex items-center gap-0.5 h-3" aria-hidden="true">
                      <span className="w-0.5 h-2 bg-current rounded-full animate-pulse" />
                      <span className="w-0.5 h-3 bg-current rounded-full animate-pulse" />
                      <span className="w-0.5 h-1.5 bg-current rounded-full animate-pulse" />
                    </span>
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        userSpeaking ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'
                      }`}
                    />
                  )}
                  <span>{statusText}</span>
                </span>

                {isTalking && onInterruptAi && (
                  <button
                    type="button"
                    onClick={onInterruptAi}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand text-white text-[11px] font-extrabold shadow-sm active:scale-95 transition"
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>Ngắt lời / Nói ngay</span>
                  </button>
                )}
              </div>

              {/* Previous AI sentence (softly faded above) */}
              {previousAi && (
                <p className="text-sm font-medium text-slate-400 dark:text-slate-500 leading-relaxed line-clamp-2">
                  {previousAi.text}
                </p>
              )}

              {/* Current Large Karaoke Subtitle + Discreet Replay Icon */}
              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <p className="flex-1 text-[23px] sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight line-clamp-4">
                    {latestAi?.text ||
                      (isProcessing
                        ? `${tutorName} đang chuẩn bị lời chào...`
                        : `Hi! I'm ${tutorName}, ready whenever you are.`)}
                  </p>
                  {latestAi?.text && (
                    <button
                      type="button"
                      onClick={handleReplayAi}
                      aria-label="Nghe lại"
                      title="Nghe lại"
                      className="mt-1 w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-500 dark:text-slate-300 hover:text-brand flex items-center justify-center shrink-0 transition active:scale-95"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Subtle 1-line Vietnamese translation underneath */}
                {showTranslation && latestAi?.text && (
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                    {translating ? 'Đang dịch...' : viTranslation}
                  </p>
                )}
              </div>

              {/* Subtle User Speech Echo + Discreet "Gửi ngay" button (only when needed in hands-free mode) */}
              {latestUser && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300/90 italic line-clamp-2 flex-1">
                    Bạn: “{latestUser.text}”
                  </p>
                  {hasLiveUserDraft && onCommitSpeech && (
                    <button
                      type="button"
                      onClick={onCommitSpeech}
                      className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 shadow-sm active:scale-95 transition"
                    >
                      <Send className="w-3 h-3" />
                      <span>Gửi ngay</span>
                    </button>
                  )}
                </div>
              )}

              {/* Quick Inline Grammar/Vocab Correction Card (max 1, auto-dismisses) */}
              <AnimatePresence>
                {activeCorrection && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    onClick={() => setDismissedCorrectionId(activeCorrection.id)}
                    className="cursor-pointer rounded-2xl bg-white/95 dark:bg-white/10 backdrop-blur-md border border-slate-200 dark:border-white/15 p-3.5 space-y-1.5 shadow-fluently"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-500">
                        Gợi ý sửa nhanh
                      </span>
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <p className="text-xs line-through text-rose-500 font-medium">
                      {activeCorrection.userSpoke}
                    </p>
                    <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      → {activeCorrection.betterAlternative}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {activeCorrection.explanation}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </main>

        {/* ZONE 3: ULTRA-COMPACT BOTTOM BAR (SINGLE ROW) */}
        <footer
          className="relative z-10 px-4 pt-2 flex items-center justify-between gap-2 shrink-0"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {/* Left: Dịch VI toggle */}
          <button
            type="button"
            onClick={() => setShowTranslation((v) => !v)}
            aria-label="Bật hoặc tắt dịch tiếng Việt"
            className={`min-h-[40px] px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
              showTranslation
                ? 'bg-brand text-white border-brand shadow-sm'
                : 'bg-white/90 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>Dịch VI</span>
          </button>

          {/* Center: Progress Pill (Assessment spoken timer OR Daily Goal) */}
          {isAssessment ? (
            <div
              className={`min-h-[40px] px-3.5 rounded-full border flex items-center justify-center gap-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                assessmentReady
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white/90 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-700 dark:text-white'
              }`}
            >
              {assessmentReady && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
              <span className="whitespace-nowrap">
                Đã nói: {sessionSpokenSeconds}s / {ASSESSMENT_MIN_SECONDS}s
              </span>
            </div>
          ) : (
            <div
              className={`min-h-[40px] px-3.5 rounded-full border flex items-center justify-center gap-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                goalReached
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white/90 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-700 dark:text-white'
              }`}
            >
              <Flame
                className={`w-3.5 h-3.5 shrink-0 ${
                  goalReached ? 'text-orange-500 fill-orange-500' : 'text-orange-500'
                }`}
              />
              <span className="whitespace-nowrap">
                {Math.round(todayActiveMinutes)} / {dailyGoalMinutes} phút
              </span>
            </div>
          )}

          {/* Right: 💡 Gợi ý button (opens compact bottom sheet) */}
          <button
            type="button"
            onClick={() => setShowHintsSheet(true)}
            aria-label="Mở gợi ý trả lời"
            className={`min-h-[40px] px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
              showHintsSheet
                ? 'bg-amber-400 text-slate-950 border-amber-400'
                : 'bg-white/90 dark:bg-white/10 text-amber-600 dark:text-amber-300 border-slate-200 dark:border-white/15'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Gợi ý</span>
          </button>
        </footer>

        {/* ON-DEMAND HINTS BOTTOM SHEET (2 BILINGUAL EN-VI SAMPLE REPLIES) */}
        <AnimatePresence>
          {showHintsSheet && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHintsSheet(false)}
              className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-end justify-center"
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-card text-ink rounded-t-[28px] border-t border-line p-5 space-y-4 shadow-fluently-lg"
                style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-ink">💡 Gợi ý trả lời mẫu</span>
                    <div className="flex items-center gap-0.5 bg-cardMuted rounded-full p-0.5 border border-line">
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
                            supportLevel === lvl.id ? 'bg-brand text-white' : 'text-inkMuted'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHintsSheet(false)}
                    aria-label="Đóng gợi ý"
                    className="w-8 h-8 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {suggestions.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-2xl bg-cardMuted border border-line p-3.5 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-ink leading-snug">{card.en}</p>
                        <button
                          type="button"
                          onClick={() => {
                            unlockAudioSync();
                            speakEnglishTTS(card.en, { rate: 0.92 });
                          }}
                          aria-label="Nghe câu gợi ý"
                          className="w-7 h-7 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-inkMuted leading-snug">{card.vi}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
