import { useState, useRef, useEffect, useCallback } from 'react';
import { GeminiLiveClient } from '../services/gemini-live-client';
import { OpenAIRealtimeClient } from '../services/openai-realtime-client';
import { BrowserChatVoiceClient } from '../services/browser-chat-voice-client';
import { AudioRecorder } from '../audio/audio-recorder';
import { AudioPlayer } from '../audio/audio-player';
import { generateSessionReport, heuristicBand } from '../services/session-report';
import {
  buildActiveRecallDirective,
  recordSessionToMemoryLocal,
  synthesizeSessionMemoryWithAI,
} from '../services/learner-memory';
import { VoiceClient, VoiceClientCallbacks, RolePromptOptions } from '../services/voice-client';
import { findProvider, activeKey, rotateKey } from '../services/providers';
import { t, getLang } from '../i18n/store';
import { ProviderError, ProviderErrorKind, isRotatable, shouldRotateOnReconnect } from '../services/errors';
import { mergeTranscript } from '../utils/transcript';
import { unlockAudioSync, stopEnglishTTS } from '../utils/audio-unlock';
import { AudioBoostSettings, DEFAULT_AI_GAIN, clampAudioGain } from '../utils/audio-boost';
import {
  SpeakingControlMode,
  loadSpeakingControlMode,
  saveSpeakingControlMode,
  shouldAutoOpenMicAfterAi,
} from '../utils/call-controls';
import { useWakeLock } from './useWakeLock';
import {
  CoachRole,
  VoiceName,
  VocabCard,
  FeedbackLog,
  InterviewConfig,
  SessionStats,
  TranscriptEntry,
  ConnectionPhase,
  ReportStatus,
  SessionReport,
  SessionHistoryEntry,
  Provider,
  ProviderSettings,
} from '../types';

export const VOCAB_STORAGE_KEY = 'speakai_vocab';
export const HISTORY_STORAGE_KEY = 'speakai_history';
const MAX_HISTORY_ITEMS = 50;
const CONNECT_TIMEOUT_MS = 25000;

function loadPersistedVocab(): VocabCard[] {
  try {
    const raw = localStorage.getItem(VOCAB_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPersistedHistory(): SessionHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getTagsForRole(role: CoachRole): string[] {
  if (role === 'job_interview') return ['interview'];
  if (role === 'workplace_comm') return ['workplace'];
  if (role === 'ielts_examiner') return ['ielts'];
  return [];
}

function buildFallbackReport(band: number, role?: CoachRole): SessionReport {
  const isVi = getLang() === 'vi';
  const base: SessionReport = {
    overallBand: band,
    criteria: [
      {
        key: 'fluency',
        label: 'Fluency & Coherence',
        band,
        comment: isVi ? 'Ước lượng nhanh từ thời lượng và số lượt nói.' : 'Estimated from session duration and turns.',
      },
      {
        key: 'lexical',
        label: 'Lexical Resource',
        band,
        comment: isVi ? 'Ước lượng nhanh từ vốn từ vựng ghi nhận được.' : 'Estimated from captured vocabulary.',
      },
      {
        key: 'grammar',
        label: 'Grammatical Range & Accuracy',
        band,
        comment: isVi ? 'Ước lượng nhanh từ số lỗi ngữ pháp ghi nhận.' : 'Estimated from logged corrections.',
      },
      {
        key: 'pronunciation',
        label: 'Pronunciation',
        band,
        comment: isVi ? 'Ước lượng tham khảo từ bản ghi văn bản.' : 'Heuristic estimate from transcript.',
      },
    ],
    strengths: [
      isVi
        ? 'Hoàn thành trọn vẹn buổi luyện nói tiếng Anh chủ động.'
        : 'Completed a live English speaking practice session.',
    ],
    improvements: [
      isVi
        ? 'Chọn Report Provider trong Cài đặt để AI chấm chi tiết từng tiêu chí.'
        : 'Configure a Report Provider in Settings for full AI criterion feedback.',
    ],
  };

  if (role === 'job_interview') {
    base.interviewEvaluation = {
      relevanceScore: 72,
      relevanceComment: isVi
        ? 'Đã bám sát chủ đề phỏng vấn cơ bản; nên đi thẳng vào trọng tâm câu hỏi trong 10 giây đầu.'
        : 'Addressed the core interview topic; lead with the direct answer in the first 10 seconds.',
      starScore: 65,
      starComment: isVi
        ? 'Cần bổ sung rõ phần Hành động cá nhân (Action) và Kết quả đo lường được (Result).'
        : 'Strengthen the Action and measurable Result steps of STAR.',
      domainVocabGood: ['collaborate', 'deadline', 'project', 'results'],
      domainVocabMissing: ['take ownership', 'measurable impact', 'stakeholders', 'trade-off'],
      sampleAnswerNatural:
        'In my previous role, we faced a tight deadline on a key deliverable. I broke the work into smaller priorities, aligned daily with the team, and we delivered on time with positive feedback.',
      sampleAnswerAdvanced:
        'When our team encountered an unexpected scope shift two weeks before launch, I took ownership of re-prioritizing the roadmap and aligning stakeholders on clear trade-offs. As a measurable result, we launched on schedule and reduced rework by 25%.',
    };
  }

  return base;
}

function inputRateFor(provider: Provider): number {
  return provider.kind === 'gemini-live' ? 16000 : 24000;
}

function createVoiceClient(
  provider: Provider,
  apiKey: string,
  role: CoachRole,
  voice: VoiceName,
  callbacks: VoiceClientCallbacks,
  topicPrompt?: string,
  textOnly = false,
  initialUserMessage?: string,
  promptOptions?: RolePromptOptions,
): VoiceClient {
  if (textOnly) {
    const chatProvider: Provider =
      provider.kind === 'gemini-live'
        ? {
            ...provider,
            kind: 'openai-chat',
            baseUrl: provider.baseUrl || 'https://generativelanguage.googleapis.com',
            model: provider.reportModel || 'gemini-3.5-flash-lite',
          }
        : provider.kind === 'openai-realtime'
          ? {
              ...provider,
              kind: 'openai-chat',
              baseUrl: provider.baseUrl || 'https://api.openai.com/v1',
              model: provider.reportModel || 'gpt-4o-mini',
            }
          : provider;
    return new BrowserChatVoiceClient(
      callbacks,
      chatProvider,
      apiKey,
      role,
      voice,
      topicPrompt,
      true,
      initialUserMessage,
      promptOptions,
    );
  }
  if (provider.kind === 'openai-realtime') {
    return new OpenAIRealtimeClient(callbacks, provider, apiKey, role, voice, topicPrompt);
  }
  if (provider.kind === 'openai-chat') {
    return new BrowserChatVoiceClient(
      callbacks,
      provider,
      apiKey,
      role,
      voice,
      topicPrompt,
      false,
      initialUserMessage,
      promptOptions,
    );
  }
  return new GeminiLiveClient(callbacks, provider, apiKey, role, voice, topicPrompt, promptOptions);
}

export type CallMode = 'practice' | 'assessment';

export interface AssessmentSessionPayload {
  transcript: TranscriptEntry[];
  spokenSeconds: number;
  durationSeconds: number;
}

export interface StartSessionOptions {
  vietnameseHints?: boolean;
  speechSpeed?: number;
  interviewConfig?: InterviewConfig;
  callMode?: CallMode;
  onAssessmentEnd?: (payload: AssessmentSessionPayload) => void;
}

export function useGeminiLive(
  settings: ProviderSettings,
  onSettingsChange: (next: ProviderSettings) => void,
  audioBoost?: AudioBoostSettings,
) {
  const [phase, setPhase] = useState<ConnectionPhase>('idle');
  const [sessionMode, setSessionMode] = useState<'voice' | 'text'>('voice');
  const [callMode, setCallMode] = useState<CallMode>('practice');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isTalking, setIsTalking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isHandsFreeMode, setIsHandsFreeMode] = useState(false);
  const [controlMode, setControlModeState] = useState<SpeakingControlMode>(loadSpeakingControlMode);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [vocabCards, setVocabCards] = useState<VocabCard[]>(loadPersistedVocab);
  const [historyEntries, setHistoryEntries] = useState<SessionHistoryEntry[]>(loadPersistedHistory);
  const [sessionVocabCount, setSessionVocabCount] = useState(0);
  const [feedbackLogs, setFeedbackLogs] = useState<FeedbackLog[]>([]);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [sessionSpokenSeconds, setSessionSpokenSeconds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [report, setReport] = useState<SessionReport | null>(null);
  const [reportStatus, setReportStatus] = useState<ReportStatus>('idle');

  const clientRef = useRef<VoiceClient | null>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const timerRef = useRef<number | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const attemptTimerRef = useRef<number | null>(null);
  const micResumeTimerRef = useRef<number | null>(null);
  const transcriptFlushTimerRef = useRef<number | null>(null);
  const aiVolumeGainRef = useRef<number>(clampAudioGain(audioBoost?.aiVolumeGain ?? DEFAULT_AI_GAIN));
  const speakerphonePriorityRef = useRef<boolean>(Boolean(audioBoost?.speakerphonePriority));
  const controlModeRef = useRef<SpeakingControlMode>(controlMode);
  const sessionActiveRef = useRef(false);
  const isPausedRef = useRef(false);
  const captureStartedRef = useRef(false);
  const sessionModeRef = useRef<'voice' | 'text'>('voice');
  const pendingTextRef = useRef<string | null>(null);
  const secondsRef = useRef(0);
  const spokenSecondsRef = useRef(0);
  const isTalkingRef = useRef(false);
  const isListeningRef = useRef(false);
  const isMutedRef = useRef(false);
  const micVolumeRef = useRef(0);
  const aiVolumeRef = useRef(0);
  const callModeRef = useRef<CallMode>('practice');
  const onAssessmentEndRef = useRef<((payload: AssessmentSessionPayload) => void) | null>(null);
  const sessionVocabCountRef = useRef(0);
  const sessionVocabCardsRef = useRef<VocabCard[]>([]);
  const activeRoleRef = useRef<CoachRole>('job_interview');
  const activeTopicTitleRef = useRef<string | undefined>(undefined);
  const activeInterviewConfigRef = useRef<InterviewConfig | undefined>(undefined);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const feedbackLogsRef = useRef<FeedbackLog[]>([]);
  const reportProviderRef = useRef<Provider | null>(null);
  const reconnectCountRef = useRef(0);
  const sessionSeqRef = useRef(0);
  const attemptSeqRef = useRef(0);
  const settingsRef = useRef(settings);

  // Keep Android screen awake while connected in voice mode and not paused
  const { isLocked: isWakeLockActive } = useWakeLock(
    phase === 'connected' && sessionMode === 'voice' && !isPaused,
  );

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const nextGain = clampAudioGain(audioBoost?.aiVolumeGain ?? DEFAULT_AI_GAIN);
    aiVolumeGainRef.current = nextGain;
    playerRef.current?.setGain(nextGain);
  }, [audioBoost?.aiVolumeGain]);

  useEffect(() => {
    const nextPriority = Boolean(audioBoost?.speakerphonePriority);
    speakerphonePriorityRef.current = nextPriority;
    if (!nextPriority && sessionActiveRef.current && !isPausedRef.current && !isMutedRef.current) {
      if (micResumeTimerRef.current !== null) {
        clearTimeout(micResumeTimerRef.current);
        micResumeTimerRef.current = null;
      }
      if (recorderRef.current?.isMicSuspended()) {
        void recorderRef.current.resumeMic();
      }
    }
  }, [audioBoost?.speakerphonePriority]);

  useEffect(() => {
    feedbackLogsRef.current = feedbackLogs;
  }, [feedbackLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(VOCAB_STORAGE_KEY, JSON.stringify(vocabCards));
    } catch {
      // storage unavailable
    }
  }, [vocabCards]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyEntries));
    } catch {
      // ignore storage errors
    }
  }, [historyEntries]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const clearConnectTimers = () => {
    if (connectTimerRef.current !== null) {
      clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    if (attemptTimerRef.current !== null) {
      clearTimeout(attemptTimerRef.current);
      attemptTimerRef.current = null;
    }
  };

  const clearMicResumeTimer = () => {
    if (micResumeTimerRef.current !== null) {
      clearTimeout(micResumeTimerRef.current);
      micResumeTimerRef.current = null;
    }
  };

  const clearTranscriptFlushTimer = () => {
    if (transcriptFlushTimerRef.current !== null) {
      clearTimeout(transcriptFlushTimerRef.current);
      transcriptFlushTimerRef.current = null;
    }
  };

  const flushTranscriptThrottled = useCallback((immediate: boolean) => {
    if (immediate) {
      clearTranscriptFlushTimer();
      setTranscript(transcriptRef.current);
      return;
    }
    if (transcriptFlushTimerRef.current !== null) return;
    transcriptFlushTimerRef.current = window.setTimeout(() => {
      transcriptFlushTimerRef.current = null;
      setTranscript(transcriptRef.current);
    }, 110);
  }, []);

  const setTalkingDiscrete = useCallback((next: boolean) => {
    if (isTalkingRef.current === next) return;
    isTalkingRef.current = next;
    setIsTalking(next);
  }, []);

  const setListeningDiscrete = useCallback((next: boolean) => {
    if (isListeningRef.current === next) return;
    isListeningRef.current = next;
    setIsListening(next);
  }, []);

  const teardownRefs = useCallback(() => {
    clearTimer();
    clearConnectTimers();
    clearMicResumeTimer();
    clearTranscriptFlushTimer();
    stopEnglishTTS();
    recorderRef.current?.stop();
    playerRef.current?.close();
    clientRef.current?.disconnect();
    recorderRef.current = null;
    playerRef.current = null;
    clientRef.current = null;
    captureStartedRef.current = false;
    isPausedRef.current = false;
  }, []);

  // Auto-pause mic & stop playback cleanly if user switches apps or hides tab on Android
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && sessionActiveRef.current && sessionModeRef.current === 'voice') {
        if (!isPausedRef.current) {
          isPausedRef.current = true;
          setIsPaused(true);
          recorderRef.current?.setMuted(true);
          clientRef.current?.setMuted?.(true);
          playerRef.current?.stopAll();
          micVolumeRef.current = 0;
          aiVolumeRef.current = 0;
          setTalkingDiscrete(false);
          setListeningDiscrete(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const persistProviderKey = useCallback(
    (updated: Provider) => {
      const current = settingsRef.current;
      onSettingsChange({
        ...current,
        providers: current.providers.map((p) => (p.id === updated.id ? updated : p)),
      });
      settingsRef.current = {
        ...current,
        providers: current.providers.map((p) => (p.id === updated.id ? updated : p)),
      };
    },
    [onSettingsChange],
  );

  const recordHistoryItem = useCallback(
    (
      durationSeconds: number,
      wordsRecordedCount: number,
      correctionsCount: number,
      reportObj: SessionReport,
      status: 'ready' | 'failed',
      sessionTranscript: TranscriptEntry[],
      sessionFeedback: FeedbackLog[],
      sessionVocab: VocabCard[],
    ) => {
      const entry: SessionHistoryEntry = {
        id: Math.random().toString(36).slice(2, 10),
        dateIso: new Date().toISOString(),
        role: activeRoleRef.current,
        topicTitle: activeTopicTitleRef.current,
        durationSeconds,
        wordsRecordedCount,
        correctionsCount,
        overallBand: reportObj.overallBand,
        reportStatus: status,
        report: reportObj,
        transcript: sessionTranscript.slice(-60),
        feedbackLogs: sessionFeedback.slice(0, 40),
        vocabCards: sessionVocab.slice(0, 30),
      };
      setHistoryEntries((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
    },
    [],
  );

  const finalizeSessionAssessment = useCallback(() => {
    const seconds = secondsRef.current;
    const vocabCount = sessionVocabCountRef.current;
    const entries = transcriptRef.current;
    const corrections = feedbackLogsRef.current;
    const sessionVocab = sessionVocabCardsRef.current;
    const reportProvider = reportProviderRef.current;
    const activeRole = activeRoleRef.current;

    const fallbackBand = Math.round(heuristicBand(corrections.length, vocabCount) * 2) / 2;
    const fallbackReport = buildFallbackReport(fallbackBand, activeRole);

    setShowSummary(true);

    if (entries.length === 0 || !reportProvider) {
      setReport(fallbackReport);
      setReportStatus('failed');
      if (seconds > 0 || entries.length > 0 || corrections.length > 0 || vocabCount > 0) {
        recordHistoryItem(
          seconds,
          vocabCount,
          corrections.length,
          fallbackReport,
          'failed',
          entries,
          corrections,
          sessionVocab,
        );
        recordSessionToMemoryLocal({
          role: activeRole,
          topicTitle: activeTopicTitleRef.current,
          transcript: entries,
          feedbackLogs: corrections,
          vocabCards: sessionVocab,
          report: fallbackReport,
        });
      }
      return;
    }

    const transcriptText = entries
      .map((e) => `${e.role === 'user' ? 'Speaker' : 'Coach'}: ${e.text}`)
      .join('\n');

    // Immediate local memory update so Active-Recall works even if report API fails
    recordSessionToMemoryLocal({
      role: activeRole,
      topicTitle: activeTopicTitleRef.current,
      transcript: entries,
      feedbackLogs: corrections,
      vocabCards: sessionVocab,
      report: fallbackReport,
    });

    setReport(fallbackReport);
    setReportStatus('loading');

    const reportSessionSeq = sessionSeqRef.current;
    const fallbackProviders = settingsRef.current.providers.filter(
      (p) => p.id !== reportProvider.id && p.keys && p.keys.length > 0,
    );
    generateSessionReport(reportProvider, transcriptText, corrections, {
      role: activeRole,
      interviewConfig: activeInterviewConfigRef.current,
      lang: getLang(),
      fallbackProviders,
    })
      .then((result) => {
        if (reportSessionSeq !== sessionSeqRef.current) return;
        setReport(result.report);
        setReportStatus('ready');
        recordHistoryItem(
          seconds,
          vocabCount,
          corrections.length,
          result.report,
          'ready',
          entries,
          corrections,
          sessionVocab,
        );
        recordSessionToMemoryLocal({
          role: activeRole,
          topicTitle: activeTopicTitleRef.current,
          transcript: entries,
          feedbackLogs: corrections,
          vocabCards: sessionVocab,
          report: result.report,
        });
        // Non-blocking deep AI memory synthesis in background
        void synthesizeSessionMemoryWithAI({
          provider: reportProvider,
          fallbackProviders,
          transcript: entries,
          feedbackLogs: corrections,
        });
        if (result.usedKeyIndex !== reportProvider.keyIndex) {
          persistProviderKey({ ...reportProvider, keyIndex: result.usedKeyIndex });
        }
      })
      .catch((err) => {
        if (reportSessionSeq !== sessionSeqRef.current) return;
        console.error('Session report generation failed:', err);
        setReport(fallbackReport);
        setReportStatus('failed');
        recordHistoryItem(
          seconds,
          vocabCount,
          corrections.length,
          fallbackReport,
          'failed',
          entries,
          corrections,
          sessionVocab,
        );
      });
  }, [persistProviderKey, recordHistoryItem]);

  const abortWithError = useCallback(
    (message: string) => {
      sessionActiveRef.current = false;
      teardownRefs();
      setPhase('idle');
      setTalkingDiscrete(false);
      setListeningDiscrete(false);
      setIsHandsFreeMode(false);
      setIsProcessing(false);
      setIsPaused(false);
      setIsMuted(false);
      isMutedRef.current = false;
      micVolumeRef.current = 0;
      aiVolumeRef.current = 0;
      setError(message);
    },
    [teardownRefs, setTalkingDiscrete, setListeningDiscrete],
  );

  const setControlMode = useCallback((mode: SpeakingControlMode) => {
    controlModeRef.current = mode;
    setControlModeState(mode);
    saveSpeakingControlMode(mode);
    clientRef.current?.setControlMode?.(mode);

    if (!sessionActiveRef.current) return;
    if (mode === 'manual') {
      clearMicResumeTimer();
      if (!isTalkingRef.current && !isListeningRef.current) {
        recorderRef.current?.setMuted(true);
        clientRef.current?.setMuted?.(true);
      }
    } else if (!isPausedRef.current && !isMutedRef.current && !isTalkingRef.current) {
      recorderRef.current?.setMuted(false);
      void recorderRef.current?.resumeMic();
      clientRef.current?.setMuted?.(false);
      setListeningDiscrete(true);
    }
  }, [setListeningDiscrete]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (!isPausedRef.current) {
        recorderRef.current?.setMuted(next);
        clientRef.current?.setMuted?.(next);
        if (!next && !isTalkingRef.current) {
          void recorderRef.current?.resumeMic();
          setListeningDiscrete(true);
        } else if (next) {
          setListeningDiscrete(false);
        }
      }
      if (next) {
        micVolumeRef.current = 0;
      }
      return next;
    });
  }, [setListeningDiscrete]);

  const commitCurrentSpeech = useCallback(() => {
    clientRef.current?.commitCurrentSpeech?.();
  }, []);

  /**
   * Explicitly opens the microphone for the user to speak (used by "Chạm để nói").
   */
  const startUserTurn = useCallback(() => {
    if (!sessionActiveRef.current) return;
    unlockAudioSync();
    clearMicResumeTimer();
    if (isPausedRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
    }
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
    }
    setIsProcessing(false);
    recorderRef.current?.setMuted(false);
    void recorderRef.current?.resumeMic();
    clientRef.current?.setMuted?.(false);
    setListeningDiscrete(true);
  }, [setListeningDiscrete]);

  /**
   * Immediately stops the microphone and submits whatever the user just said (used by "Bấm để gửi").
   */
  const stopAndSendUserTurn = useCallback(() => {
    if (!sessionActiveRef.current) return;
    clearMicResumeTimer();
    clientRef.current?.commitCurrentSpeech?.();
    setListeningDiscrete(false);
    micVolumeRef.current = 0;
    if (controlModeRef.current === 'manual') {
      recorderRef.current?.setMuted(true);
      if (speakerphonePriorityRef.current) {
        recorderRef.current?.suspendMic();
      }
      clientRef.current?.setMuted?.(true);
    }
    setIsProcessing(true);
  }, [setListeningDiscrete]);

  /**
   * Immediately interrupts AI playback (Gemini Live PCM or Browser TTS) and
   * re-opens the microphone so the user can speak right away.
   */
  const interruptAiAndListen = useCallback(() => {
    if (!sessionActiveRef.current) return;
    unlockAudioSync();
    clearMicResumeTimer();
    playerRef.current?.stopAll();
    stopEnglishTTS();
    clientRef.current?.interruptSpeaking?.();

    aiVolumeRef.current = 0;
    setTalkingDiscrete(false);
    setIsProcessing(false);

    if (isPausedRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
    }
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
    }
    recorderRef.current?.setMuted(false);
    clientRef.current?.setMuted?.(false);
    void recorderRef.current?.resumeMic();
    setListeningDiscrete(true);
  }, [setTalkingDiscrete, setListeningDiscrete]);

  const togglePause = useCallback(() => {
    if (!sessionActiveRef.current) return;
    setIsPaused((prev) => {
      const next = !prev;
      isPausedRef.current = next;
      if (next) {
        recorderRef.current?.setMuted(true);
        clientRef.current?.setMuted?.(true);
        playerRef.current?.stopAll();
        micVolumeRef.current = 0;
        aiVolumeRef.current = 0;
        setTalkingDiscrete(false);
        setListeningDiscrete(false);
      } else {
        playerRef.current?.unlock().catch(() => {});
        const shouldMute = isMutedRef.current || controlModeRef.current === 'manual';
        recorderRef.current?.setMuted(shouldMute);
        clientRef.current?.setMuted?.(shouldMute);
        if (!shouldMute && !isTalkingRef.current) {
          void recorderRef.current?.resumeMic();
          setListeningDiscrete(true);
        }
      }
      return next;
    });
  }, [setTalkingDiscrete, setListeningDiscrete]);

  const addFlashcard = useCallback((card: Omit<VocabCard, 'id' | 'timestamp'>) => {
    const cleanWord = card.word.trim().toLowerCase();
    if (!cleanWord) return;
    const newCard: VocabCard = {
      ...card,
      id: Math.random().toString(36).slice(2, 9),
      timestamp: new Date().toLocaleTimeString(),
    };
    setVocabCards((prev) => {
      if (prev.some((c) => c.word.trim().toLowerCase() === cleanWord)) return prev;
      return [newCard, ...prev];
    });
    sessionVocabCardsRef.current = [
      newCard,
      ...sessionVocabCardsRef.current.filter((c) => c.word.trim().toLowerCase() !== cleanWord),
    ];
    sessionVocabCountRef.current += 1;
    setSessionVocabCount((n) => n + 1);
  }, []);

  const startSession = async (
    role: CoachRole,
    voice: VoiceName,
    topicPrompt?: string,
    topicTitle?: string,
    mode: 'voice' | 'text' = 'voice',
    options?: StartSessionOptions,
  ) => {
    if (sessionActiveRef.current) return;

    // Synchronously unlock Web Audio & SpeechSynthesis before any async work
    unlockAudioSync();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError(t('err.offline'));
      return;
    }

    const voiceProvider = findProvider(settingsRef.current, settingsRef.current.voiceProviderId);
    if (!voiceProvider || voiceProvider.keys.length === 0) {
      setError(t('err.noVoiceProvider'));
      return;
    }
    const reportProvider = findProvider(settingsRef.current, settingsRef.current.reportProviderId);

    const initialUserMessage = pendingTextRef.current;
    pendingTextRef.current = null;
    const initialTranscript = initialUserMessage
      ? mergeTranscript([], 'user', initialUserMessage, true)
      : [];

    const nextCallMode: CallMode = options?.callMode ?? 'practice';
    callModeRef.current = nextCallMode;
    onAssessmentEndRef.current = options?.onAssessmentEnd ?? null;

    setCallMode(nextCallMode);
    setError(null);
    setNotice(null);
    setReport(null);
    setReportStatus('idle');
    setIsMuted(false);
    isMutedRef.current = false;
    setIsPaused(false);
    setIsTalking(false);
    isTalkingRef.current = false;
    setIsListening(false);
    setIsHandsFreeMode(voiceProvider.kind === 'openai-chat');
    setIsProcessing(false);
    isPausedRef.current = false;
    setSessionMode(mode);
    sessionModeRef.current = mode;
    setFeedbackLogs([]);
    setTranscript(initialTranscript);
    transcriptRef.current = initialTranscript;
    setSessionSeconds(0);
    setSessionSpokenSeconds(0);
    setSessionVocabCount(0);
    sessionVocabCountRef.current = 0;
    sessionVocabCardsRef.current = [];
    secondsRef.current = 0;
    spokenSecondsRef.current = 0;
    micVolumeRef.current = 0;
    activeRoleRef.current = role;
    activeTopicTitleRef.current = topicTitle;
    activeInterviewConfigRef.current = options?.interviewConfig;
    reportProviderRef.current = reportProvider;
    sessionActiveRef.current = true;
    reconnectCountRef.current = 0;
    sessionSeqRef.current += 1;
    attemptSeqRef.current += 1;

    const memoryDirective =
      nextCallMode === 'practice' ? buildActiveRecallDirective() : '';

    const promptOptions: RolePromptOptions = {
      bilingualCorrections: getLang() === 'vi',
      vietnameseHints: !!options?.vietnameseHints,
      speechSpeed: options?.speechSpeed ?? 1.0,
      ...(memoryDirective ? { memoryDirective } : {}),
    };

    try {
      playerRef.current = new AudioPlayer(options?.speechSpeed ?? 1.0, aiVolumeGainRef.current);
      playerRef.current.onVolumeChange = (vol) => {
        aiVolumeRef.current = vol;
        const talkingNow = vol > 0.04;
        setTalkingDiscrete(talkingNow);
        if (talkingNow) setIsProcessing(false);
      };
      playerRef.current.onPlaybackStateChange = (playing) => {
        if (!sessionActiveRef.current) return;
        if (playing) {
          clearMicResumeTimer();
          setTalkingDiscrete(true);
          setListeningDiscrete(false);
          if (speakerphonePriorityRef.current && recorderRef.current) {
            recorderRef.current.suspendMic();
            clientRef.current?.setMuted?.(true);
            micVolumeRef.current = 0;
          } else if (controlModeRef.current === 'manual' && recorderRef.current) {
            recorderRef.current.setMuted(true);
            micVolumeRef.current = 0;
          }
        } else {
          aiVolumeRef.current = 0;
          setTalkingDiscrete(false);
          const autoOpen = shouldAutoOpenMicAfterAi(
            controlModeRef.current,
            isPausedRef.current,
            isMutedRef.current,
          );
          if (!autoOpen) {
            recorderRef.current?.setMuted(true);
            if (speakerphonePriorityRef.current) {
              recorderRef.current?.suspendMic();
            }
            setListeningDiscrete(false);
            return;
          }
          if (speakerphonePriorityRef.current && recorderRef.current) {
            clearMicResumeTimer();
            micResumeTimerRef.current = window.setTimeout(() => {
              micResumeTimerRef.current = null;
              if (
                sessionActiveRef.current &&
                shouldAutoOpenMicAfterAi(controlModeRef.current, isPausedRef.current, isMutedRef.current) &&
                !playerRef.current?.isPlaying()
              ) {
                recorderRef.current?.setMuted(false);
                void recorderRef.current?.resumeMic();
                setListeningDiscrete(true);
              }
            }, 280);
          } else if (recorderRef.current) {
            recorderRef.current.setMuted(false);
            setListeningDiscrete(true);
          }
        }
      };
      playerRef.current.onAutoplayBlocked = () => {
        setNotice('Không phát được âm thanh tự động — kiểm tra âm lượng điện thoại hoặc API Key.');
      };
      // Trigger unlock without delaying gesture (shared AudioContext already unlocked by unlockAudioSync)
      void playerRef.current.unlock();
    } catch (err) {
      console.error('Failed to create audio player:', err);
      abortWithError(t('err.audioPlayer'));
      return;
    }

    const beginCapture = async (provider: Provider) => {
      if (sessionModeRef.current !== 'text' && provider.kind !== 'openai-chat') {
        recorderRef.current = new AudioRecorder();
        recorderRef.current.onVolumeChange = (vol) => {
          micVolumeRef.current = vol;
        };
        await recorderRef.current.start(
          (chunk) => {
            if (!isPausedRef.current) {
              clientRef.current?.sendAudioChunk(chunk);
            }
          },
          inputRateFor(provider),
        );
        if (controlModeRef.current === 'manual') {
          recorderRef.current.setMuted(true);
          setListeningDiscrete(false);
        } else {
          setListeningDiscrete(true);
        }
      }
      if (timerRef.current === null) {
        timerRef.current = window.setInterval(() => {
          if (!isPausedRef.current) {
            secondsRef.current += 1;
            if (!isMutedRef.current && !isTalkingRef.current && micVolumeRef.current > 0.04) {
              spokenSecondsRef.current += 1;
            }
          }
        }, 1000);
      }
    };

    const startAttempt = (provider: Provider, attemptsSoFar: number) => {
      if (!sessionActiveRef.current) return;

      const attemptId = ++attemptSeqRef.current;
      const stale = () => attemptId !== attemptSeqRef.current || !sessionActiveRef.current;

      let ready = false;
      let dead = false;

      const fail = (messageOrErr: string | ProviderError) => {
        if (dead || stale()) return;
        dead = true;
        clearConnectTimers();
        clientRef.current?.disconnect();

        const err = typeof messageOrErr === 'string' ? null : messageOrErr;
        const kind: ProviderErrorKind = err?.kind ?? 'unknown';
        const rawMessage = err?.message ?? String(messageOrErr);
        const message = kind === 'rate_limited' ? t('err.rateLimited') : rawMessage;

        if (!ready) {
          if (isRotatable(kind) && attemptsSoFar + 1 < provider.keys.length) {
            const next = rotateKey(provider);
            persistProviderKey(next);
            attemptTimerRef.current = window.setTimeout(() => startAttempt(next, attemptsSoFar + 1), 250);
          } else if (
            provider.kind === 'gemini-live' &&
            kind !== 'invalid_key' &&
            !/cannot reach|User location is not supported/i.test(rawMessage)
          ) {
            // Tier 2 Automatic Hands-Free Fallback (Gemini REST + Auto TTS/STT Loop)
            recorderRef.current?.stop();
            recorderRef.current = null;
            captureStartedRef.current = false;
            const hybridFallback: Provider = {
              ...provider,
              kind: 'openai-chat',
              baseUrl: 'https://generativelanguage.googleapis.com',
              model: provider.reportModel || 'gemini-3.5-flash-lite',
            };
            setIsHandsFreeMode(true);
            setNotice('Đang chuyển sang chế độ thoại rảnh tay tự động...');
            attemptTimerRef.current = window.setTimeout(() => startAttempt(hybridFallback, 0), 200);
          } else {
            if (/User location is not supported|cannot reach/i.test(rawMessage)) {
              const altProvider = settingsRef.current.providers.find(
                (p) =>
                  p.id !== provider.id &&
                  p.kind !== 'gemini-live' &&
                  !/generativelanguage\.googleapis\.com/i.test(p.baseUrl) &&
                  p.keys.length > 0,
              );
              if (altProvider) {
                setNotice(t('notice.altProvider', { name: altProvider.name }));
                attemptTimerRef.current = window.setTimeout(() => startAttempt(altProvider, 0), 200);
                return;
              }
            }
            const suffix =
              isRotatable(kind) && provider.keys.length > 1 && attemptsSoFar + 1 >= provider.keys.length
                ? t('err.triedAll', { n: provider.keys.length })
                : '';
            abortWithError(`${message}${suffix}`);
          }
          return;
        }

        const rotated = shouldRotateOnReconnect(kind);
        const budget = Math.max(1, provider.keys.length);
        const networkBudget = 1;
        const withinBudget = rotated
          ? reconnectCountRef.current < budget
          : reconnectCountRef.current < networkBudget;

        if (withinBudget) {
          reconnectCountRef.current += 1;
          const next = rotated ? rotateKey(provider) : provider;
          if (rotated) persistProviderKey(next);
          setPhase('connecting');
          attemptTimerRef.current = window.setTimeout(
            () => startAttempt(next, attemptsSoFar + (rotated ? 1 : 0)),
            rotated ? 400 : 600,
          );
        } else if (provider.kind === 'gemini-live' && kind !== 'invalid_key') {
          // Mid-call Tier 1 drop -> seamlessly fall back to Tier 2 Auto Hands-Free Loop
          recorderRef.current?.stop();
          recorderRef.current = null;
          captureStartedRef.current = false;
          const hybridFallback: Provider = {
            ...provider,
            kind: 'openai-chat',
            baseUrl: 'https://generativelanguage.googleapis.com',
            model: provider.reportModel || 'gemini-3.5-flash-lite',
          };
          setIsHandsFreeMode(true);
          setNotice('Gemini Live tạm gián đoạn — đã tự động chuyển sang thoại rảnh tay.');
          attemptTimerRef.current = window.setTimeout(() => startAttempt(hybridFallback, 0), 250);
        } else {
          abortWithError(t('err.connLost', { msg: message }));
          if (transcriptRef.current.length > 0 || secondsRef.current >= 5) {
            if (callModeRef.current === 'assessment' && onAssessmentEndRef.current) {
              onAssessmentEndRef.current({
                transcript: transcriptRef.current,
                spokenSeconds: spokenSecondsRef.current,
                durationSeconds: secondsRef.current,
              });
            } else {
              finalizeSessionAssessment();
            }
          }
        }
      };

      const callbacks: VoiceClientCallbacks = {
        onSetupComplete: () => {
          if (dead || stale()) return;
          ready = true;
          if (connectTimerRef.current !== null) {
            clearTimeout(connectTimerRef.current);
            connectTimerRef.current = null;
          }
          setPhase('connected');
          if (!captureStartedRef.current) {
            captureStartedRef.current = true;
            beginCapture(provider).catch((err) => {
              console.error('Failed to initialize audio devices:', err);
              abortWithError(t('err.mic'));
            });
          }
          if (pendingTextRef.current) {
            const queued = pendingTextRef.current;
            pendingTextRef.current = null;
            window.setTimeout(() => {
              clientRef.current?.sendTextMessage?.(queued);
            }, 150);
          }
        },
        onAudioData: (base64) => {
          if (stale() || isPausedRef.current) return;
          setIsProcessing(false);
          playerRef.current?.playChunk(base64);
        },
        onInterrupted: () => {
          if (stale()) return;
          playerRef.current?.stopAll();
          aiVolumeRef.current = 0;
          setTalkingDiscrete(false);
        },
        onTalkingChange: (talking) => {
          if (stale()) return;
          aiVolumeRef.current = talking ? 0.55 : 0;
          setTalkingDiscrete(talking);
          if (talking) {
            setIsProcessing(false);
            setListeningDiscrete(false);
          }
        },
        onListeningChange: (listening) => {
          if (stale()) return;
          setListeningDiscrete(listening);
        },
        onMicActivity: (vol) => {
          if (stale()) return;
          micVolumeRef.current = vol;
        },
        onTranscript: (speaker, text, finished) => {
          if (stale()) return;
          if (speaker === 'user' && finished) {
            setIsProcessing(true);
            // Ensure spokenSeconds reflects completed speech turns even in SpeechRecognition mode
            const words = text.trim().split(/\s+/).filter(Boolean).length;
            const estSec = Math.max(1, Math.round(words / 2.2));
            if (spokenSecondsRef.current < estSec) {
              spokenSecondsRef.current += estSec;
            }
          } else if (speaker === 'model') {
            setIsProcessing(false);
          }
          const next = mergeTranscript(transcriptRef.current, speaker, text, finished);
          transcriptRef.current = next;
          // Flush immediately on completed turn; throttle streaming chunks (~80ms) to avoid Android jank
          flushTranscriptThrottled(finished);
        },
        onVocabDiscovered: (card) => {
          if (stale()) return;
          const cleanWord = card.word.trim().toLowerCase();
          if (!cleanWord) return;
          const roleTags = getTagsForRole(activeRoleRef.current);
          const lastCoachQ = [...transcriptRef.current]
            .reverse()
            .find((e) => e.role === 'model' && e.text.includes('?'))?.text;
          const enrichedCard: VocabCard = {
            ...card,
            tags: Array.from(new Set([...(card.tags || []), ...roleTags])),
            ...(lastCoachQ && !card.sourceQuestion ? { sourceQuestion: lastCoachQ.slice(0, 140) } : {}),
          };
          setVocabCards((prev) => {
            if (prev.some((c) => c.word.trim().toLowerCase() === cleanWord)) return prev;
            return [enrichedCard, ...prev];
          });
          sessionVocabCardsRef.current = [
            enrichedCard,
            ...sessionVocabCardsRef.current.filter((c) => c.word.trim().toLowerCase() !== cleanWord),
          ];
          sessionVocabCountRef.current += 1;
          setSessionVocabCount((n) => n + 1);
        },
        onFeedbackGiven: (feedback) => {
          if (stale()) return;
          const lastCoachQ = [...transcriptRef.current]
            .reverse()
            .find((e) => e.role === 'model' && e.text.includes('?'))?.text;
          const enriched: FeedbackLog = {
            ...feedback,
            ...(lastCoachQ && !feedback.sourceQuestion ? { sourceQuestion: lastCoachQ.slice(0, 140) } : {}),
          };
          setFeedbackLogs((prev) => [enriched, ...prev]);
        },
        onError: (err) => {
          fail(typeof err === 'string' ? new ProviderError('unknown', err) : err);
        },
        onClose: (code, reason, kind) => {
          fail(
            new ProviderError(
              kind ?? 'unknown',
              code === 1000 || code === 1005
                ? t('err.connClosed')
                : t('err.connFailed', { code, reason: reason ? `: ${reason.slice(0, 200)}` : '' }),
            ),
          );
        },
        onNotice: (message) => {
          if (stale()) return;
          setNotice(message);
        },
      };

      setPhase('connecting');
      setIsHandsFreeMode(provider.kind === 'openai-chat');
      clientRef.current = createVoiceClient(
        provider,
        activeKey(provider),
        role,
        voice,
        callbacks,
        topicPrompt,
        sessionModeRef.current === 'text',
        initialUserMessage ?? undefined,
        promptOptions,
      );
      clientRef.current.setControlMode?.(controlModeRef.current);
      clientRef.current.connect();

      if (!dead) {
        connectTimerRef.current = window.setTimeout(() => {
          fail(new ProviderError('network', t('err.connTimeout')));
        }, CONNECT_TIMEOUT_MS);
      }
    };

    startAttempt(voiceProvider, 0);
  };

  const sendTextMessage = useCallback(
    (
      text: string,
      role: CoachRole = activeRoleRef.current,
      voice: VoiceName = 'Aoede',
      topicPrompt?: string,
      topicTitle?: string,
      options?: StartSessionOptions,
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (sessionActiveRef.current && clientRef.current) {
        setIsProcessing(true);
        clientRef.current.sendTextMessage?.(trimmed);
        return;
      }

      pendingTextRef.current = trimmed;
      startSession(role, voice, topicPrompt, topicTitle, 'text', options);
    },
    [],
  );

  const endSession = useCallback(() => {
    if (!sessionActiveRef.current) return;
    sessionActiveRef.current = false;
    attemptSeqRef.current += 1;

    const endedMode = callModeRef.current;
    const endedHandler = onAssessmentEndRef.current;
    const finalTranscript = transcriptRef.current;
    const finalSpoken = spokenSecondsRef.current;
    const finalDuration = secondsRef.current;

    teardownRefs();
    setPhase('idle');
    setTalkingDiscrete(false);
    setListeningDiscrete(false);
    setIsHandsFreeMode(false);
    setIsProcessing(false);
    setIsPaused(false);
    setIsMuted(false);
    isMutedRef.current = false;
    micVolumeRef.current = 0;
    aiVolumeRef.current = 0;
    setSessionSeconds(finalDuration);
    setSessionSpokenSeconds(finalSpoken);

    if (endedMode === 'assessment' && endedHandler) {
      onAssessmentEndRef.current = null;
      callModeRef.current = 'practice';
      setCallMode('practice');
      endedHandler({
        transcript: finalTranscript,
        spokenSeconds: finalSpoken,
        durationSeconds: finalDuration,
      });
      return;
    }

    finalizeSessionAssessment();
  }, [teardownRefs, finalizeSessionAssessment]);

  const clearError = useCallback(() => setError(null), []);
  const clearNotice = useCallback(() => setNotice(null), []);
  const clearVocab = useCallback(() => setVocabCards([]), []);
  const deleteVocabCard = useCallback((id: string) => {
    setVocabCards((prev) => prev.filter((c) => c.id !== id));
  }, []);
  const clearHistory = useCallback(() => setHistoryEntries([]), []);
  const replaceVocabCards = useCallback((cards: VocabCard[]) => setVocabCards(cards), []);
  const replaceHistoryEntries = useCallback((entries: SessionHistoryEntry[]) => setHistoryEntries(entries), []);

  const openHistoricalReport = useCallback((entry: SessionHistoryEntry) => {
    activeRoleRef.current = entry.role;
    setSessionSeconds(entry.durationSeconds);
    setSessionVocabCount(entry.wordsRecordedCount);
    if (entry.transcript && entry.transcript.length > 0) {
      setTranscript(entry.transcript);
      transcriptRef.current = entry.transcript;
    }
    if (entry.feedbackLogs && entry.feedbackLogs.length > 0) {
      setFeedbackLogs(entry.feedbackLogs);
    } else {
      setFeedbackLogs(
        Array.from({ length: entry.correctionsCount }, (_, i) => ({
          id: `hist_${i}`,
          userSpoke: '',
          betterAlternative: '',
          explanation: '',
          type: 'grammar',
          timestamp: '',
        })),
      );
    }
    setReport(entry.report);
    setReportStatus(entry.reportStatus);
    setShowSummary(true);
  }, []);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      teardownRefs();
    };
  }, [teardownRefs]);

  const stats: SessionStats = {
    durationSeconds: sessionSeconds,
    wordsRecordedCount: sessionVocabCount,
    correctionsCount: feedbackLogs.length,
    estimatedBandScore:
      report?.overallBand ?? heuristicBand(feedbackLogs.length, sessionVocabCount),
  };

  return {
    phase,
    sessionMode,
    callMode,
    isConnected: phase === 'connected',
    error,
    clearError,
    notice,
    clearNotice,
    isTalking,
    isListening,
    isHandsFreeMode,
    controlMode,
    setControlMode,
    isProcessing,
    isPaused,
    togglePause,
    isMuted,
    toggleMute,
    commitCurrentSpeech,
    startUserTurn,
    stopAndSendUserTurn,
    interruptAiAndListen,
    isWakeLockActive,
    micVolumeRef,
    aiVolumeRef,
    sessionSecondsRef: secondsRef,
    sessionSpokenSecondsRef: spokenSecondsRef,
    vocabCards,
    addFlashcard,
    clearVocab,
    deleteVocabCard,
    replaceVocabCards,
    historyEntries,
    clearHistory,
    replaceHistoryEntries,
    openHistoricalReport,
    feedbackLogs,
    transcript,
    sessionSeconds,
    sessionSpokenSeconds,
    stats,
    showSummary,
    setShowSummary,
    report,
    reportStatus,
    startSession,
    sendTextMessage,
    endSession,
  };
}
