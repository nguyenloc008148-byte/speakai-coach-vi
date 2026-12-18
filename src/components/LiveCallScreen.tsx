import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CoachRole,
  ConnectionPhase,
  DailyGoalMinutes,
  FeedbackLog,
  Provider,
  SupportLevel,
  TranscriptEntry,
  VocabCard,
} from '../types';
import { CallMode } from '../hooks/useGeminiLive';
import {
  CallAssistSuggestion,
  CallAssistVocabItem,
  CallAssistWordUpgrade,
  VietnameseBridgeResult,
  WordLookupResult,
  fetchCallAssist,
  lookupWordInContext,
  translateVietnameseIntentToEnglish,
} from '../services/call-assist';
import {
  SpeakingControlMode,
  resolveCallStatusLine,
  resolvePrimaryMicState,
} from '../utils/call-controls';
import { sanitizeAiText } from '../utils/transcript-sanitizer';
import { TargetWordItem, detectSpokenTargetWords } from '../utils/target-words';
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
  RotateCw,
  Star,
  Sparkles,
  Send,
  MessageSquarePlus,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  mode?: CallMode;
  phase: ConnectionPhase;
  role: CoachRole;
  tutorName: string;
  sessionSecondsRef: React.MutableRefObject<number>;
  sessionSpokenSecondsRef: React.MutableRefObject<number>;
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
  fallbackProviders?: Provider[];
  pinnedTargetWords?: TargetWordItem[];
  vocabCards: VocabCard[];
  onSaveVocabCard: (card: Omit<VocabCard, 'id' | 'timestamp'>) => void;
  onTargetWordHit?: (word: string) => void;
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
 * Isolated CallTimer: updates itself every 1s from ref without re-rendering LiveCallScreen.
 */
const CallTimer: React.FC<{
  active: boolean;
  phase: ConnectionPhase;
  sessionSecondsRef: React.MutableRefObject<number>;
}> = React.memo(({ active, phase, sessionSecondsRef }) => {
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    if (!active) {
      setSecs(0);
      return;
    }
    setSecs(sessionSecondsRef.current);
    const id = window.setInterval(() => {
      const next = sessionSecondsRef.current;
      setSecs((prev) => (prev === next ? prev : next));
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, sessionSecondsRef]);

  return (
    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
      <span
        className={`w-2 h-2 rounded-full ${
          phase === 'connected' ? 'bg-emerald-500' : 'bg-amber-400'
        }`}
      />
      <span>{formatTimer(secs)}</span>
    </div>
  );
});

/**
 * Isolated ActiveGoalPill: updates speaking progress independently every 1s from ref.
 */
const ActiveGoalPill: React.FC<{
  active: boolean;
  isAssessment: boolean;
  todayActiveMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  sessionSpokenSecondsRef: React.MutableRefObject<number>;
}> = React.memo(({ active, isAssessment, todayActiveMinutes, dailyGoalMinutes, sessionSpokenSecondsRef }) => {
  const [spokenSec, setSpokenSec] = useState(0);

  useEffect(() => {
    if (!active) {
      setSpokenSec(0);
      return;
    }
    setSpokenSec(sessionSpokenSecondsRef.current);
    const id = window.setInterval(() => {
      const next = sessionSpokenSecondsRef.current;
      setSpokenSec((prev) => (prev === next ? prev : next));
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, sessionSpokenSecondsRef]);

  if (isAssessment) {
    const ready = spokenSec >= ASSESSMENT_MIN_SECONDS;
    return (
      <div
        className={`h-8 px-2.5 rounded-full border flex items-center gap-1 text-[11px] font-extrabold tabular-nums ${
          ready
            ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100'
        }`}
      >
        {ready && <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />}
        <span>{spokenSec}s/{ASSESSMENT_MIN_SECONDS}s</span>
      </div>
    );
  }

  const liveMinutes = Math.round(todayActiveMinutes + spokenSec / 60);
  const goalReached = liveMinutes >= dailyGoalMinutes;
  return (
    <div
      className={`h-8 px-2.5 rounded-full border flex items-center gap-1 text-[11px] font-extrabold tabular-nums ${
        goalReached
          ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100'
      }`}
    >
      <Flame
        className={`w-3 h-3 shrink-0 ${
          goalReached ? 'text-orange-500 fill-orange-500' : 'text-orange-500'
        }`}
      />
      <span>
        {liveMinutes}/{dailyGoalMinutes}p
      </span>
    </div>
  );
});

/**
 * Isolated 60fps DOM-only AudioLevelBar: updates 4 tiny bars via scaleY transform.
 * Zero React re-renders on audio frames, zero blur filters.
 */
const AudioLevelBar: React.FC<{
  active: boolean;
  tone: 'ai' | 'user' | 'idle';
  volumeRef: React.MutableRefObject<number>;
}> = React.memo(({ active, tone, volumeRef }) => {
  const bar0Ref = useRef<HTMLSpanElement | null>(null);
  const bar1Ref = useRef<HTMLSpanElement | null>(null);
  const bar2Ref = useRef<HTMLSpanElement | null>(null);
  const bar3Ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const bars = [bar0Ref.current, bar1Ref.current, bar2Ref.current, bar3Ref.current];
    if (!active || tone === 'idle') {
      for (const b of bars) {
        if (b) b.style.transform = 'scaleY(0.28)';
      }
      return;
    }

    let rafId = 0;
    let smooth = 0.15;
    let phase = 0;
    const multipliers = [0.75, 1.1, 0.95, 0.65];

    const tick = () => {
      phase += 0.16;
      const target = Math.max(0.14, Math.min(1, volumeRef.current));
      smooth += (target - smooth) * 0.25;
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        if (!b) continue;
        const wave = 0.25 + Math.abs(Math.sin(phase + i * 1.1)) * 0.75;
        const scaleY = Math.max(0.22, Math.min(1, smooth * multipliers[i] * wave + 0.2));
        b.style.transform = `scaleY(${scaleY.toFixed(2)})`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, tone, volumeRef]);

  const colorClass =
    tone === 'ai'
      ? 'bg-indigo-500'
      : tone === 'user'
        ? 'bg-emerald-500'
        : 'bg-slate-400';

  return (
    <span className="inline-flex items-center gap-[2px] h-3.5 shrink-0" aria-hidden="true">
      <span ref={bar0Ref} className={`w-[3px] h-full rounded-full ${colorClass} origin-center`} style={{ transform: 'scaleY(0.28)' }} />
      <span ref={bar1Ref} className={`w-[3px] h-full rounded-full ${colorClass} origin-center`} style={{ transform: 'scaleY(0.28)' }} />
      <span ref={bar2Ref} className={`w-[3px] h-full rounded-full ${colorClass} origin-center`} style={{ transform: 'scaleY(0.28)' }} />
      <span ref={bar3Ref} className={`w-[3px] h-full rounded-full ${colorClass} origin-center`} style={{ transform: 'scaleY(0.28)' }} />
    </span>
  );
});

/**
 * Lightweight Tap-to-Define text renderer using ONE event-delegated click handler.
 * Splits English text into tappable word spans without attaching per-word listeners.
 */
const InteractiveWordText: React.FC<{
  text: string;
  className?: string;
  onTapWord: (word: string, sentence: string) => void;
}> = React.memo(({ text, className, onTapWord }) => {
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLParagraphElement>) => {
      const target = e.target as HTMLElement | null;
      const word = target?.dataset?.word;
      if (word) {
        e.stopPropagation();
        onTapWord(word, text);
      }
    },
    [onTapWord, text],
  );

  return (
    <p onClick={handleClick} className={className}>
      {tokens.map((tok, i) => {
        if (!tok || /^\s+$/.test(tok)) return tok;
        const cleanWord = tok.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '');
        if (cleanWord.length < 2) return <span key={i}>{tok}</span>;
        return (
          <span
            key={i}
            data-word={cleanWord}
            className="cursor-pointer rounded px-[1px] hover:bg-brand-soft active:bg-brand-soft/90 transition-colors"
          >
            {tok}
          </span>
        );
      })}
    </p>
  );
});

export const LiveCallScreen: React.FC<Props> = React.memo(({
  isOpen,
  mode = 'practice',
  phase,
  role,
  tutorName,
  sessionSecondsRef,
  sessionSpokenSecondsRef,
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
  fallbackProviders = [],
  pinnedTargetWords = [],
  vocabCards,
  onSaveVocabCard,
  onTargetWordHit,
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
  const [showAudioPopup, setShowAudioPopup] = useState<boolean>(false);

  // Sidecar contextual assist state (strictly cleared on every new AI turn)
  const [viTranslation, setViTranslation] = useState<string>('');
  const [assistSuggestions, setAssistSuggestions] = useState<CallAssistSuggestion[]>([]);
  const [assistVocab, setAssistVocab] = useState<CallAssistVocabItem[]>([]);
  const [wordUpgrade, setWordUpgrade] = useState<CallAssistWordUpgrade | null>(null);
  const [dismissedUpgradeKey, setDismissedUpgradeKey] = useState<string | null>(null);
  const [assistLoading, setAssistLoading] = useState<boolean>(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistRetryNonce, setAssistRetryNonce] = useState<number>(0);

  // Tap-to-Define popover state
  const [tappedWord, setTappedWord] = useState<{
    word: string;
    sentence: string;
    loading: boolean;
    result: WordLookupResult | null;
  } | null>(null);

  // Selected Target Word chip preview
  const [selectedTargetChip, setSelectedTargetChip] = useState<TargetWordItem | null>(null);

  // Track which target words have already awarded XP this session
  const hitAwardedRef = useRef<Set<string>>(new Set());

  const [dismissedCorrectionId, setDismissedCorrectionId] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const subtitleScrollRef = useRef<HTMLDivElement | null>(null);
  const lastFetchedTurnKeyRef = useRef<string>('');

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
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistVocab([]);
      setWordUpgrade(null);
      setDismissedUpgradeKey(null);
      setAssistLoading(false);
      setAssistError(null);
      setTappedWord(null);
      setSelectedTargetChip(null);
      hitAwardedRef.current.clear();
      lastFetchedTurnKeyRef.current = '';
    }
  }, [isOpen]);

  // Extract latest AI and user turns (strictly sanitized)
  const latestAi = useMemo(() => {
    for (let i = transcript.length - 1; i >= 0; i--) {
      const e = transcript[i];
      if (e.role === 'model') {
        const clean = sanitizeAiText(e.text);
        if (clean.length > 0) {
          return { ...e, text: clean };
        }
      }
    }
    return null;
  }, [transcript]);

  // Determine whether the user has spoken AFTER the last AI turn (so we clear old AI caption while waiting)
  const waitingForNewAiTurn = useMemo(() => {
    if (transcript.length === 0) return false;
    const lastEntry = transcript[transcript.length - 1];
    return lastEntry.role === 'user' && lastEntry.done && isProcessing;
  }, [transcript, isProcessing]);

  const userUtterances = useMemo(
    () =>
      transcript
        .filter((e) => e.role === 'user' && e.text.trim().length > 0)
        .map((e) => e.text.trim()),
    [transcript],
  );
  const latestUserText = userUtterances[userUtterances.length - 1] || '';

  // Saved vocab lookup set for instant star state
  const savedWordSet = useMemo(
    () => new Set(vocabCards.map((c) => c.word.trim().toLowerCase())),
    [vocabCards],
  );

  // Target Words Bar items: pinned pack from VocabularyMode OR dynamic vocabToUse from call-assist
  const activeTargetWords = useMemo<TargetWordItem[]>(() => {
    if (pinnedTargetWords.length > 0) {
      return pinnedTargetWords.slice(0, 4);
    }
    return assistVocab.slice(0, 4).map((v, idx) => ({
      id: `assist-${idx}-${v.word.toLowerCase()}`,
      word: v.word,
      phonetic: v.phonetic,
      viMeaning: v.viMeaning,
      level: v.level,
      example: v.example || `Try using "${v.word}" in your answer.`,
    }));
  }, [pinnedTargetWords, assistVocab]);

  // Auto-detect when user speaks any target word
  const spokenTargetIds = useMemo(
    () => new Set(detectSpokenTargetWords(userUtterances, activeTargetWords)),
    [userUtterances, activeTargetWords],
  );

  // Award XP once per hit target word
  useEffect(() => {
    if (!onTargetWordHit || spokenTargetIds.size === 0) return;
    for (const item of activeTargetWords) {
      const norm = item.word.toLowerCase();
      if (spokenTargetIds.has(item.id) && !hitAwardedRef.current.has(norm)) {
        hitAwardedRef.current.add(norm);
        onTargetWordHit(item.word);
      }
    }
  }, [spokenTargetIds, activeTargetWords, onTargetWordHit]);

  const allPinnedCompleted =
    pinnedTargetWords.length > 0 &&
    pinnedTargetWords.every((w) => spokenTargetIds.has(w.id));

  // Auto-scroll subtitle area when current AI sentence updates
  useEffect(() => {
    if (subtitleScrollRef.current) {
      subtitleScrollRef.current.scrollTop = subtitleScrollRef.current.scrollHeight;
    }
  }, [latestAi?.text, viTranslation]);

  // Adaptive Scaffolding: gently nudge after 4.5s of user hesitation without auto-spoiling
  const [hesitationNudge, setHesitationNudge] = useState(false);
  useEffect(() => {
    setHesitationNudge(false);
    if (
      !isOpen ||
      phase !== 'connected' ||
      isTalking ||
      isProcessing ||
      !latestAi?.done ||
      suggestionsExpanded
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setHesitationNudge(true);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [isOpen, phase, isTalking, isProcessing, latestAi?.id, latestAi?.done, suggestionsExpanded, latestUserText]);

  // Code-Switching Bridge ("Nói tiếng Việt -> Câu Anh tự nhiên")
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgeInput, setBridgeInput] = useState('');
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeResult, setBridgeResult] = useState<VietnameseBridgeResult | null>(null);
  const [bridgeListeningVi, setBridgeListeningVi] = useState(false);
  const bridgeRecRef = useRef<{ stop?: () => void } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setBridgeOpen(false);
      setBridgeInput('');
      setBridgeResult(null);
      setBridgeListeningVi(false);
      bridgeRecRef.current?.stop?.();
    }
  }, [isOpen]);

  const handleSubmitBridge = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? bridgeInput).trim();
      if (!text || bridgeLoading) return;
      setBridgeLoading(true);
      setBridgeResult(null);
      const res = await translateVietnameseIntentToEnglish({
        vietnameseText: text,
        aiLastMessage: latestAi?.text || '',
        role,
        supportLevel,
        provider: translationProvider,
        fallbackProviders,
      });
      setBridgeResult(res);
      setBridgeLoading(false);
    },
    [bridgeInput, bridgeLoading, latestAi?.text, role, supportLevel, translationProvider, fallbackProviders],
  );

  const handleVoiceInputVietnamese = useCallback(() => {
    if (bridgeListeningVi) {
      bridgeRecRef.current?.stop?.();
      setBridgeListeningVi(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      bridgeRecRef.current = rec;
      setBridgeListeningVi(true);
      rec.onresult = (ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
        const spoken = ev?.results?.[0]?.[0]?.transcript?.trim() || '';
        setBridgeListeningVi(false);
        if (spoken) {
          setBridgeInput(spoken);
          void handleSubmitBridge(spoken);
        }
      };
      rec.onerror = () => setBridgeListeningVi(false);
      rec.onend = () => setBridgeListeningVi(false);
      rec.start();
    } catch {
      setBridgeListeningVi(false);
    }
  }, [bridgeListeningVi, handleSubmitBridge]);

  // Sidecar 1-call JSON assist triggered on AI turnComplete (or retry), with zero hardcoded fallbacks
  const interestsKey = interests.join('|');
  useEffect(() => {
    if (!isOpen) return;

    // Immediately clear old translation & suggestions when waiting for a new AI turn
    if (waitingForNewAiTurn) {
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistError(null);
      setAssistLoading(false);
      return;
    }

    const cleanAiText = latestAi?.text?.trim() || '';
    if (!latestAi || cleanAiText.length < 5) {
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistError(null);
      setAssistLoading(false);
      return;
    }

    // Clear previous turn's translation/suggestions as soon as a new AI turn ID begins
    const turnKey = `${latestAi.id}|${supportLevel}|${assistRetryNonce}`;
    if (lastFetchedTurnKeyRef.current !== turnKey && !latestAi.done) {
      setViTranslation('');
      setAssistSuggestions([]);
      setAssistError(null);
      setAssistLoading(false);
      return;
    }

    // Fire immediately on turnComplete (latestAi.done === true)
    if (!latestAi.done) return;

    lastFetchedTurnKeyRef.current = turnKey;
    setViTranslation('');
    setAssistSuggestions([]);
    setAssistError(null);
    setWordUpgrade(null);
    setAssistLoading(true);

    const ctrl = new AbortController();
    let active = true;

    fetchCallAssist({
      aiMessage: cleanAiText,
      userLastMessage: latestUserText,
      role,
      supportLevel,
      interests,
      provider: translationProvider,
      fallbackProviders,
      signal: ctrl.signal,
    })
      .then((res) => {
        if (!active) return;
        if (res.source === 'error') {
          setAssistError(res.error || 'Không thể tải dịch & gợi ý cho câu này.');
          setViTranslation('');
          setAssistSuggestions([]);
          return;
        }
        setAssistError(null);
        setViTranslation(res.viTranslation);
        setAssistSuggestions(res.suggestions);
        if (res.vocabToUse.length > 0) {
          setAssistVocab(res.vocabToUse);
        }
        if (res.wordUpgrade) {
          setWordUpgrade(res.wordUpgrade);
          setDismissedUpgradeKey(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setAssistError('Mất kết nối khi tải dịch & gợi ý.');
      })
      .finally(() => {
        if (active) setAssistLoading(false);
      });

    return () => {
      active = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    waitingForNewAiTurn,
    latestAi?.id,
    latestAi?.done,
    role,
    supportLevel,
    interestsKey,
    translationProvider,
    assistRetryNonce,
  ]);

  // Tap-to-Define handler
  const handleTapWord = useCallback(
    (word: string, sentence: string) => {
      const lower = word.toLowerCase();
      // Instant match if word is already in activeTargetWords
      const existingTarget = activeTargetWords.find(
        (w) => w.word.toLowerCase() === lower || w.word.toLowerCase().includes(lower),
      );
      if (existingTarget) {
        setTappedWord({
          word: existingTarget.word,
          sentence,
          loading: false,
          result: {
            word: existingTarget.word,
            phonetic: existingTarget.phonetic,
            viMeaning: existingTarget.viMeaning,
            level: existingTarget.level,
            example: existingTarget.example,
            source: 'cache',
          },
        });
        return;
      }

      setTappedWord({ word, sentence, loading: true, result: null });
      void lookupWordInContext({
        word,
        sentence,
        provider: translationProvider,
        fallbackProviders,
      }).then((res) => {
        setTappedWord((curr) =>
          curr && curr.word.toLowerCase() === word.toLowerCase()
            ? { ...curr, loading: false, result: res }
            : curr,
        );
      });
    },
    [activeTargetWords, translationProvider, fallbackProviders],
  );

  // Auto-hide inline grammar feedback log after 8 seconds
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

  const upgradeKey = wordUpgrade ? `${wordUpgrade.original}|${wordUpgrade.better}` : null;
  const activeWordUpgrade =
    wordUpgrade && upgradeKey !== dismissedUpgradeKey ? wordUpgrade : null;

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
  const visibleWarning = error || audioWarning || notice;
  const displayedAiText = waitingForNewAiTurn ? '' : latestAi?.text || '';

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
    if (!displayedAiText) return;
    unlockAudioSync();
    setAudioWarning(null);
    speakEnglishTTS(displayedAiText, {
      rate: 0.95,
      onError: (msg) => setAudioWarning(msg),
    });
  };

  const handleSaveWord = (
    word: string,
    phonetic: string | undefined,
    definition: string,
    contextSentence: string,
  ) => {
    if (!word.trim()) return;
    onSaveVocabCard({
      word: word.trim(),
      phonetic: phonetic || '',
      definition: definition || 'Từ vựng đã lưu trong cuộc gọi',
      contextSentence: contextSentence || displayedAiText || word,
    });
  };

  return (
    <div
      onPointerDown={() => unlockAudioSync()}
      className="fixed inset-0 z-50 bg-[#F8FAFF] dark:bg-[#0B0D14] text-[#0F172A] dark:text-[#F8FAFC] flex justify-center overflow-hidden"
    >
      <div className="relative w-full max-w-md h-[100dvh] flex flex-col justify-between overflow-hidden">
        {/* ZONE 1: COMPACT TOP BAR (ZERO BLUR, ISOLATED TIMER & GOAL) */}
        <header
          className="relative z-10 flex items-center justify-between gap-2 px-3.5 pb-2 bg-[#F8FAFF] dark:bg-[#0B0D14] border-b border-slate-200/70 dark:border-slate-800 shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <TutorAvatar3D name={tutorName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                {tutorName}
              </p>
              <CallTimer
                active={isOpen && phase === 'connected'}
                phase={phase}
                sessionSecondsRef={sessionSecondsRef}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ActiveGoalPill
              active={isOpen && phase === 'connected'}
              isAssessment={isAssessment}
              todayActiveMinutes={todayActiveMinutes}
              dailyGoalMinutes={dailyGoalMinutes}
              sessionSpokenSecondsRef={sessionSpokenSecondsRef}
            />

            <button
              type="button"
              onClick={() => setShowAudioPopup((v) => !v)}
              aria-label="Chỉnh âm lượng AI và loa ngoài"
              title="Âm lượng AI & Loa ngoài"
              className={`w-9 h-9 rounded-full flex items-center justify-center border active:scale-95 ${
                showAudioPopup
                  ? 'bg-brand text-white border-brand'
                  : audioBoost.speakerphonePriority
                    ? 'bg-brand-soft text-brand border-brand/30'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-white border-slate-200 dark:border-slate-700'
              }`}
            >
              <Volume2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onEndCall}
              aria-label="Kết thúc cuộc gọi"
              className="w-9 h-9 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm active:scale-95"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* QUICK AUDIO BOOST & SPEAKERPHONE POPUP (SOLID SURFACE, ZERO BACKDROP BLUR) */}
        {showAudioPopup && (
          <div className="relative z-30 px-3.5 pt-2 shrink-0">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-lg space-y-3">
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
                    className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center"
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

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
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
          <div className="relative z-20 px-3.5 pt-1.5 shrink-0">
            <div
              className={`rounded-2xl px-3 py-2 text-[11px] font-medium flex items-center gap-2 border ${
                error || audioWarning
                  ? 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                  : 'bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-100'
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

        {/* ZONE 2: CLEAN SUBTITLE, TARGET WORDS & WORD UPGRADE STAGE */}
        <main
          ref={subtitleScrollRef}
          className="relative z-10 flex-1 flex flex-col justify-start px-3.5 pt-2.5 pb-2 overflow-y-auto space-y-2.5"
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
              {/* STATUS BAR + AUDIO LEVEL BAR + CEFR SWITCHER */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
                    statusLine.tone === 'ai'
                      ? 'bg-indigo-50 dark:bg-indigo-950 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-200'
                      : statusLine.tone === 'user'
                        ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200'
                        : statusLine.tone === 'processing'
                          ? 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-200'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <AudioLevelBar
                    active={isTalking || (isListening && !isMuted && !isPaused)}
                    tone={isTalking ? 'ai' : isListening && !isMuted && !isPaused ? 'user' : 'idle'}
                    volumeRef={isTalking ? aiVolumeRef : micVolumeRef}
                  />
                  <span className="truncate">{statusLine.text}</span>
                </div>

                {/* Compact CEFR support level switcher */}
                <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 rounded-full p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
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
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        supportLevel === lvl.id
                          ? 'bg-brand text-white'
                          : 'text-slate-500 dark:text-slate-300'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* CURRENT AI SENTENCE ONLY (20-22px, TAP ANY WORD TO DEFINE) */}
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
                {displayedAiText ? (
                  <InteractiveWordText
                    text={displayedAiText}
                    onTapWord={handleTapWord}
                    className="text-[20px] sm:text-[22px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] tracking-[-0.01em] break-words"
                  />
                ) : (
                  <p className="text-[20px] sm:text-[22px] font-semibold text-slate-400 dark:text-slate-500 leading-[1.45]">
                    {isProcessing
                      ? `${tutorName} đang trả lời...`
                      : `Hi! I'm ${tutorName}, ready whenever you are.`}
                  </p>
                )}

                {displayedAiText && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleReplayAi}
                      aria-label="Nghe lại câu của AI"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-brand-soft hover:text-brand text-slate-600 dark:text-slate-200 text-xs font-bold active:scale-95"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-brand" />
                      <span>Nghe lại</span>
                    </button>
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                      Chạm từ bất kỳ để tra nghĩa
                    </span>
                  </div>
                )}

                {/* Parallel Vietnamese translation (strictly contextual, honest error + retry) */}
                {showTranslation && displayedAiText && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 min-h-[38px] flex items-center">
                    {assistLoading ? (
                      <div className="w-full flex items-center gap-2 text-xs font-medium text-slate-400 dark:text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
                        <span>Đang dịch & tạo gợi ý cho câu hỏi này...</span>
                      </div>
                    ) : assistError ? (
                      <div className="w-full flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-300">
                        <span className="leading-snug">{assistError}</span>
                        <button
                          type="button"
                          onClick={() => setAssistRetryNonce((n) => n + 1)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-800 text-[11px] font-extrabold shrink-0"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Thử tải lại</span>
                        </button>
                      </div>
                    ) : viTranslation ? (
                      <p className="text-[15px] font-medium text-[#475569] dark:text-[#CBD5E1] leading-[1.45]">
                        {viTranslation}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              {/* TARGET WORDS BAR (LEARN BY ACTUALLY SPEAKING) */}
              {activeTargetWords.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {pinnedTargetWords.length > 0
                        ? `Từ vựng mục tiêu (${pinnedTargetWords.filter((w) => spokenTargetIds.has(w.id)).length}/${pinnedTargetWords.length})`
                        : 'Từ vựng nên dùng trong câu trả lời'}
                    </span>
                    {allPinnedCompleted && (
                      <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                        Hoàn thành ✓
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activeTargetWords.map((item) => {
                      const hit = spokenTargetIds.has(item.id);
                      const isSelected = selectedTargetChip?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setSelectedTargetChip(isSelected ? null : item)
                          }
                          className={`px-2.5 py-1 rounded-full border text-xs font-extrabold flex items-center gap-1 active:scale-95 ${
                            hit
                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                              : isSelected
                                ? 'bg-brand text-white border-brand'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {hit && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          <span>{item.word}</span>
                          <span
                            className={`text-[10px] font-bold ${
                              hit || isSelected
                                ? 'text-white/85'
                                : 'text-brand dark:text-blue-400'
                            }`}
                          >
                            ({item.level})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* All 4/4 VocabularyMode celebration banner */}
                  {allPinnedCompleted && (
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-700 px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-200">
                      <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Tuyệt vời! Bạn đã nói trúng đủ {pinnedTargetWords.length}/{pinnedTargetWords.length} từ mục tiêu!</span>
                    </div>
                  )}

                  {/* Selected Target Word quick meaning card */}
                  {selectedTargetChip && (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-brand/40 p-3 shadow-sm space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {selectedTargetChip.word}
                          </span>
                          {selectedTargetChip.phonetic && (
                            <span className="text-xs font-medium text-brand truncate">
                              {selectedTargetChip.phonetic}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              unlockAudioSync();
                              speakEnglishTTS(selectedTargetChip.word, { rate: 0.9 });
                            }}
                            aria-label="Nghe phát âm từ mục tiêu"
                            className="w-7 h-7 rounded-full bg-brand-soft text-brand flex items-center justify-center"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveWord(
                                selectedTargetChip.word,
                                selectedTargetChip.phonetic,
                                selectedTargetChip.viMeaning,
                                selectedTargetChip.example,
                              )
                            }
                            aria-label="Lưu từ mục tiêu vào Sổ từ"
                            className={`px-2 h-7 rounded-full text-[11px] font-extrabold flex items-center gap-1 ${
                              savedWordSet.has(selectedTargetChip.word.toLowerCase())
                                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Star
                              className={`w-3 h-3 ${
                                savedWordSet.has(selectedTargetChip.word.toLowerCase())
                                  ? 'fill-amber-500 text-amber-500'
                                  : ''
                              }`}
                            />
                            <span>
                              {savedWordSet.has(selectedTargetChip.word.toLowerCase())
                                ? 'Đã lưu'
                                : 'Lưu'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedTargetChip(null)}
                            aria-label="Đóng thẻ từ"
                            className="w-6 h-6 rounded-full text-slate-400 flex items-center justify-center"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {selectedTargetChip.viMeaning}
                      </p>
                      {selectedTargetChip.example && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          “{selectedTargetChip.example}”
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAP-TO-DEFINE POPOVER CARD */}
              {tappedWord && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-brand p-3.5 shadow-md space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                        {tappedWord.result?.word || tappedWord.word}
                      </span>
                      {tappedWord.result?.phonetic && (
                        <span className="text-xs font-semibold text-brand truncate">
                          {tappedWord.result.phonetic}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTappedWord(null)}
                      aria-label="Đóng tra từ"
                      className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {tappedWord.loading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
                      <span>Đang tra nghĩa theo ngữ cảnh...</span>
                    </div>
                  ) : tappedWord.result?.source === 'error' ? (
                    <p className="text-xs text-rose-600 dark:text-rose-300">
                      {tappedWord.result.error || 'Không tra được nghĩa lúc này.'}
                    </p>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-snug">
                        {tappedWord.result?.viMeaning}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            unlockAudioSync();
                            speakEnglishTTS(tappedWord.result?.word || tappedWord.word, { rate: 0.9 });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-soft text-brand text-xs font-extrabold active:scale-95"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Nghe phát âm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveWord(
                              tappedWord.result?.word || tappedWord.word,
                              tappedWord.result?.phonetic,
                              tappedWord.result?.viMeaning || '',
                              tappedWord.sentence,
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold active:scale-95 ${
                            savedWordSet.has(
                              (tappedWord.result?.word || tappedWord.word).toLowerCase(),
                            )
                              ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                              : 'bg-brand text-white'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              savedWordSet.has(
                                (tappedWord.result?.word || tappedWord.word).toLowerCase(),
                              )
                                ? 'fill-amber-500 text-amber-500'
                                : ''
                            }`}
                          />
                          <span>
                            {savedWordSet.has(
                              (tappedWord.result?.word || tappedWord.word).toLowerCase(),
                            )
                              ? 'Đã lưu vào Sổ từ'
                              : 'Lưu vào Sổ từ'}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* SIMPLE WORDS UPGRADE CARD (AFTER USER SPEAKS) */}
              {activeWordUpgrade && (
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Nâng cấp từ vựng
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveWord(
                            activeWordUpgrade.better,
                            '',
                            activeWordUpgrade.viExplain || `Chuẩn hơn "${activeWordUpgrade.original}"`,
                            latestUserText || activeWordUpgrade.better,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-200"
                      >
                        <Star
                          className={`w-3 h-3 ${
                            savedWordSet.has(activeWordUpgrade.better.toLowerCase())
                              ? 'fill-amber-500 text-amber-500'
                              : ''
                          }`}
                        />
                        <span>
                          {savedWordSet.has(activeWordUpgrade.better.toLowerCase())
                            ? 'Đã lưu'
                            : 'Lưu từ'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDismissedUpgradeKey(upgradeKey)}
                        aria-label="Đóng thẻ nâng cấp từ"
                        className="w-5 h-5 rounded-full text-slate-400 flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    Bạn nói:{' '}
                    <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">
                      “{activeWordUpgrade.original}”
                    </span>{' '}
                    → Chuẩn hơn:{' '}
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                      “{activeWordUpgrade.better}”
                    </span>
                  </p>
                  {activeWordUpgrade.viExplain && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {activeWordUpgrade.viExplain}
                    </p>
                  )}
                </div>
              )}

              {/* USER TRANSCRIPT (CLEAR ECHO) */}
              {latestUserText && (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-0.5">
                    Bạn vừa nói
                  </p>
                  <p className="text-[15px] font-medium text-slate-800 dark:text-emerald-50 leading-[1.4] break-words">
                    “{latestUserText}”
                  </p>
                </div>
              )}

              {/* QUICK INLINE GRAMMAR CORRECTION FROM LIVE TOOL */}
              {activeCorrection && (
                <div
                  onClick={() => setDismissedCorrectionId(activeCorrection.id)}
                  className="cursor-pointer rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 space-y-1 shadow-sm"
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

        {/* ZONE 3: CONTEXTUAL SUGGESTION STRIP & VIETNAMESE BRIDGE (NO TRUNCATION) */}
        {phase !== 'connecting' && (
          <section className="relative z-10 px-3.5 pb-2 pt-1 shrink-0 bg-[#F8FAFF] dark:bg-[#0B0D14]">
            <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(assistLoading || assistSuggestions.length > 0 || assistError) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSuggestionsExpanded((v) => !v);
                      setHesitationNudge(false);
                    }}
                    aria-expanded={suggestionsExpanded}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-extrabold active:scale-95 ${
                      hesitationNudge
                        ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm'
                        : 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {assistLoading
                        ? 'Đang tạo gợi ý...'
                        : hesitationNudge
                          ? `Bí ý? Xem gợi ý (${assistSuggestions.length})`
                          : `Gợi ý trả lời (${assistSuggestions.length})`}
                    </span>
                    {suggestionsExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {!isAssessment && (
                  <button
                    type="button"
                    onClick={() => setBridgeOpen((v) => !v)}
                    aria-expanded={bridgeOpen}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-extrabold active:scale-95 ${
                      bridgeOpen
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                    }`}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Nói tiếng Việt</span>
                  </button>
                )}
              </div>

              {assistError && (
                <button
                  type="button"
                  onClick={() => setAssistRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Thử tải lại</span>
                </button>
              )}
            </div>

            {/* CODE-SWITCHING BRIDGE PANEL (VI -> NATURAL EN) */}
            {bridgeOpen && !isAssessment && (
              <div className="mb-2 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 p-2.5 space-y-2 shadow-sm">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmitBridge();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={bridgeInput}
                    onChange={(e) => setBridgeInput(e.target.value)}
                    placeholder="Gõ hoặc bấm mic nói ý tiếng Việt..."
                    className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={handleVoiceInputVietnamese}
                    aria-label="Nói tiếng Việt bằng micro"
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border active:scale-95 ${
                      bridgeListeningVi
                        ? 'bg-rose-500 text-white border-rose-500'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                  <button
                    type="submit"
                    disabled={bridgeLoading || !bridgeInput.trim()}
                    aria-label="Chuyển sang tiếng Anh"
                    className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 disabled:opacity-50 active:scale-95"
                  >
                    {bridgeLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                  </button>
                </form>

                {bridgeResult && bridgeResult.source === 'error' && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {bridgeResult.error}
                  </p>
                )}

                {bridgeResult && bridgeResult.source === 'api' && (
                  <div className="space-y-1.5">
                    {[
                      { label: 'Dễ nói', text: bridgeResult.natural },
                      { label: 'Tự nhiên / Native', text: bridgeResult.polished },
                    ]
                      .filter((item, i, arr) => item.text && (i === 0 || item.text !== arr[0].text))
                      .map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900 px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                              {item.label}
                            </span>
                            <p className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug break-words">
                              {item.text}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              unlockAudioSync();
                              speakEnglishTTS(item.text, { rate: 0.92 });
                            }}
                            aria-label="Nghe câu tiếng Anh mẫu"
                            className="w-7 h-7 rounded-full bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 flex items-center justify-center shrink-0 active:scale-95"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    {bridgeResult.keyPhrase && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Cụm từ đắt:{' '}
                        <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                          {bridgeResult.keyPhrase}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {suggestionsExpanded && (
              <div className="space-y-1.5 max-h-[196px] overflow-y-auto pr-0.5">
                {assistLoading ? (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2 text-xs font-medium text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
                    <span>Đang dịch & tạo gợi ý cho câu hỏi này...</span>
                  </div>
                ) : assistError ? (
                  <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
                    <span>{assistError}</span>
                    <button
                      type="button"
                      onClick={() => setAssistRetryNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1 font-extrabold underline shrink-0"
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>Thử lại</span>
                    </button>
                  </div>
                ) : (
                  assistSuggestions.slice(0, 2).map((card, idx) => (
                    <div
                      key={`${idx}-${card.en.slice(0, 20)}`}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <InteractiveWordText
                          text={card.en}
                          onTapWord={handleTapWord}
                          className="flex-1 text-[13.5px] font-bold text-slate-900 dark:text-white leading-snug break-words"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            unlockAudioSync();
                            speakEnglishTTS(card.en, { rate: 0.92 });
                          }}
                          aria-label="Nghe mẫu câu gợi ý"
                          className="w-7 h-7 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0 active:scale-95"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {card.vi && (
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-300 leading-snug mt-0.5 break-words">
                          {card.vi}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}

        {/* ZONE 4: THUMB-FRIENDLY BOTTOM CONTROL DOCK (SOLID SURFACE, ZERO BACKDROP BLUR) */}
        <footer
          className="relative z-10 px-3.5 pt-2 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0"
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
                className={`min-h-[40px] px-2.5 sm:px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 active:scale-95 ${
                  showTranslation
                    ? 'bg-brand text-white border-brand'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Dịch VI</span>
              </button>
            </div>

            {/* CENTER: LARGE PRIMARY MIC BUTTON (68x68px) */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                disabled={primaryMic.disabled}
                onClick={handlePrimaryMicClick}
                aria-label={primaryMic.ariaLabel}
                className={`relative z-10 w-[68px] h-[68px] rounded-full flex items-center justify-center text-white shadow-md active:scale-95 disabled:opacity-60 ${
                  primaryMic.tone === 'interrupt'
                    ? 'bg-orange-500 ring-4 ring-orange-200 dark:ring-orange-900'
                    : primaryMic.tone === 'listening'
                      ? 'bg-emerald-500 ring-4 ring-emerald-200 dark:ring-emerald-900'
                      : primaryMic.tone === 'processing'
                        ? 'bg-slate-400 dark:bg-slate-600 shadow-none'
                        : 'bg-brand ring-4 ring-blue-200 dark:ring-blue-900'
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
                className="inline-flex flex-col sm:flex-row rounded-2xl sm:rounded-full bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={controlMode === 'auto'}
                  onClick={() => onChangeControlMode('auto')}
                  className={`px-2.5 py-1 rounded-xl sm:rounded-full text-[11px] font-extrabold whitespace-nowrap ${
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
                  className={`px-2.5 py-1 rounded-xl sm:rounded-full text-[11px] font-extrabold whitespace-nowrap ${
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
});
