import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CoachRole,
  ConnectionPhase,
  FeedbackLog,
  InterviewConfig,
  PracticeTopic,
  Provider,
  RecurringMistakeSummary,
  SupportLevel,
  TranscriptEntry,
  VocabCard,
} from '../types';
import { VisualizerOrb } from './VisualizerOrb';
import { LiveFeedbackPanel } from './LiveFeedbackPanel';
import { VocabCardList } from './VocabCardList';
import { TranscriptPanel } from './TranscriptPanel';
import { CueCardWidget } from './CueCardWidget';
import { ShadowingStudio } from './ShadowingStudio';
import { PhraseBooster } from './PhraseBooster';
import { InterviewSetupPanel } from './InterviewSetupPanel';
import { QuickHintDrawer } from './QuickHintDrawer';
import { MiniGamesPanel } from './MiniGamesPanel';
import {
  SUPPORT_LEVEL_CONFIGS,
  buildContextualSuggestions,
  evaluateTurnQuality,
  translateToVietnameseContextual,
} from '../services/level-support';
import { speakText } from '../utils/exporters';
import { useLang, useT } from '../i18n/store';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  PhoneOff,
  Loader2,
  AlertTriangle,
  Info,
  BookOpen,
  Headphones,
  Lightbulb,
  BarChart3,
  MessageSquareText,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Languages,
  Clock,
  Volume2,
  RotateCcw,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';

interface ModeCardDef {
  id: CoachRole;
  icon: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  badgeBg: string;
}

const PRIMARY_MODES: ModeCardDef[] = [
  {
    id: 'friendly_chat',
    icon: '☕',
    titleVi: 'Trò chuyện tự do',
    titleEn: 'Free Conversation',
    descVi: 'Gia sư nhớ sở thích & nhắc lại lỗi cũ để luyện tự nhiên',
    descEn: 'Remembers your interests & gently weaves past mistakes',
    badgeBg: 'bg-brand-soft text-brand',
  },
  {
    id: 'job_interview',
    icon: '💼',
    titleVi: 'Phỏng vấn xin việc',
    titleEn: 'Job Interview (JD + STAR)',
    descVi: 'Tùy chỉnh vị trí, JD, chấm điểm STAR & từ vựng ngành',
    descEn: 'Custom JD, STAR scoring & domain vocabulary',
    badgeBg: 'bg-sun-soft text-amber-700 dark:text-amber-300',
  },
  {
    id: 'workplace_comm',
    icon: '🏢',
    titleVi: 'Giao tiếp công sở',
    titleEn: 'Workplace Comm',
    descVi: 'Họp Stand-up, Mini pitch, trình bày số liệu & phản biện',
    descEn: 'Stand-ups, mini pitches & diplomatic pushback',
    badgeBg: 'bg-mint-soft text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'ielts_examiner',
    icon: '🎯',
    titleVi: 'Giám khảo IELTS',
    titleEn: 'IELTS Examiner',
    descVi: 'Mô phỏng Part 1–2–3 có Cue Card & chấm Band 0–9',
    descEn: 'Part 1–2–3 mock test with Cue Cards & Band score',
    badgeBg: 'bg-streak-soft text-streak',
  },
  {
    id: 'shadowing_coach',
    icon: '🔁',
    titleVi: 'Luyện Shadowing',
    titleEn: 'Shadowing Studio',
    descVi: 'Nghe & nhại lại chuẩn nhịp điệu, chấm % khớp từng từ',
    descEn: 'Listen & mimic native rhythm with word-match score',
    badgeBg: 'bg-brand-soft text-brand',
  },
  {
    id: 'pronunciation_drill',
    icon: '🗣️',
    titleVi: 'Phát âm & Ngữ điệu',
    titleEn: 'Pronunciation & Accent',
    descVi: 'Chỉnh âm đuôi, trọng âm từ & nối âm chuẩn tự nhiên',
    descEn: 'Fix final consonants, stress & connected speech',
    badgeBg: 'bg-coral-soft text-coral',
  },
];

const EXTRA_MODES: { id: CoachRole; icon: string }[] = [
  { id: 'roleplay_scenario', icon: '🎭' },
  { id: 'debate_partner', icon: '⚖️' },
  { id: 'storytelling', icon: '📖' },
  { id: 'vocabulary_builder', icon: '🧠' },
];

type MobileSheetTab = 'transcript' | 'corrections' | 'vocab';

interface Props {
  role: CoachRole;
  onRoleChange: (role: CoachRole) => void;
  availableTopics: PracticeTopic[];
  selectedTopic: PracticeTopic;
  topicId: string;
  onTopicChange: (id: string) => void;
  customTopicText: string;
  onCustomTopicChange: (val: string) => void;
  vietnameseHints: boolean;
  onToggleVietnameseHints: () => void;
  interviewConfig: InterviewConfig;
  onInterviewConfigChange: (next: InterviewConfig) => void;
  showShadowStudio: boolean;
  onToggleShadowStudio: () => void;
  pinnedShadowText: string | null;
  onClearPinnedShadowText: () => void;
  onShadowFromTranscript: (text: string) => void;
  showPhraseBooster: boolean;
  onTogglePhraseBooster: () => void;
  showQuickHint: boolean;
  onToggleQuickHint: () => void;
  lastCoachQuestion?: string;
  // Fluently Level Support & Gamification
  supportLevel: SupportLevel;
  onSupportLevelChange: (lvl: SupportLevel) => void;
  activeSpeakingSeconds: number;
  tutorName: string;
  interests: string[];
  recurringMistakes: RecurringMistakeSummary[];
  translationProvider: Provider | null;
  onCompleteRetryDrill: () => void;
  onCompleteMiniGame: (activeSeconds: number, xpEarned: number) => void;
  // Live session props
  phase: ConnectionPhase;
  sessionMode: 'voice' | 'text';
  isConnected: boolean;
  isTalking: boolean;
  isProcessing: boolean;
  isPaused: boolean;
  onTogglePause: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  micVolume: number;
  aiVolume: number;
  sessionSeconds: number;
  transcript: TranscriptEntry[];
  feedbackLogs: FeedbackLog[];
  vocabCards: VocabCard[];
  onClearVocab: () => void;
  onDeleteVocabCard: (id: string) => void;
  error: string | null;
  onClearError: () => void;
  notice: string | null;
  onClearNotice: () => void;
  hasReportAvailable: boolean;
  onOpenReport: () => void;
  onStartVoice: () => void;
  onStartTextChat: () => void;
  onSendText: (text: string) => void;
  onEndSession: () => void;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PracticeTab: React.FC<Props> = ({
  role,
  onRoleChange,
  availableTopics,
  selectedTopic,
  topicId,
  onTopicChange,
  customTopicText,
  onCustomTopicChange,
  vietnameseHints,
  onToggleVietnameseHints,
  interviewConfig,
  onInterviewConfigChange,
  showShadowStudio,
  onToggleShadowStudio,
  pinnedShadowText,
  onClearPinnedShadowText,
  onShadowFromTranscript,
  showPhraseBooster,
  onTogglePhraseBooster,
  showQuickHint,
  onToggleQuickHint,
  lastCoachQuestion,
  supportLevel,
  onSupportLevelChange,
  activeSpeakingSeconds,
  tutorName,
  interests,
  recurringMistakes,
  translationProvider,
  onCompleteRetryDrill,
  onCompleteMiniGame,
  phase,
  sessionMode,
  isConnected,
  isTalking,
  isProcessing,
  isPaused,
  onTogglePause,
  isMuted,
  onToggleMute,
  micVolume,
  aiVolume,
  sessionSeconds,
  transcript,
  feedbackLogs,
  vocabCards,
  onClearVocab,
  onDeleteVocabCard,
  error,
  onClearError,
  notice,
  onClearNotice,
  hasReportAvailable,
  onOpenReport,
  onStartVoice,
  onStartTextChat,
  onSendText,
  onEndSession,
}) => {
  const t = useT();
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [showExtraModes, setShowExtraModes] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileSheetTab>('transcript');
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState<boolean>(false);

  // Level-adaptive translation & "Bí ý" state
  const [viTranslations, setViTranslations] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [showStuckIdeas, setShowStuckIdeas] = useState<boolean>(false);
  const [showRetryCard, setShowRetryCard] = useState<boolean>(false);
  const [retryDone, setRetryDone] = useState<boolean>(false);

  const isSessionActive = isConnected || phase === 'connecting';
  const levelCfg = SUPPORT_LEVEL_CONFIGS[supportLevel];

  const latestAiEntry = useMemo(
    () => [...transcript].reverse().find((e) => e.role === 'model' && e.text.trim().length > 0),
    [transcript],
  );
  const latestUserEntry = useMemo(
    () => [...transcript].reverse().find((e) => e.role === 'user' && e.text.trim().length > 0),
    [transcript],
  );

  const isPraising = Boolean(
    latestAiEntry && /\b(great job|excellent|awesome|well done|spot on|nice work|brilliant)\b/i.test(latestAiEntry.text),
  );

  const suggestions = useMemo(
    () => buildContextualSuggestions(latestAiEntry?.text || '', role, supportLevel, interests),
    [latestAiEntry?.text, role, supportLevel, interests],
  );

  const latestTurnBadge = useMemo(
    () => (latestUserEntry ? evaluateTurnQuality(latestUserEntry.text, feedbackLogs) : null),
    [latestUserEntry, feedbackLogs],
  );

  // Auto-translate latest AI message when supportLevel === 'basic'
  useEffect(() => {
    if (!latestAiEntry || !levelCfg.autoShowViTranslation) return;
    if (viTranslations[latestAiEntry.id]) return;
    let cancelled = false;
    setTranslatingId(latestAiEntry.id);
    translateToVietnameseContextual(latestAiEntry.text, translationProvider).then((vi) => {
      if (!cancelled) {
        setViTranslations((prev) => ({ ...prev, [latestAiEntry.id]: vi }));
        setTranslatingId(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [latestAiEntry?.id, latestAiEntry?.text, levelCfg.autoShowViTranslation, translationProvider, viTranslations]);

  const handleManualTranslate = async () => {
    if (!latestAiEntry) return;
    if (viTranslations[latestAiEntry.id]) return;
    setTranslatingId(latestAiEntry.id);
    const vi = await translateToVietnameseContextual(latestAiEntry.text, translationProvider);
    setViTranslations((prev) => ({ ...prev, [latestAiEntry.id]: vi }));
    setTranslatingId(null);
  };

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {/* LEVEL SUPPORT QUICK SWITCHER (Always accessible) */}
      <div className="w-full max-w-2xl fluently-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <Languages className="w-4 h-4" />
          </span>
          <div>
            <div className="text-xs font-extrabold text-ink">
              {isVi ? 'Mức hỗ trợ dịch & gợi ý tiếng Việt' : 'Level-Adaptive VI Support'}
            </div>
            <div className="text-[11px] text-inkMuted line-clamp-1">
              {isVi ? levelCfg.descVi : levelCfg.descEn}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1 bg-cardMuted p-1 rounded-2xl border border-line shrink-0">
          {(['basic', 'intermediate', 'advanced'] as SupportLevel[]).map((lvl) => {
            const active = supportLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onSupportLevelChange(lvl)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                  active ? 'bg-brand text-white shadow-sm' : 'text-inkMuted hover:text-ink'
                }`}
              >
                {SUPPORT_LEVEL_CONFIGS[lvl].cefrTag}
              </button>
            );
          })}
        </div>
      </div>

      {/* IDLE MODE PICKER CARDS */}
      {!isSessionActive && (
        <section className="w-full max-w-2xl space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-ink">
                {isVi ? 'Chọn chế độ luyện nói' : 'Choose Practice Mode'}
              </h2>
              <p className="text-xs text-inkMuted">
                {isVi
                  ? 'Chọn 1 chế độ bên dưới rồi bấm Bắt đầu cuộc gọi với gia sư AI'
                  : 'Pick a mode below and start speaking with your AI tutor'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleVietnameseHints}
                className={`min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  vietnameseHints
                    ? 'bg-mint-soft border-mint/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-card border-line text-inkMuted hover:text-ink'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{vietnameseHints ? t('actions.viHintOn') : t('actions.viHintOff')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowExtraModes((v) => !v)}
                className="min-h-[38px] flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-card border border-line text-inkBody hover:text-ink transition"
              >
                <span>{isVi ? 'Thêm chế độ' : 'More'}</span>
                {showExtraModes ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PRIMARY_MODES.map((m) => {
              const selected = role === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onRoleChange(m.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all active:scale-[0.98] flex items-start gap-3 ${
                    selected
                      ? 'bg-brand-soft/70 border-brand shadow-sm ring-2 ring-brand/15'
                      : 'bg-card hover:bg-cardMuted/60 border-line shadow-fluently'
                  }`}
                >
                  <span className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xl shrink-0 ${m.badgeBg}`}>
                    {m.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-extrabold text-ink truncate">
                        {isVi ? m.titleVi : m.titleEn}
                      </span>
                      {selected && (
                        <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[10px] font-extrabold shrink-0">
                          {isVi ? 'Đang chọn' : 'Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-inkMuted mt-0.5 line-clamp-2 leading-snug">
                      {isVi ? m.descVi : m.descEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {showExtraModes && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {EXTRA_MODES.map((m) => {
                const selected = role === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onRoleChange(m.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      selected
                        ? 'bg-brand text-white border-brand shadow-sm'
                        : 'bg-card border-line text-inkBody hover:border-brand/40'
                    }`}
                  >
                    <span>{m.icon}</span>
                    <span className="truncate">{t(`roles.${m.id}`)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Topic / Scenario Selector */}
          <div className="fluently-card p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-xs font-bold text-inkMuted shrink-0">
                {isVi ? 'Chủ đề / Tình huống:' : 'Topic / Scenario:'}
              </label>
              <select
                value={topicId}
                onChange={(e) => onTopicChange(e.target.value)}
                className="flex-1 bg-cardMuted border border-line rounded-xl px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-brand"
              >
                {availableTopics.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {isVi && tp.titleVi ? tp.titleVi : tp.title}
                  </option>
                ))}
              </select>
            </div>
            {topicId === 'custom_topic' && (
              <input
                type="text"
                value={customTopicText}
                onChange={(e) => onCustomTopicChange(e.target.value)}
                placeholder={isVi ? 'Tự nhập tình huống bất kỳ (VD: Đàm phán lương, gọi đồ ăn, báo cáo tiến độ)...' : 'Enter any custom roleplay scenario...'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-cardMuted border border-line text-xs text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card"
              />
            )}
          </div>
        </section>
      )}

      {/* JOB INTERVIEW SETUP PANEL (Preserved intact!) */}
      {role === 'job_interview' && (
        <div className="w-full max-w-2xl">
          <InterviewSetupPanel
            config={interviewConfig}
            onChange={onInterviewConfigChange}
            disabled={isSessionActive}
          />
        </div>
      )}

      {/* ERRORS & NOTICES */}
      {error && (
        <div className="w-full max-w-2xl bg-coral-soft border border-coral/35 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-2xl flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-coral" />
          <div className="flex-1 leading-relaxed font-medium">{error}</div>
          <button type="button" onClick={onClearError} className="text-coral hover:underline font-bold">
            ✕
          </button>
        </div>
      )}
      {notice && (
        <div className="w-full max-w-2xl bg-brand-soft border border-brand/25 text-brand px-4 py-3 rounded-2xl flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed font-medium">{notice}</div>
          <button type="button" onClick={onClearNotice} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {/* FLUENTLY AI VOICE CALL STAGE */}
      <section className="w-full max-w-2xl fluently-call-bg border border-brand/15 rounded-3xl p-4 sm:p-6 shadow-fluently flex flex-col items-center">
        {/* Call Header: Active Speaking Timer & Mode */}
        <div className="w-full flex items-center justify-between gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-line text-xs font-extrabold text-ink shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-brand" />
            {tutorName} • {t(`roles.${role}`)}
          </span>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-mint-soft border border-mint/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold tabular-nums"
              title={isVi ? 'Chỉ cộng thời gian bạn thực sự nói' : 'Counts only your real active speaking time'}
            >
              <Clock className="w-3.5 h-3.5 text-mint" />
              {isVi ? 'Nói thật:' : 'Active:'} {formatClock(activeSpeakingSeconds)}
            </span>
          </div>
        </div>

        {/* Liquid Multi-Color Orb */}
        <VisualizerOrb
          phase={phase}
          isAiTalking={isTalking}
          isProcessing={isProcessing}
          isPaused={isPaused}
          aiVolume={aiVolume}
          micVolume={micVolume}
          isConnected={isConnected}
          isMuted={isMuted}
          isPraising={isPraising}
          tutorName={tutorName}
        />

        {/* LIVE LEVEL-ADAPTIVE AI CAPTION + VI TRANSLATION */}
        {isSessionActive && latestAiEntry && (
          <div className="w-full mt-2 bg-card border border-line rounded-2xl p-3.5 shadow-sm space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-ink leading-relaxed">{latestAiEntry.text}</p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => speakText(latestAiEntry.text, 0.92)}
                  className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center"
                  title={isVi ? 'Nghe lại' : 'Replay'}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleManualTranslate}
                  className="px-2.5 h-8 rounded-xl bg-cardMuted hover:bg-brand-soft text-inkBody hover:text-brand text-[11px] font-bold flex items-center gap-1 transition"
                  title={isVi ? 'Dịch tiếng Việt ngữ cảnh' : 'Translate to Vietnamese'}
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>VI</span>
                </button>
              </div>
            </div>

            {translatingId === latestAiEntry.id && (
              <p className="text-xs text-inkMuted italic">{isVi ? 'Đang dịch ngữ cảnh...' : 'Translating...'}</p>
            )}
            {viTranslations[latestAiEntry.id] && (
              <p className="text-xs text-brand font-medium bg-brand-soft/60 px-3 py-2 rounded-xl">
                🇻🇳 {viTranslations[latestAiEntry.id]}
              </p>
            )}
          </div>
        )}

        {/* LEVEL-ADAPTIVE REPLY SUPPORT (A1-A2 auto cards, B1 phrase + "Bí ý", B2-C1 native upgrade) */}
        {isSessionActive && (
          <div className="w-full mt-2.5 space-y-2">
            {/* B1 Phrase Strip & "Bí ý" Button */}
            {supportLevel === 'intermediate' && (
              <div className="flex items-center justify-between gap-2 flex-wrap bg-card border border-line rounded-2xl px-3.5 py-2.5">
                <div className="text-xs text-inkBody">
                  <span className="font-bold text-inkMuted">{isVi ? 'Thử dùng cụm:' : 'Answer using:'} </span>
                  <span className="px-2 py-0.5 rounded-full bg-sun-soft text-amber-800 dark:text-amber-300 font-extrabold">
                    “{suggestions[0]?.phrase}”
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStuckIdeas((v) => !v)}
                  className="px-3 py-1.5 rounded-full bg-sun-soft border border-sun/35 text-amber-800 dark:text-amber-200 text-xs font-extrabold flex items-center gap-1"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {isVi ? 'Bí ý? (3 gợi ý EN–VI)' : 'Stuck? (3 ideas)'}
                </button>
              </div>
            )}

            {/* A1-A2 Auto Bilingual Reply Cards OR B1 Expanded "Bí ý" Cards */}
            {(levelCfg.autoShowBilingualReplies || (supportLevel === 'intermediate' && showStuckIdeas)) && (
              <div className="bg-card border border-line rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-brand">
                  <span>✨ {isVi ? 'Khung mở câu & Gợi ý trả lời song ngữ' : 'Sentence Starters & Bilingual Replies'}</span>
                  <span className="text-inkMuted">{isVi ? 'Chạm để nghe / gửi' : 'Tap to listen'}</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {suggestions.slice(0, supportLevel === 'basic' ? 3 : 3).map((card) => (
                    <div
                      key={card.id}
                      className="p-2.5 rounded-xl bg-cardMuted/80 border border-line flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[11px] font-extrabold text-brand">
                          {isVi ? 'Mở câu:' : 'Start with:'} “{card.starter}”
                        </div>
                        <p className="text-xs font-bold text-ink">{card.en}</p>
                        <p className="text-[11px] text-inkMuted">{card.vi}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(card.en, 0.9)}
                        className="w-8 h-8 rounded-xl bg-card border border-line text-brand flex items-center justify-center shrink-0"
                        title={isVi ? 'Nghe mẫu' : 'Listen'}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friendly Per-Turn Feedback Badge & Slide-up Retry Drill */}
            {latestTurnBadge && (
              <div className="bg-card border border-line rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRetryCard((v) => !v);
                      setRetryDone(false);
                    }}
                    className="flex items-center gap-2 text-left"
                  >
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                        latestTurnBadge.tier === 'excellent'
                          ? 'bg-mint-soft text-emerald-700 dark:text-emerald-300'
                          : latestTurnBadge.tier === 'good'
                          ? 'bg-brand-soft text-brand'
                          : 'bg-coral-soft text-coral'
                      }`}
                    >
                      {latestTurnBadge.tier === 'excellent'
                        ? '🌟 '
                        : latestTurnBadge.tier === 'good'
                        ? '👍 '
                        : '✨ '}
                      {isVi ? latestTurnBadge.labelVi : latestTurnBadge.labelEn}
                    </span>
                    <span className="text-xs font-semibold text-inkMuted">
                      {levelCfg.showC1Upgrade
                        ? isVi
                          ? 'Xem thẻ nâng cấp chuẩn C1'
                          : 'View Native C1 Rephrase'
                        : isVi
                        ? 'Chạm để xem câu bản xứ & Nói lại'
                        : 'Tap for native version & Retry'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRetryCard((v) => !v)}
                    className="text-xs font-bold text-brand"
                  >
                    {showRetryCard ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                <AnimatePresence>
                  {(showRetryCard || levelCfg.showC1Upgrade) && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-2 border-t border-line space-y-2 text-xs">
                        <div>
                          <span className="font-bold text-inkMuted">{isVi ? 'Bạn nói: ' : 'You said: '}</span>
                          <span className="text-inkBody">“{latestTurnBadge.userSpoke}”</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-mint-soft border border-mint/30 space-y-1">
                          <div className="font-extrabold text-emerald-800 dark:text-emerald-200">
                            {isVi ? 'Cách bản xứ nói (EN):' : 'Native Rephrase:'}
                          </div>
                          <div className="font-bold text-ink">“{latestTurnBadge.nativeVersion}”</div>
                        </div>
                        <p className="text-inkMuted">{latestTurnBadge.explanationVi}</p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => speakText(latestTurnBadge.nativeVersion, 0.92)}
                            className="px-3 py-1.5 rounded-full bg-brand-soft text-brand font-bold flex items-center gap-1"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            {isVi ? 'Nghe mẫu' : 'Listen'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRetryDone(true);
                              onCompleteRetryDrill();
                              onShadowFromTranscript(latestTurnBadge.nativeVersion);
                            }}
                            className={`px-3 py-1.5 rounded-full font-bold flex items-center gap-1 transition ${
                              retryDone
                                ? 'bg-mint text-white'
                                : 'bg-mint-soft text-emerald-700 dark:text-emerald-300 hover:bg-mint/20'
                            }`}
                          >
                            {retryDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                            {retryDone
                              ? isVi
                                ? 'Đã ghi nhận Retry (+1)'
                                : 'Retry Logged (+1)'
                              : isVi
                              ? 'Nói lại câu này (Retry Drill)'
                              : 'Retry Drill'}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}

        {/* PRIMARY CALL CONTROLS */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 w-full">
          {!isSessionActive ? (
            <>
              <button
                type="button"
                onClick={onStartVoice}
                className="fluently-btn-primary min-h-[52px] px-7 py-3 text-sm sm:text-base"
              >
                <Mic className="w-5 h-5" />
                <span>{isVi ? 'Bắt đầu nói AI' : 'Start Voice Call'}</span>
              </button>
              <button
                type="button"
                onClick={onStartTextChat}
                className="fluently-btn-secondary min-h-[52px] px-5 py-3 text-xs sm:text-sm"
              >
                <MessageSquareText className="w-4 h-4 text-brand" />
                <span>{isVi ? 'Chat chữ + TTS' : 'Text + TTS'}</span>
              </button>
              {hasReportAvailable && (
                <button
                  type="button"
                  onClick={onOpenReport}
                  className="fluently-btn-secondary min-h-[52px] px-4 py-3 text-xs"
                >
                  <BarChart3 className="w-4 h-4 text-mint" />
                  <span>{t('actions.viewReport')}</span>
                </button>
              )}
            </>
          ) : phase === 'connecting' ? (
            <button
              type="button"
              onClick={onEndSession}
              className="min-h-[52px] px-6 py-3 rounded-full bg-card border border-line text-ink font-bold text-sm flex items-center gap-2"
            >
              <Loader2 className="w-4 h-4 animate-spin text-brand" />
              <span>{t('actions.connecting')}</span>
            </button>
          ) : (
            <>
              {sessionMode === 'voice' && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`min-h-[52px] px-5 py-3 rounded-full font-bold text-xs sm:text-sm flex items-center gap-2 border transition active:scale-[0.97] ${
                    isMuted
                      ? 'bg-coral-soft border-coral/40 text-coral'
                      : 'bg-card border-line text-ink hover:bg-cardMuted'
                  }`}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-mint" />}
                  <span>{isMuted ? t('actions.unmute') : t('actions.mute')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onTogglePause}
                className="min-h-[52px] px-5 py-3 rounded-full bg-card border border-line text-ink hover:bg-cardMuted font-bold text-xs sm:text-sm flex items-center gap-2 transition active:scale-[0.97]"
              >
                {isPaused ? <Play className="w-4 h-4 text-brand" /> : <Pause className="w-4 h-4 text-sun" />}
                <span>{isPaused ? t('actions.resume') : t('actions.pause')}</span>
              </button>
              <button
                type="button"
                onClick={onEndSession}
                className="min-h-[52px] px-6 py-3 rounded-full bg-coral hover:bg-rose-600 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition active:scale-[0.97]"
              >
                <PhoneOff className="w-4 h-4" />
                <span>{isVi ? 'Kết thúc' : 'End Session'}</span>
              </button>
            </>
          )}
        </div>

        {/* Utility Toggle Strip (PhraseBooster, QuickHintDrawer, ShadowingStudio) */}
        <div className="flex flex-wrap items-center justify-center gap-2 mt-3 pt-3 border-t border-line/70 w-full">
          <button
            type="button"
            onClick={onToggleQuickHint}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 transition ${
              showQuickHint
                ? 'bg-sun-soft border-sun/40 text-amber-800 dark:text-amber-200'
                : 'bg-card border-line text-inkBody hover:text-ink'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 text-sun" />
            <span>{isVi ? 'Gợi ý trả lời' : 'Quick Hints'}</span>
          </button>
          <button
            type="button"
            onClick={onTogglePhraseBooster}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 transition ${
              showPhraseBooster
                ? 'bg-brand-soft border-brand/35 text-brand'
                : 'bg-card border-line text-inkBody hover:text-ink'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-brand" />
            <span>{isVi ? 'Kho cụm từ hay' : 'Phrase Booster'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleShadowStudio}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 transition ${
              showShadowStudio
                ? 'bg-mint-soft border-mint/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-card border-line text-inkBody hover:text-ink'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 text-mint" />
            <span>{isVi ? 'Shadowing Studio' : 'Shadowing'}</span>
          </button>
        </div>
      </section>

      {/* CUE CARD FOR IELTS PART 2 */}
      {selectedTopic.cueBullets && selectedTopic.cueBullets.length > 0 && (
        <div className="w-full max-w-2xl">
          <CueCardWidget topic={selectedTopic} />
        </div>
      )}

      {/* QUICK HINT DRAWER, PHRASE BOOSTER & SHADOWING STUDIO (Preserved!) */}
      {showQuickHint && (
        <div className="w-full max-w-2xl">
          <QuickHintDrawer
            isOpen={showQuickHint}
            role={role}
            topicId={topicId}
            interviewConfig={interviewConfig}
            lastCoachQuestion={lastCoachQuestion}
            onClose={onToggleQuickHint}
          />
        </div>
      )}
      {showPhraseBooster && (
        <div className="w-full max-w-2xl">
          <PhraseBooster role={role} onClose={onTogglePhraseBooster} />
        </div>
      )}
      {showShadowStudio && (
        <div className="w-full max-w-2xl">
          <ShadowingStudio
            transcript={transcript}
            externalTargetText={pinnedShadowText}
            onClearExternalTarget={onClearPinnedShadowText}
          />
        </div>
      )}

      {/* TRANSCRIPT / FEEDBACK / VOCAB SECTION */}
      {(isSessionActive || transcript.length > 0 || feedbackLogs.length > 0) && (
        <div className="w-full max-w-2xl space-y-3">
          {/* Mobile Compact Tabs */}
          <div className="flex items-center justify-between gap-2 bg-card border border-line rounded-2xl p-1.5">
            {([
              { id: 'transcript' as MobileSheetTab, vi: 'Hội thoại', en: 'Transcript', count: transcript.length },
              { id: 'corrections' as MobileSheetTab, vi: 'Sửa lỗi', en: 'Fixes', count: feedbackLogs.length },
              { id: 'vocab' as MobileSheetTab, vi: 'Từ vựng', en: 'Vocab', count: vocabCards.length },
            ]).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMobileTab(tab.id);
                  setMobileSheetExpanded(true);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition ${
                  mobileTab === tab.id ? 'bg-brand text-white shadow-sm' : 'text-inkMuted hover:text-ink'
                }`}
              >
                {isVi ? tab.vi : tab.en} ({tab.count})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMobileSheetExpanded((v) => !v)}
              className="px-2 py-2 text-inkMuted hover:text-ink"
              aria-label="Toggle details"
            >
              {mobileSheetExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {(mobileSheetExpanded || isSessionActive) && (
            <div>
              {mobileTab === 'transcript' && (
                <TranscriptPanel
                  entries={transcript}
                  sessionSeconds={sessionSeconds}
                  onShadowSentence={onShadowFromTranscript}
                  onSendText={onSendText}
                  isConnected={isConnected}
                  isConnecting={phase === 'connecting'}
                  sessionMode={sessionMode}
                />
              )}
              {mobileTab === 'corrections' && (
                <LiveFeedbackPanel logs={feedbackLogs} />
              )}
              {mobileTab === 'vocab' && (
                <VocabCardList
                  cards={vocabCards}
                  onClear={onClearVocab}
                  onDeleteCard={onDeleteVocabCard}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* QUICK MINI-GAMES (2–3 min) WHEN IDLE */}
      {!isSessionActive && (
        <div className="w-full max-w-2xl">
          <MiniGamesPanel
            recurringMistakes={recurringMistakes}
            interests={interests}
            onCompleteMiniGame={onCompleteMiniGame}
          />
        </div>
      )}
    </div>
  );
};
