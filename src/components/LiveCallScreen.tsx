import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  CallAssistSuggestion,
  buildFallbackCallAssist,
  fetchCallAssist,
} from '../services/call-assist';
import {
  SpeakingControlMode,
  resolveCallStatusLine,
  resolvePrimaryMicState,
} from '../utils/call-controls';
import { TutorAvatar3D } from './PracticeHomeTab';
import { speakEnglishTTS, unlockAudioSync } from '../utils/audio-unlock';
import { AudioBoostSettings } from '../utils/audio-boost';
import {
  Mic,
  PhoneOff,
  Languages,
  Lightbulb,
  X,
  Flame,
  Loader2,
  AlertCircle,
  Volume2,
  Check,
  CheckCircle2,
  Hand,
  ChevronDown,
  ChevronUp,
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
  isProcessing: boolean;
  isMuted: boolean;
  isPaused?: boolean;
  controlMode: SpeakingControlMode;
  onChangeControlMode: (mode: SpeakingControlMode) => void;
  micVolumeRef: React.MutableRefObject<number>;
  aiVolumeRef: React.MutableRefObject<number>;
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
  onStartSpeaking: () => void;
  onStopAndSend: () => void;
  onInterruptAi: () => void;
  onEndCall: () => void;
  onOpenApiKeyWizard: () => void;
}

const ASSESSMENT_MIN_SECONDS = 30;

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Isolated 60fps GPU-only ambient glow layer.
 * Uses requestAnimationFrame + DOM refs (transform/opacity) so LiveCallScreen NEVER re-renders on audio frames.
 */
const CallAmbientGlow: React.FC<{
  active: boolean;
  isTalking: boolean;
  isListening: boolean;
  aiVolumeRef: React.MutableRefObject<number>;
  micVolumeRef: React.MutableRefObject<number>;
}> = React.memo(({ active, isTalking, isListening, aiVolumeRef, micVolumeRef }) => {
  const aiGlowRef = useRef<HTMLDivElement | null>(null);
  const userGlowRef = useRef<HTMLDivElement | null>(null);
  const isTalkingRef = useRef(isTalking);
  const isListeningRef = useRef(isListening);

  isTalkingRef.current = isTalking;
  isListeningRef.current = isListening;

  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let smoothAi = 0;
    let smoothMic = 0;

    const tick = () => {
      const targetAi = isTalkingRef.current ? Math.max(0.18, aiVolumeRef.current) : 0;
      const targetMic = isListeningRef.current ? Math.max(0.12, micVolumeRef.current) : 0;
      smoothAi += (targetAi - smoothAi) * 0.2;
      smoothMic += (targetMic - smoothMic) * 0.25;

      if (aiGlowRef.current) {
        const op = isTalkingRef.current ? Math.min(0.75, 0.25 + smoothAi * 0.9) : 0.12;
        const sc = 1 + Math.min(0.12, smoothAi * 0.28);
        aiGlowRef.current.style.opacity = op.toFixed(3);
        aiGlowRef.current.style.transform = `translate3d(0,0,0) scale(${sc.toFixed(3)})`;
      }
      if (userGlowRef.current) {
        const op = isListeningRef.current ? Math.min(0.72, 0.22 + smoothMic * 1.1) : 0.08;
        const sc = 1 + Math.min(0.14, smoothMic * 0.36);
        userGlowRef.current.style.opacity = op.toFixed(3);
        userGlowRef.current.style.transform = `translate3d(0,0,0) scale(${sc.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, aiVolumeRef, micVolumeRef]);

  return (
    <>
      <div
        ref={aiGlowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 inset-x-0 h-72 rounded-full blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle at 50% 25%, rgba(99, 102, 241, 0.45), rgba(59, 130, 246, 0.24) 55%, transparent 80%)',
          opacity: 0.12,
          transform: 'translate3d(0,0,0) scale(1)',
        }}
      />
      <div
        ref={userGlowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 inset-x-0 h-72 rounded-full blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle at 50% 80%, rgba(16, 185, 129, 0.42), rgba(20, 184, 166, 0.22) 55%, transparent 80%)',
          opacity: 0.08,
          transform: 'translate3d(0,0,0) scale(1)',
        }}
      />
    </>
  );
});

/**
 * Isolated 60fps GPU-only pulse halo behind the central Mic button when listening.
 */
const MicPulseHalo: React.FC<{
  active: boolean;
  micVolumeRef: React.MutableRefObject<number>;
}> = React.memo(({ active, micVolumeRef }) => {
  const ringRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!active) {
      if (ringRef.current) {
        ringRef.current.style.opacity = '0';
        ringRef.current.style.transform = 'translate3d(0,0,0) scale(1)';
      }
      return;
    }

    let rafId = 0;
    let smooth = 0.15;
    const tick = () => {
      const target = Math.max(0.12, Math.min(1, micVolumeRef.current));
      smooth += (target - smooth) * 0.28;
      if (ringRef.current) {
        const scale = 1.08 + smooth * 0.38;
        const opacity = 0.28 + smooth * 0.45;
        ringRef.current.style.transform = `translate3d(0,0,0) scale(${scale.toFixed(3)})`;
        ringRef.current.style.opacity = opacity.toFixed(3);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, micVolumeRef]);

  return (
    <span
      ref={ringRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/50 will-change-transform"
      style={{ opacity: 0, transform: 'translate3d(0,0,0) scale(1)' }}
    />
  );
});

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
  isProcessing,
  isMuted,
  isPaused = false,
  controlMode,
  onChangeControlMode,
  micVolumeRef,
  aiVolumeRef,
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
  onStartSpeaking,
  onStopAndSend,
  onInterruptAi,
  onEndCall,
  onOpenApiKeyWizard,
}) => {
  // Default ON for A1-A2 (basic) and B1 (intermediate), OFF by default for B2-C1 (advanced)
  const [showTranslation, setShowTranslation] = useState<boolean>(supportLevel !== 'advanced');
  const [suggestionsExpanded, setSuggestionsExpanded] = useState<boolean>(supportLevel !== 'advanced');
  const [focusedSuggestionIdx, setFocusedSuggestionIdx] = useState<number | null>(null);
  const [showAudioPopup, setShowAudioPopup] = useState<boolean>(false);
  const [viTranslation, setViTranslation] = useState<string>('');
  const [assistSuggestions, setAssistSuggestions] = useState<CallAssistSuggestion[]>([]);
  const [assistLoading, setAssistLoading] = useState<boolean>(false);
  const [dismissedCorrectionId, setDismissedCorrectionId] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const subtitleScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const defaultOpen = supportLevel !== 'advanced';
    setShowTranslation(defaultOpen);
    setSuggestionsExpanded(defaultOpen);
  }, [supportLevel]);

  useEffect(() => {
    if (!isOpen) {
      setShowAudioPopup(false);
      setAudioWarning(null);
      setDismissedCorrectionId(null);
      setFocusedSuggestionIdx(null);
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistLoading(false);
    }
  }, [isOpen]);

  // Extract latest AI and user turns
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

  // Auto-scroll subtitle area smoothly when AI sentence grows
  useEffect(() => {
    if (subtitleScrollRef.current) {
      subtitleScrollRef.current.scrollTop = subtitleScrollRef.current.scrollHeight;
    }
  }, [latestAi?.text, viTranslation, latestUser?.text]);

  // Sidecar 1-call JSON assist (Vietnamese translation + 2-3 contextual suggestions)
  const interestsKey = interests.join('|');
  useEffect(() => {
    const aiText = latestAi?.text?.trim() || '';
    if (!isOpen || !aiText) {
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistLoading(false);
      return;
    }

    // Show immediate local suggestions while waiting for Flash JSON sidecar if none yet
    const localFallback = buildFallbackCallAssist(aiText, role, supportLevel, interests);
    setFocusedSuggestionIdx(null);

    const ctrl = new AbortController();
    let active = true;

    const runAssist = () => {
      setAssistLoading(true);
      fetchCallAssist({
        aiText,
        role,
        supportLevel,
        interests,
        provider: translationProvider,
        signal: ctrl.signal,
      })
        .then((res) => {
          if (!active) return;
          setViTranslation(res.viTranslation);
          setAssistSuggestions(res.suggestions);
        })
        .catch(() => {
          if (!active) return;
          setViTranslation(localFallback.viTranslation);
          setAssistSuggestions(localFallback.suggestions);
        })
        .finally(() => {
          if (active) setAssistLoading(false);
        });
    };

    // If AI turn is finalized, fire immediately; while streaming, debounce 380ms so we don't spam API
    const delayMs = latestAi?.done ? 0 : 380;
    const timer = window.setTimeout(runAssist, delayMs);

    return () => {
      active = false;
      window.clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, latestAi?.id, latestAi?.text, latestAi?.done, role, supportLevel, interestsKey, translationProvider]);

  // Auto-hide quick correction card after 8 seconds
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

  const visibleSuggestions = useMemo(() => {
    if (assistSuggestions.length > 0) return assistSuggestions;
    return buildFallbackCallAssist(latestAi?.text || '', role, supportLevel, interests).suggestions;
  }, [assistSuggestions, latestAi?.text, role, supportLevel, interests]);

  if (!isOpen) return null;

  const snapshot = {
    phase,
    isTalking,
    isListening,
    isProcessing,
    isMuted,
    isPaused,
    controlMode,
  };
  const primaryMic = resolvePrimaryMicState(snapshot);
  const statusLine = resolveCallStatusLine(snapshot, tutorName);

  const isAssessment = mode === 'assessment';
  const assessmentReady = sessionSpokenSeconds >= ASSESSMENT_MIN_SECONDS;
  const goalReached = todayActiveMinutes >= dailyGoalMinutes;
  const visibleWarning = error || audioWarning || notice;

  const handlePrimaryMicClick = () => {
    unlockAudioSync();
    if (primaryMic.action === 'interrupt_and_speak') {
      onInterruptAi();
    } else if (primaryMic.action === 'stop_and_send') {
      onStopAndSend();
    } else if (primaryMic.action === 'start_speaking') {
      onStartSpeaking();
    }
  };

  const handleReplayAi = () => {
    if (!latestAi?.text) return;
    unlockAudioSync();
    setAudioWarning(null);
    speakEnglishTTS(latestAi.text, {
      rate: 0.95,
      onError: (msg) => setAudioWarning(msg),
    });
  };

  // A1-B1 shows 2 concise cards by default; B2-C1 starts collapsed into "💡 Gợi ý (3)"
  const displayedCards =
    supportLevel === 'advanced' ? visibleSuggestions.slice(0, 3) : visibleSuggestions.slice(0, 2);

  return (
    <div
      onPointerDown={() => unlockAudioSync()}
      className="fixed inset-0 z-50 bg-[#F8FAFF] dark:bg-[#0B0D14] text-[#0F172A] dark:text-[#F8FAFC] flex justify-center overflow-hidden transition-colors duration-200"
    >
      <div className="relative w-full max-w-md h-[100dvh] flex flex-col justify-between overflow-hidden">
        {/* ISOLATED 60FPS GPU AMBIENT GLOW (ZERO REACT RE-RENDERS) */}
        <CallAmbientGlow
          active={isOpen}
          isTalking={isTalking}
          isListening={isListening && !isMuted && !isPaused}
          aiVolumeRef={aiVolumeRef}
          micVolumeRef={micVolumeRef}
        />

        {/* ZONE 1: COMPACT TOP BAR */}
        <header
          className="relative z-10 flex items-center justify-between gap-2 px-3.5 pb-2 shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <TutorAvatar3D name={tutorName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                {tutorName}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    phase === 'connected' ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span>{formatTimer(sessionSeconds)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact Goal / Assessment Progress Pill */}
            {isAssessment ? (
              <div
                className={`h-8 px-2.5 rounded-full border flex items-center gap-1 text-[11px] font-extrabold tabular-nums ${
                  assessmentReady
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white/85 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-700 dark:text-white'
                }`}
              >
                {assessmentReady && <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />}
                <span>{sessionSpokenSeconds}s/{ASSESSMENT_MIN_SECONDS}s</span>
              </div>
            ) : (
              <div
                className={`h-8 px-2.5 rounded-full border flex items-center gap-1 text-[11px] font-extrabold tabular-nums ${
                  goalReached
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white/85 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-700 dark:text-white'
                }`}
              >
                <Flame
                  className={`w-3 h-3 shrink-0 ${
                    goalReached ? 'text-orange-500 fill-orange-500' : 'text-orange-500'
                  }`}
                />
                <span>
                  {Math.round(todayActiveMinutes)}/{dailyGoalMinutes}p
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAudioPopup((v) => !v)}
              aria-label="Chỉnh âm lượng AI và loa ngoài"
              title="Âm lượng AI & Loa ngoài"
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition active:scale-95 ${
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
              onClick={onEndCall}
              aria-label="Kết thúc cuộc gọi"
              className="w-9 h-9 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-500/25 transition active:scale-95"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* QUICK AUDIO BOOST & SPEAKERPHONE POPUP */}
        {showAudioPopup && (
          <div className="relative z-30 px-3.5 pt-1 animate-fadeIn">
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
          </div>
        )}

        {/* SUBTLE WARNING / NOTICE LINE */}
        {visibleWarning && (
          <div className="relative z-20 px-3.5 pt-1">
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

        {/* ZONE 2: CLEAN SUBTITLE & BILINGUAL TRANSLATION STAGE */}
        <main
          ref={subtitleScrollRef}
          className="relative z-10 flex-1 flex flex-col justify-start px-4 pt-2 pb-2 overflow-y-auto space-y-3"
          style={{ contain: 'layout style' }}
        >
          {phase === 'connecting' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-10">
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
              {/* SINGLE-LINE STATUS BAR */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                    statusLine.tone === 'ai'
                      ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-200'
                      : statusLine.tone === 'user'
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-200'
                        : statusLine.tone === 'processing'
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-700 dark:text-amber-200'
                          : 'bg-white/85 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      statusLine.tone === 'ai'
                        ? 'bg-indigo-500 animate-pulse'
                        : statusLine.tone === 'user'
                          ? 'bg-emerald-500 animate-pulse'
                          : statusLine.tone === 'processing'
                            ? 'bg-amber-500 animate-pulse'
                            : 'bg-slate-400'
                    }`}
                  />
                  <span className="truncate">{statusLine.text}</span>
                </div>

                {/* Compact CEFR support level switcher */}
                <div className="flex items-center gap-0.5 bg-white/85 dark:bg-white/10 rounded-full p-0.5 border border-slate-200/80 dark:border-white/15 shrink-0">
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
                        supportLevel === lvl.id
                          ? 'bg-brand text-white shadow-sm'
                          : 'text-slate-500 dark:text-slate-300'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Previous AI sentence (softly faded above) */}
              {previousAi && (
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500 leading-relaxed line-clamp-1">
                  {previousAi.text}
                </p>
              )}

              {/* LARGE FLUENTLY AI SUBTITLE + REPLAY BUTTON + INLINE VIETNAMESE TRANSLATION */}
              <div
                className="rounded-3xl bg-white/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 p-4 shadow-sm space-y-2.5"
                style={{ contain: 'layout style' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="flex-1 text-[22px] sm:text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.4] tracking-[-0.01em] break-words">
                    {latestAi?.text ||
                      (isProcessing
                        ? `${tutorName} đang chuẩn bị lời chào...`
                        : `Hi! I'm ${tutorName}, ready whenever you are.`)}
                  </p>
                </div>

                {/* Inline Replay Button row */}
                {latestAi?.text && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleReplayAi}
                      aria-label="Nghe lại câu của AI"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-brand-soft hover:text-brand text-slate-600 dark:text-slate-200 text-xs font-bold transition active:scale-95"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-brand" />
                      <span>Nghe lại</span>
                    </button>
                  </div>
                )}

                {/* Parallel Vietnamese translation (fixed-height shimmer while loading to prevent layout jump) */}
                {showTranslation && latestAi?.text && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 min-h-[44px] flex items-center">
                    {assistLoading && !viTranslation ? (
                      <div className="w-full space-y-2 py-0.5" aria-label="Đang dịch tiếng Việt">
                        <div className="h-3.5 w-11/12 rounded-full bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                        <div className="h-3.5 w-2/3 rounded-full bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                      </div>
                    ) : (
                      <p className="text-[15px] sm:text-[16px] font-medium text-[#475569] dark:text-[#CBD5E1] leading-[1.5]">
                        {viTranslation}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* USER TRANSCRIPT (16px CLEAR ECHO) */}
              {latestUser && (
                <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-400/25 px-3.5 py-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-0.5">
                    Bạn vừa nói
                  </p>
                  <p className="text-[16px] font-medium text-slate-800 dark:text-emerald-50 leading-[1.45] break-words">
                    “{latestUser.text}”
                  </p>
                </div>
              )}

              {/* QUICK INLINE GRAMMAR/VOCAB CORRECTION CARD */}
              {activeCorrection && (
                <div
                  onClick={() => setDismissedCorrectionId(activeCorrection.id)}
                  className="cursor-pointer rounded-2xl bg-white/95 dark:bg-white/10 border border-slate-200 dark:border-white/15 p-3 space-y-1 shadow-sm"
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
                </div>
              )}
            </>
          )}
        </main>

        {/* ZONE 3: CONTEXTUAL SUGGESTION STRIP (RIGHT ABOVE MIC CONTROLS) */}
        {phase !== 'connecting' && displayedCards.length > 0 && (
          <section className="relative z-10 px-3.5 pb-2 shrink-0">
            <div className="flex items-center justify-between mb-1.5">
              <button
                type="button"
                onClick={() => setSuggestionsExpanded((v) => !v)}
                aria-expanded={suggestionsExpanded}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-400/15 border border-amber-200/80 dark:border-amber-400/30 text-amber-700 dark:text-amber-300 text-xs font-extrabold transition active:scale-95"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span>Gợi ý ({visibleSuggestions.length})</span>
                {suggestionsExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>

              {suggestionsExpanded && focusedSuggestionIdx !== null && (
                <button
                  type="button"
                  onClick={() => setFocusedSuggestionIdx(null)}
                  className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-brand"
                >
                  Thu gọn
                </button>
              )}
            </div>

            {suggestionsExpanded && (
              <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                {displayedCards.map((card, idx) => {
                  const isFocused = focusedSuggestionIdx === idx;
                  return (
                    <div
                      key={`${idx}-${card.en.slice(0, 16)}`}
                      onClick={() => setFocusedSuggestionIdx(isFocused ? null : idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setFocusedSuggestionIdx(isFocused ? null : idx);
                        }
                      }}
                      className={`rounded-2xl border px-3 py-2 cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-brand-soft/90 dark:bg-brand/20 border-brand shadow-sm'
                          : 'bg-white/90 dark:bg-white/10 border-slate-200/80 dark:border-white/15 hover:border-brand/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`font-bold text-slate-900 dark:text-white leading-snug break-words ${
                            isFocused ? 'text-[15px]' : 'text-[13px] line-clamp-2'
                          }`}
                        >
                          {card.en}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            unlockAudioSync();
                            speakEnglishTTS(card.en, { rate: 0.92 });
                          }}
                          aria-label="Nghe mẫu câu gợi ý"
                          className="w-7 h-7 rounded-full bg-brand-soft dark:bg-brand/25 text-brand flex items-center justify-center shrink-0 active:scale-95 transition"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p
                        className={`text-slate-500 dark:text-slate-300 leading-snug mt-0.5 ${
                          isFocused ? 'text-xs' : 'text-[11px] line-clamp-1'
                        }`}
                      >
                        {card.vi}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ZONE 4: THUMB-FRIENDLY BOTTOM CONTROL DOCK */}
        <footer
          className="relative z-10 px-3.5 pt-2 bg-white/85 dark:bg-slate-950/80 backdrop-blur-md border-t border-slate-200/70 dark:border-white/10 shrink-0"
          style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* LEFT: Dịch VI 1-tap toggle */}
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => setShowTranslation((v) => !v)}
                aria-pressed={showTranslation}
                aria-label="Bật hoặc tắt dịch tiếng Việt"
                className={`min-h-[40px] px-2.5 sm:px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 transition active:scale-95 ${
                  showTranslation
                    ? 'bg-brand text-white border-brand shadow-sm'
                    : 'bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15'
                }`}
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Dịch VI</span>
              </button>
            </div>

            {/* CENTER: LARGE PRIMARY MIC BUTTON (68x68px) */}
            <div className="flex flex-col items-center">
              <div className="relative flex items-center justify-center">
                <MicPulseHalo
                  active={primaryMic.action === 'stop_and_send'}
                  micVolumeRef={micVolumeRef}
                />
                <button
                  type="button"
                  disabled={primaryMic.disabled}
                  onClick={handlePrimaryMicClick}
                  aria-label={primaryMic.ariaLabel}
                  className={`relative z-10 w-[68px] h-[68px] rounded-full flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 disabled:opacity-60 ${
                    primaryMic.tone === 'interrupt'
                      ? 'bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/35 ring-4 ring-orange-200/70 dark:ring-orange-500/30'
                      : primaryMic.tone === 'listening'
                        ? 'bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/35 ring-4 ring-emerald-200/70 dark:ring-emerald-500/30'
                        : primaryMic.tone === 'processing'
                          ? 'bg-slate-400 dark:bg-slate-600 shadow-none'
                          : 'bg-gradient-to-br from-brand to-indigo-600 shadow-brand/35 ring-4 ring-blue-200/70 dark:ring-blue-500/30'
                  }`}
                >
                  {primaryMic.tone === 'interrupt' ? (
                    <Hand className="w-7 h-7" />
                  ) : primaryMic.tone === 'listening' ? (
                    <Check className="w-7 h-7 stroke-[2.75]" />
                  ) : primaryMic.tone === 'processing' ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Mic className="w-7 h-7" />
                  )}
                </button>
              </div>
              <span
                className={`mt-1.5 text-[11px] font-extrabold whitespace-nowrap ${
                  primaryMic.tone === 'interrupt'
                    ? 'text-orange-600 dark:text-orange-300'
                    : primaryMic.tone === 'listening'
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {primaryMic.label}
              </span>
            </div>

            {/* RIGHT: COMPACT 2-MODE SWITCH (Tự động | Bấm nói) */}
            <div className="flex justify-end">
              <div
                role="radiogroup"
                aria-label="Chế độ micro"
                className="inline-flex flex-col sm:flex-row rounded-2xl sm:rounded-full bg-slate-100 dark:bg-white/10 p-0.5 border border-slate-200/80 dark:border-white/15"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={controlMode === 'auto'}
                  onClick={() => onChangeControlMode('auto')}
                  className={`px-2.5 py-1 rounded-xl sm:rounded-full text-[11px] font-extrabold whitespace-nowrap transition ${
                    controlMode === 'auto'
                      ? 'bg-white dark:bg-brand text-brand dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  Tự động
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={controlMode === 'manual'}
                  onClick={() => onChangeControlMode('manual')}
                  className={`px-2.5 py-1 rounded-xl sm:rounded-full text-[11px] font-extrabold whitespace-nowrap transition ${
                    controlMode === 'manual'
                      ? 'bg-white dark:bg-brand text-brand dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  Bấm nói
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
