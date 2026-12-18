import { useEffect, useMemo, useState } from 'react';
import { useGeminiLive, VOCAB_STORAGE_KEY, HISTORY_STORAGE_KEY } from './hooks/useGeminiLive';
import { VisualizerOrb } from './components/VisualizerOrb';
import { LiveFeedbackPanel } from './components/LiveFeedbackPanel';
import { VocabCardList } from './components/VocabCardList';
import { TranscriptPanel } from './components/TranscriptPanel';
import { SettingsModal } from './components/SettingsModal';
import { FreeKeyGuideModal } from './components/FreeKeyGuideModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { CueCardWidget } from './components/CueCardWidget';
import { ShadowingStudio } from './components/ShadowingStudio';
import { PhraseBooster } from './components/PhraseBooster';
import { HistoryModal } from './components/HistoryModal';
import { InterviewSetupPanel } from './components/InterviewSetupPanel';
import { QuickHintDrawer } from './components/QuickHintDrawer';
import { CoachRole, InterviewConfig, ProviderSettings } from './types';
import { loadProviderSettings, saveProviderSettings, sanitizeProvider, isVoiceCapable } from './services/providers';
import { PRACTICE_TOPICS, buildCustomTopic, getSuggestedCategoriesForRole } from './services/topics';
import {
  INTERVIEW_CONFIG_STORAGE_KEY,
  buildInterviewPrompt,
  loadInterviewConfig,
  saveInterviewConfig,
} from './services/interview-presets';
import { useT, useLang } from './i18n/store';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  PhoneOff,
  Settings,
  Loader2,
  AlertTriangle,
  Info,
  History,
  BookOpen,
  Headphones,
  Lightbulb,
  KeyRound,
  Server,
  BarChart3,
  MessageSquareText,
  Download,
  Sparkles,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Languages,
} from 'lucide-react';

const PREFS_STORAGE_KEY = 'speakai_prefs';

const CAREER_ROLES: { id: CoachRole; icon: string }[] = [
  { id: 'job_interview', icon: '💼' },
  { id: 'workplace_comm', icon: '🏢' },
];

const GENERAL_ROLES: { id: CoachRole; icon: string }[] = [
  { id: 'ielts_examiner', icon: '🎯' },
  { id: 'friendly_chat', icon: '☕' },
  { id: 'shadowing_coach', icon: '🔁' },
  { id: 'pronunciation_drill', icon: '🗣️' },
  { id: 'roleplay_scenario', icon: '🎭' },
  { id: 'debate_partner', icon: '⚖️' },
  { id: 'storytelling', icon: '📖' },
  { id: 'vocabulary_builder', icon: '🧠' },
];

const ALL_ROLES = [...CAREER_ROLES, ...GENERAL_ROLES];

type MobileSheetTab = 'transcript' | 'corrections' | 'vocab';

function loadPrefs(): {
  role: CoachRole;
  voice: string;
  topicId: string;
  customTopic: string;
  vietnameseHints: boolean;
} {
  try {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlRole = params?.get('role') as CoachRole | null;
    const validUrlRole = ALL_ROLES.some((r) => r.id === urlRole) ? urlRole : null;

    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      role: validUrlRole || parsed.role || 'job_interview',
      voice: parsed.voice || 'Aoede',
      topicId: parsed.topicId || 'job_custom_jd',
      customTopic: parsed.customTopic || '',
      vietnameseHints: parsed.vietnameseHints !== undefined ? Boolean(parsed.vietnameseHints) : true,
    };
  } catch {
    return {
      role: 'job_interview',
      voice: 'Aoede',
      topicId: 'job_custom_jd',
      customTopic: '',
      vietnameseHints: true,
    };
  }
}

export default function App() {
  const t = useT();
  const [lang, setLangState] = useLang();
  const isVi = lang === 'vi';

  const [settings, setSettings] = useState<ProviderSettings>(loadProviderSettings);
  const initialPrefs = useMemo(loadPrefs, []);
  const [role, setRole] = useState<CoachRole>(initialPrefs.role);
  const [voice, setVoice] = useState(initialPrefs.voice);
  const [topicId, setTopicId] = useState<string>(initialPrefs.topicId);
  const [customTopicText, setCustomTopicText] = useState<string>(initialPrefs.customTopic);
  const [vietnameseHints, setVietnameseHints] = useState<boolean>(initialPrefs.vietnameseHints);
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(loadInterviewConfig);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isKeyGuideOpen, setIsKeyGuideOpen] = useState(false);
  const [quickPresetId, setQuickPresetId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showShadowStudio, setShowShadowStudio] = useState<boolean>(
    initialPrefs.role === 'shadowing_coach' || initialPrefs.role === 'pronunciation_drill',
  );
  const [showPhraseBooster, setShowPhraseBooster] = useState<boolean>(false);
  const [showQuickHint, setShowQuickHint] = useState<boolean>(false);
  const [pinnedShadowText, setPinnedShadowText] = useState<string | null>(null);

  // Mobile sheet state
  const [mobileTab, setMobileTab] = useState<MobileSheetTab>('transcript');
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState<boolean>(false);

  // PWA install prompt
  const [deferredPwaPrompt, setDeferredPwaPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [pwaInstallHint, setPwaInstallHint] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkStandalone = () => {
      const standalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        window.parent !== window;
      setIsStandalone(standalone);
    };
    checkStandalone();

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPwaPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredPwaPrompt(null);
      setIsStandalone(true);
      setPwaInstallHint(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPwaPrompt) {
      deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        setDeferredPwaPrompt(null);
      }
      return;
    }
    setPwaInstallHint(
      isVi
        ? '📲 Để cài trên Android Chrome: chạm menu (⋮) ở góc trên phải → chọn "Cài đặt ứng dụng" hoặc "Thêm vào Màn hình chính".'
        : '📲 To install on Android Chrome: tap the browser menu (⋮) → "Install App" or "Add to Home Screen".',
    );
  };

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ role, voice, topicId, customTopic: customTopicText, vietnameseHints }),
      );
    } catch {
      // ignore storage errors
    }
  }, [role, voice, topicId, customTopicText, vietnameseHints]);

  const handleInterviewConfigChange = (next: InterviewConfig) => {
    setInterviewConfig(next);
    saveInterviewConfig(next);
  };

  const updateSettings = (next: ProviderSettings) => {
    setSettings(next);
    saveProviderSettings(next);
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'LEITNER_SYNC_PROVIDERS') {
        const current = loadProviderSettings();
        if (e.data.settings && Array.isArray(e.data.settings.providers)) {
          const mergedProviders = [...current.providers];
          for (const rawIncoming of e.data.settings.providers) {
            const incoming = sanitizeProvider(rawIncoming);
            if (!incoming.keys || incoming.keys.length === 0) continue;
            const existingIdx = mergedProviders.findIndex(
              (p) => p.id === incoming.id || (p.kind === incoming.kind && p.baseUrl === incoming.baseUrl),
            );
            if (existingIdx >= 0) {
              const existing = mergedProviders[existingIdx];
              const mergedKeys = Array.from(new Set([...existing.keys, ...incoming.keys]));
              mergedProviders[existingIdx] = sanitizeProvider({ ...existing, keys: mergedKeys });
            } else {
              mergedProviders.push(incoming);
            }
          }
          const nextSettings: ProviderSettings = {
            providers: mergedProviders,
            voiceProviderId:
              current.voiceProviderId && mergedProviders.some((p) => p.id === current.voiceProviderId)
                ? current.voiceProviderId
                : mergedProviders.find((p) => isVoiceCapable(p.kind))?.id ?? null,
            reportProviderId:
              current.reportProviderId && mergedProviders.some((p) => p.id === current.reportProviderId)
                ? current.reportProviderId
                : mergedProviders[0]?.id ?? null,
          };
          saveProviderSettings(nextSettings);
          setSettings(loadProviderSettings());
        } else {
          setSettings(current);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const {
    phase,
    sessionMode,
    isConnected,
    error,
    clearError,
    notice,
    clearNotice,
    isTalking,
    isProcessing,
    isPaused,
    togglePause,
    isMuted,
    toggleMute,
    micVolume,
    aiVolume,
    vocabCards,
    addFlashcard,
    clearVocab,
    deleteVocabCard,
    historyEntries,
    clearHistory,
    openHistoricalReport,
    feedbackLogs,
    transcript,
    sessionSeconds,
    stats,
    showSummary,
    setShowSummary,
    report,
    reportStatus,
    startSession,
    sendTextMessage,
    endSession,
  } = useGeminiLive(settings, updateSettings);

  const handleWipeAllData = () => {
    try {
      localStorage.removeItem('speakai_providers');
      localStorage.removeItem('gemini_api_key');
      localStorage.removeItem(VOCAB_STORAGE_KEY);
      localStorage.removeItem(HISTORY_STORAGE_KEY);
      localStorage.removeItem(INTERVIEW_CONFIG_STORAGE_KEY);
      localStorage.removeItem(PREFS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    updateSettings({ providers: [], voiceProviderId: null, reportProviderId: null });
    clearVocab();
    clearHistory();
    setIsSettingsOpen(false);
    setPwaInstallHint(t('settings.wipeDone'));
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'SPEAKAI_VOCAB_SYNC', cards: vocabCards }, '*');
      }
    } catch {
      // ignore cross-frame errors
    }
  }, [vocabCards]);

  const handleRoleChange = (nextRole: CoachRole) => {
    setRole(nextRole);
    if (nextRole === 'shadowing_coach' || nextRole === 'pronunciation_drill') {
      setShowShadowStudio(true);
    }
    const nextCats = getSuggestedCategoriesForRole(nextRole);
    const nextAvailable = PRACTICE_TOPICS.filter((tp) => nextCats.includes(tp.category));
    if (topicId !== 'custom' && !nextAvailable.some((tp) => tp.id === topicId)) {
      const preferred = nextAvailable.find((tp) => tp.id !== 'free') || nextAvailable[0];
      setTopicId(preferred ? preferred.id : 'free');
    }
  };

  const allowedCategories = getSuggestedCategoriesForRole(role);
  const availableTopics = PRACTICE_TOPICS.filter((tp) => allowedCategories.includes(tp.category));
  const selectedTopic =
    topicId === 'custom'
      ? buildCustomTopic(customTopicText)
      : availableTopics.find((tp) => tp.id === topicId) || PRACTICE_TOPICS[0];

  const getActiveTopicTitle = () => {
    if (role === 'job_interview' && interviewConfig.position.trim()) {
      return `${interviewConfig.position.trim()} (${interviewConfig.targetLevel})`;
    }
    return selectedTopic.id === 'free'
      ? undefined
      : isVi
      ? selectedTopic.titleVi || selectedTopic.title
      : selectedTopic.title;
  };

  const buildEffectivePrompt = () => {
    if (role === 'job_interview') {
      const customBrief = buildInterviewPrompt(interviewConfig);
      return selectedTopic.prompt ? `${customBrief}\n\n${selectedTopic.prompt}` : customBrief;
    }
    return selectedTopic.prompt;
  };

  const sessionOptions = {
    vietnameseHints,
    speechSpeed: role === 'job_interview' ? interviewConfig.speechSpeed : 1.0,
    interviewConfig: role === 'job_interview' ? interviewConfig : undefined,
  };

  const handleStart = () => {
    startSession(role, voice, buildEffectivePrompt(), getActiveTopicTitle(), 'voice', sessionOptions);
  };

  const handleStartTextChat = () => {
    setMobileTab('transcript');
    setMobileSheetExpanded(true);
    startSession(role, voice, buildEffectivePrompt(), getActiveTopicTitle(), 'text', sessionOptions);
  };

  const handleSendText = (text: string) => {
    sendTextMessage(text, role, voice, buildEffectivePrompt(), getActiveTopicTitle(), sessionOptions);
  };

  const handleShadowFromTranscript = (text: string) => {
    setPinnedShadowText(text);
    setShowShadowStudio(true);
  };

  const lastCoachQuestion = useMemo(() => {
    const found = [...transcript].reverse().find((e) => e.role === 'model' && e.text.trim().length > 0);
    return found?.text;
  }, [transcript]);

  const minutes = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
  const seconds = String(sessionSeconds % 60).padStart(2, '0');
  const voiceCapableProviders = settings.providers.filter((p) => isVoiceCapable(p.kind));
  const hasReportAvailable =
    stats.durationSeconds > 0 || transcript.length > 0 || report !== null || historyEntries.length > 0;

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col justify-between px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-28 lg:pb-6 max-w-6xl mx-auto w-full overflow-x-hidden">
      {/* HEADER */}
      <header className="flex items-center justify-between pb-3 border-b border-slate-800/80 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./icon.svg"
            alt="SpeakAI Coach"
            className="w-9 h-9 rounded-xl shadow-lg shadow-indigo-600/30 select-none shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
              SpeakAI Coach
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              {t('header.roleLine', { role: t(`roles.${role}`), voice })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isConnected && (
            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-2.5 py-1.5 rounded-full text-xs font-mono text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              {minutes}:{seconds}
            </div>
          )}

          {!isStandalone && (
            <button
              onClick={handleInstallPwa}
              className="hidden sm:flex min-h-[40px] items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-200 transition text-xs font-semibold"
              title={t('header.installTitle')}
            >
              <Download className="w-4 h-4 text-indigo-400" />
              <span>{t('header.install')}</span>
            </button>
          )}

          {voiceCapableProviders.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 bg-surface border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs">
              <Server className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <select
                value={settings.voiceProviderId ?? ''}
                disabled={isConnected || phase === 'connecting'}
                onChange={(e) => {
                  const id = e.target.value || null;
                  updateSettings({ ...settings, voiceProviderId: id, reportProviderId: id ?? settings.reportProviderId });
                }}
                aria-label="Active Voice Provider"
                className="bg-transparent text-slate-200 font-medium outline-none text-xs max-w-[140px] truncate cursor-pointer disabled:opacity-60"
              >
                {voiceCapableProviders.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-slate-200">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => setIsKeyGuideOpen(true)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 transition text-xs font-semibold"
            title={t('header.freeKeysTitle')}
          >
            <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="hidden sm:inline">{t('header.freeKeys')}</span>
          </button>

          <button
            onClick={() => setIsHistoryOpen(true)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-surface border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition text-xs font-medium"
            title={t('history.title')}
          >
            <History className="w-4 h-4 text-indigo-400" />
            {historyEntries.length > 0 && (
              <span className="px-1.5 rounded-full bg-indigo-600/30 text-indigo-300 text-[10px] font-bold">
                {historyEntries.length}
              </span>
            )}
          </button>

          {/* Quick VI | EN toggle */}
          <div className="flex items-center rounded-xl bg-surface border border-slate-800 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLangState('vi')}
              className={`px-2 py-1.5 rounded-lg transition ${
                isVi ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
              aria-label="Tiếng Việt"
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLangState('en')}
              className={`px-2 py-1.5 rounded-lg transition ${
                !isVi ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
              aria-label="English"
            >
              EN
            </button>
          </div>

          <button
            onClick={() => setIsSettingsOpen(true)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-surface border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition"
            title={t('settings.title')}
            aria-label={t('settings.title')}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MAIN */}
      <main className="flex-1 flex flex-col items-center gap-4 my-3 sm:my-4 w-full">
        {/* Welcome Banner when no API key is configured yet */}
        {settings.providers.length === 0 && (
          <div className="w-full bg-gradient-to-r from-indigo-950/80 via-slate-900 to-emerald-950/60 border border-indigo-500/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-white">{t('welcome.title')}</h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t('welcome.subtitle')}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                onClick={() => setIsKeyGuideOpen(true)}
                className="min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
              >
                {t('welcome.getFreeKey')}
              </button>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs sm:text-sm font-semibold transition"
              >
                {t('welcome.openSettings')}
              </button>
            </div>
          </div>
        )}

        {/* Mode Selector — Featured Interview & Workplace + General */}
        <div className="w-full space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-indigo-300 font-semibold">
              <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
              <span>{t('mode.careerGroup')}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {/* Toggle Vietnamese Hints during conversation */}
              <button
                type="button"
                onClick={() => setVietnameseHints((v) => !v)}
                className={`min-h-[34px] flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition ${
                  vietnameseHints
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-surface border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{vietnameseHints ? t('actions.viHintOn') : t('actions.viHintOff')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowShadowStudio((v) => !v)}
                className={`hidden sm:flex min-h-[34px] items-center gap-1.5 px-2.5 py-1 rounded-xl border transition text-xs font-medium ${
                  showShadowStudio
                    ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                    : 'bg-surface border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Headphones className="w-3.5 h-3.5 text-indigo-400" />
                <span>{t('shadow.toggleBtn')}</span>
              </button>
            </div>
          </div>

          {/* Featured 2 Career Buttons + Horizontal General Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {CAREER_ROLES.map((r) => {
              const active = role === r.id;
              return (
                <button
                  key={r.id}
                  disabled={isConnected || phase === 'connecting'}
                  onClick={() => handleRoleChange(r.id)}
                  className={`min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition border disabled:opacity-60 ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-400 shadow-md shadow-indigo-600/25'
                      : 'bg-indigo-950/40 text-indigo-200 hover:text-white border-indigo-500/35 hover:border-indigo-400/60'
                  }`}
                >
                  <span>{r.icon}</span>
                  <span>{t(`roles.${r.id}`)}</span>
                </button>
              );
            })}

            <div className="w-px h-6 bg-slate-800 shrink-0 mx-0.5" />

            {GENERAL_ROLES.map((r) => {
              const active = role === r.id;
              return (
                <button
                  key={r.id}
                  disabled={isConnected || phase === 'connecting'}
                  onClick={() => handleRoleChange(r.id)}
                  className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition border disabled:opacity-60 ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20'
                      : 'bg-surface/90 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span>{r.icon}</span>
                  <span>{t(`roles.${r.id}`)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Interview Setup Panel (shown for Job Interview mode when idle) */}
        {role === 'job_interview' && !isConnected && phase !== 'connecting' && (
          <InterviewSetupPanel
            config={interviewConfig}
            onChange={handleInterviewConfigChange}
          />
        )}

        {/* Quick Hint ("Bí ý") Drawer */}
        {showQuickHint && (
          <QuickHintDrawer
            isOpen={showQuickHint}
            onClose={() => setShowQuickHint(false)}
            role={role}
            topicId={selectedTopic.id}
            interviewConfig={role === 'job_interview' ? interviewConfig : undefined}
            lastCoachQuestion={lastCoachQuestion}
          />
        )}

        {/* Phrase Bank Drawer (1-tap Workplace / Interview / General phrases) */}
        {showPhraseBooster && (
          <PhraseBooster role={role} onClose={() => setShowPhraseBooster(false)} />
        )}

        {/* Shadowing Studio */}
        {showShadowStudio && (
          <ShadowingStudio
            transcript={transcript}
            externalTargetText={pinnedShadowText}
            onClearExternalTarget={() => setPinnedShadowText(null)}
          />
        )}

        {/* CORE STAGE: Desktop 3-col, Mobile Focused Orb */}
        <div className="w-full flex flex-col lg:flex-row items-center lg:items-stretch justify-around gap-5 lg:gap-6">
          {/* Desktop Left: Live Corrections */}
          <div className="hidden lg:block lg:w-1/3 h-96">
            <LiveFeedbackPanel logs={feedbackLogs} />
          </div>

          {/* Center: Topic + Orb + Desktop Controls */}
          <div className="flex flex-col items-center justify-center w-full max-w-md">
            {/* Topic selector (compact when connected) */}
            {(!isConnected || selectedTopic.cueBullets) && (
              <div className="w-full mb-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-400 font-medium mb-1">
                  <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                  {t('topic.label')}
                </label>
                <select
                  value={selectedTopic.id}
                  disabled={isConnected || phase === 'connecting'}
                  onChange={(e) => setTopicId(e.target.value)}
                  className="w-full min-h-[44px] bg-surface border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500 disabled:opacity-60 transition"
                >
                  {availableTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {isVi ? tp.titleVi || tp.title : tp.title}
                    </option>
                  ))}
                  <option value="custom">{t('topic.customOption')}</option>
                </select>

                {topicId === 'custom' && (
                  <input
                    type="text"
                    value={customTopicText}
                    disabled={isConnected || phase === 'connecting'}
                    onChange={(e) => setCustomTopicText(e.target.value)}
                    placeholder={t('topic.customPlaceholder')}
                    className="mt-2 w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                )}
              </div>
            )}

            <CueCardWidget topic={selectedTopic} />

            <VisualizerOrb
              phase={phase}
              isConnected={isConnected}
              isAiTalking={isTalking}
              isProcessing={isProcessing}
              isPaused={isPaused}
              aiVolume={aiVolume}
              micVolume={micVolume}
              isMuted={isMuted}
            />

            {/* Desktop Inline Controls (hidden on mobile where thumb-zone bottom bar takes over) */}
            <div className="hidden lg:flex mt-2 items-center gap-2 flex-wrap justify-center">
              {!isConnected && phase !== 'connecting' ? (
                <>
                  <button
                    onClick={handleStart}
                    className="min-h-[48px] flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition active:scale-95"
                  >
                    <Mic className="w-4 h-4" />
                    {t('actions.start')}
                  </button>
                  <button
                    onClick={handleStartTextChat}
                    className="min-h-[48px] flex items-center gap-2 px-4 py-3 rounded-2xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-200 font-semibold text-xs transition"
                    title={t('actions.textChatTitle')}
                  >
                    <MessageSquareText className="w-4 h-4 text-violet-400" />
                    {t('actions.textChat')}
                  </button>
                  <button
                    onClick={() => setShowPhraseBooster((v) => !v)}
                    className="min-h-[48px] flex items-center gap-1.5 px-3.5 py-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 font-semibold text-xs transition"
                  >
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    {t('actions.phraseBank')}
                  </button>
                  {hasReportAvailable && (
                    <button
                      onClick={() => {
                        if (stats.durationSeconds > 0 || transcript.length > 0 || report !== null) {
                          setShowSummary(true);
                        } else if (historyEntries.length > 0) {
                          openHistoricalReport(historyEntries[0]);
                        }
                      }}
                      className="min-h-[48px] flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs transition"
                    >
                      <BarChart3 className="w-4 h-4 text-emerald-400" />
                      {t('actions.viewReport')}
                    </button>
                  )}
                </>
              ) : phase === 'connecting' ? (
                <button
                  disabled
                  className="min-h-[48px] flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-indigo-600/50 text-white/80 font-semibold text-sm cursor-wait"
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('actions.connecting')}
                </button>
              ) : (
                <>
                  {sessionMode === 'voice' && (
                    <>
                      <button
                        onClick={toggleMute}
                        className={`min-h-[48px] flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl font-semibold text-xs border transition ${
                          isMuted
                            ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                            : 'bg-surface hover:bg-slate-800 text-slate-200 border-slate-700'
                        }`}
                      >
                        {isMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                        {isMuted ? t('actions.unmute') : t('actions.mute')}
                      </button>
                      <button
                        onClick={togglePause}
                        className={`min-h-[48px] flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl font-semibold text-xs border transition ${
                          isPaused
                            ? 'bg-amber-500/25 text-amber-200 border-amber-500/50'
                            : 'bg-surface hover:bg-slate-800 text-slate-200 border-slate-700'
                        }`}
                      >
                        {isPaused ? <Play className="w-4 h-4 text-amber-300" /> : <Pause className="w-4 h-4 text-slate-300" />}
                        {isPaused ? t('actions.resume') : t('actions.pause')}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowQuickHint((v) => !v)}
                    className={`min-h-[48px] flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl font-semibold text-xs border transition ${
                      showQuickHint
                        ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    {t('actions.quickHint')}
                  </button>
                  <button
                    onClick={() => setShowPhraseBooster((v) => !v)}
                    className="min-h-[48px] flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 font-semibold text-xs transition"
                  >
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    {t('actions.phraseBank')}
                  </button>
                  <button
                    onClick={endSession}
                    className="min-h-[48px] flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm shadow-xl shadow-rose-600/30 transition"
                  >
                    <PhoneOff className="w-4 h-4" />
                    {t('actions.end')}
                  </button>
                </>
              )}
            </div>

            {pwaInstallHint && (
              <button
                onClick={() => setPwaInstallHint(null)}
                className="mt-3 flex items-center gap-2 text-xs text-indigo-200 bg-indigo-500/15 border border-indigo-500/35 px-3 py-2 rounded-xl max-w-md text-start"
              >
                <Download className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>{pwaInstallHint}</span>
              </button>
            )}

            {error && (
              <button
                onClick={clearError}
                className="mt-3 flex items-start gap-2 text-xs text-rose-200 bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 rounded-xl hover:bg-rose-500/20 transition max-w-md text-start leading-relaxed"
                title={t('dismiss')}
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </button>
            )}

            {notice && !error && (
              <button
                onClick={clearNotice}
                className="mt-3 flex items-start gap-2 text-xs text-emerald-200 bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2 rounded-xl hover:bg-emerald-500/20 transition max-w-md text-start leading-relaxed"
                title={t('dismiss')}
              >
                <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </button>
            )}

            <p className="text-xs text-slate-400 mt-2.5 text-center px-2">
              {isConnected ? t('caption.live') : t('caption.idle')}
            </p>
          </div>

          {/* Desktop Right: Vocab Flashcards */}
          <div className="hidden lg:block lg:w-1/3 h-96">
            <VocabCardList cards={vocabCards} onClear={clearVocab} onDeleteCard={deleteVocabCard} />
          </div>
        </div>

        {/* MOBILE COLLAPSIBLE TABBED SHEET (Transcript | Corrections | Flashcards) */}
        <div className="w-full lg:hidden bg-surface/90 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="flex items-center justify-between gap-1 p-1.5 border-b border-slate-800/80">
            <div className="flex items-center gap-1 flex-1 min-w-0">
              {(
                [
                  { id: 'transcript', label: `${t('mobile.tabTranscript')} (${transcript.length})` },
                  { id: 'corrections', label: `${t('mobile.tabCorrections')} (${feedbackLogs.length})` },
                  { id: 'vocab', label: `${t('mobile.tabVocab')} (${vocabCards.length})` },
                ] as { id: MobileSheetTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMobileTab(tab.id);
                    setMobileSheetExpanded(true);
                  }}
                  className={`min-h-[40px] flex-1 px-2 py-1.5 rounded-xl text-xs font-semibold truncate transition ${
                    mobileTab === tab.id && mobileSheetExpanded
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setMobileSheetExpanded((v) => !v)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
              aria-label={mobileSheetExpanded ? t('mobile.collapseSheet') : t('mobile.expandSheet')}
            >
              {mobileSheetExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>

          {mobileSheetExpanded && (
            <div className="p-2">
              {mobileTab === 'transcript' && (
                <TranscriptPanel
                  entries={transcript}
                  sessionSeconds={sessionSeconds}
                  onShadowSentence={handleShadowFromTranscript}
                  onSendText={handleSendText}
                  isConnected={isConnected}
                  isConnecting={phase === 'connecting'}
                  sessionMode={sessionMode}
                />
              )}
              {mobileTab === 'corrections' && <LiveFeedbackPanel logs={feedbackLogs} compact />}
              {mobileTab === 'vocab' && (
                <VocabCardList cards={vocabCards} onClear={clearVocab} onDeleteCard={deleteVocabCard} />
              )}
            </div>
          )}
        </div>

        {/* DESKTOP TRANSCRIPT PANEL */}
        <div className="hidden lg:block w-full">
          <TranscriptPanel
            entries={transcript}
            sessionSeconds={sessionSeconds}
            onShadowSentence={handleShadowFromTranscript}
            onSendText={handleSendText}
            isConnected={isConnected}
            isConnecting={phase === 'connecting'}
            sessionMode={sessionMode}
          />
        </div>
      </main>

      {/* DESKTOP FOOTER */}
      <footer className="hidden lg:block text-center text-xs text-slate-500 pt-4 border-t border-slate-800/80">
        {t('footer')}
      </footer>

      {/* MOBILE THUMB-ZONE FIXED BOTTOM ACTION BAR (min 48x48px touch targets + safe-area-inset-bottom) */}
      <nav
        aria-label="Mobile Session Controls"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/90 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {!isConnected && phase !== 'connecting' ? (
          <div className="flex items-center gap-2 max-w-md mx-auto">
            <button
              onClick={handleStart}
              className="min-h-[50px] flex-1 flex items-center justify-center gap-2 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition"
            >
              <Mic className="w-5 h-5" />
              <span>{t('actions.start')}</span>
            </button>
            <button
              onClick={handleStartTextChat}
              className="min-h-[50px] min-w-[50px] flex flex-col items-center justify-center px-3 rounded-2xl bg-violet-600/20 border border-violet-500/40 text-violet-200 text-[10px] font-semibold transition"
              title={t('actions.textChat')}
            >
              <MessageSquareText className="w-4 h-4 text-violet-400" />
              <span className="mt-0.5">{t('actions.textChat')}</span>
            </button>
            <button
              onClick={() => setShowPhraseBooster((v) => !v)}
              className={`min-h-[50px] min-w-[50px] flex flex-col items-center justify-center px-3 rounded-2xl border text-[10px] font-semibold transition ${
                showPhraseBooster
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-surface border-slate-800 text-slate-300'
              }`}
            >
              <Lightbulb className="w-4 h-4 text-amber-400" />
              <span className="mt-0.5">{t('actions.phraseBank')}</span>
            </button>
            {hasReportAvailable && (
              <button
                onClick={() => {
                  if (stats.durationSeconds > 0 || transcript.length > 0 || report !== null) {
                    setShowSummary(true);
                  } else if (historyEntries.length > 0) {
                    openHistoricalReport(historyEntries[0]);
                  }
                }}
                className="min-h-[50px] min-w-[50px] flex flex-col items-center justify-center px-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold transition"
              >
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                <span className="mt-0.5">{isVi ? 'Báo cáo' : 'Report'}</span>
              </button>
            )}
          </div>
        ) : phase === 'connecting' ? (
          <div className="max-w-md mx-auto">
            <button
              disabled
              className="min-h-[50px] w-full flex items-center justify-center gap-2 rounded-2xl bg-indigo-600/50 text-white font-semibold text-sm cursor-wait"
            >
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{t('actions.connecting')}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-1.5 max-w-md mx-auto">
            <button
              onClick={toggleMute}
              disabled={sessionMode === 'text'}
              className={`min-h-[50px] flex flex-col items-center justify-center rounded-2xl border text-[10px] font-semibold transition disabled:opacity-40 ${
                isMuted
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                  : 'bg-surface border-slate-700 text-slate-200'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              <span className="mt-0.5">{isMuted ? t('actions.unmute') : t('actions.mute')}</span>
            </button>

            <button
              onClick={togglePause}
              disabled={sessionMode === 'text'}
              className={`min-h-[50px] flex flex-col items-center justify-center rounded-2xl border text-[10px] font-semibold transition disabled:opacity-40 ${
                isPaused
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-surface border-slate-700 text-slate-200'
              }`}
            >
              {isPaused ? <Play className="w-4 h-4 text-amber-300" /> : <Pause className="w-4 h-4 text-slate-300" />}
              <span className="mt-0.5">{isPaused ? t('actions.resume') : t('actions.pause')}</span>
            </button>

            <button
              onClick={() => setShowQuickHint((v) => !v)}
              className={`min-h-[50px] flex flex-col items-center justify-center rounded-2xl border text-[10px] font-semibold transition ${
                showQuickHint
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
              }`}
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="mt-0.5">{isVi ? 'Bí ý' : 'Hint'}</span>
            </button>

            <button
              onClick={() => setShowPhraseBooster((v) => !v)}
              className={`min-h-[50px] flex flex-col items-center justify-center rounded-2xl border text-[10px] font-semibold transition ${
                showPhraseBooster
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-surface border-slate-700 text-amber-200'
              }`}
            >
              <Lightbulb className="w-4 h-4 text-amber-400" />
              <span className="mt-0.5">{t('actions.phraseBank')}</span>
            </button>

            <button
              onClick={endSession}
              className="min-h-[50px] flex flex-col items-center justify-center rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold shadow-lg shadow-rose-600/30 transition"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="mt-0.5">{t('actions.end')}</span>
            </button>
          </div>
        )}
      </nav>

      {/* MODALS */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSettingsChange={updateSettings}
        role={role}
        onSelectRole={handleRoleChange}
        voice={voice}
        onSelectVoice={setVoice}
        onOpenFreeKeyGuide={() => setIsKeyGuideOpen(true)}
        onWipeAllData={handleWipeAllData}
        initialPresetId={quickPresetId}
        onConsumeInitialPreset={() => setQuickPresetId(null)}
      />

      <FreeKeyGuideModal
        isOpen={isKeyGuideOpen}
        onClose={() => setIsKeyGuideOpen(false)}
        onQuickSelectPreset={(presetId) => {
          setQuickPresetId(presetId);
          setIsSettingsOpen(true);
        }}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        entries={historyEntries}
        onClearHistory={clearHistory}
        onSelectEntry={(entry) => {
          setIsHistoryOpen(false);
          openHistoricalReport(entry);
        }}
      />

      <SessionSummaryModal
        isOpen={showSummary}
        onClose={() => setShowSummary(false)}
        role={role}
        stats={stats}
        report={report}
        reportStatus={reportStatus}
        transcript={transcript}
        feedbackLogs={feedbackLogs}
        vocabCards={vocabCards}
        onSaveFlashcard={addFlashcard}
      />
    </div>
  );
}
