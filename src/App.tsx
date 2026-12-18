import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGeminiLive, VOCAB_STORAGE_KEY, HISTORY_STORAGE_KEY } from './hooks/useGeminiLive';
import { BottomNav } from './components/BottomNav';
import { HomeTab } from './components/HomeTab';
import { PracticeTab } from './components/PracticeTab';
import { JourneyTab } from './components/JourneyTab';
import { ProgressTab } from './components/ProgressTab';
import { PlacementModal } from './components/PlacementModal';
import { RoadmapModal } from './components/RoadmapModal';
import { OnboardingModal } from './components/OnboardingModal';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { FreeKeyGuideModal } from './components/FreeKeyGuideModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { HistoryModal } from './components/HistoryModal';
import { ConfettiBurst } from './components/FluentlyEffects';
import {
  AppTab,
  AuthUserProfile,
  CoachRole,
  DailyGoalMinutes,
  FocusGoalId,
  GamificationState,
  InterviewConfig,
  LearningRoadmap,
  OnboardingProfile,
  PlacementReport,
  ProviderSettings,
  RoadmapTask,
  SpeechAnalysisEntry,
  SupportLevel,
  ThemeMode,
} from './types';
import {
  loadProviderSettings,
  saveProviderSettings,
  sanitizeProvider,
  isVoiceCapable,
  findProvider,
} from './services/providers';
import { PRACTICE_TOPICS, buildCustomTopic, getSuggestedCategoriesForRole } from './services/topics';
import {
  INTERVIEW_CONFIG_STORAGE_KEY,
  buildInterviewPrompt,
  loadInterviewConfig,
  saveInterviewConfig,
} from './services/interview-presets';
import {
  PLACEMENT_STORAGE_KEY,
  ROADMAP_STORAGE_KEY,
  SPEECH_ANALYSES_STORAGE_KEY,
  DAILY_GOAL_STORAGE_KEY,
  PLACEMENT_SKIPPED_KEY,
  buildProgressTimeline,
  computeRecurringMistakes,
  computeStudyMetrics,
  getCurrentCefrAndSkills,
  loadDailyGoalMinutes,
  loadPlacementReports,
  loadRoadmap,
  loadSpeechAnalyses,
  saveDailyGoalMinutes,
  savePlacementReport,
  savePlacementReportsList,
  savePlacementSkipped,
  saveRoadmap,
  saveSpeechAnalysesList,
  saveSpeechAnalysis,
} from './services/learning-store';
import {
  adaptRoadmapAfterActivity,
  generateLearningRoadmap,
  markRoadmapTaskCompleted,
  suggestTargetCefr,
} from './services/roadmap-generator';
import {
  GAMIFICATION_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  addActiveSpeakingSeconds,
  applyThemeMode,
  claimQuestReward,
  computeStreakWithFreeze,
  defaultGamificationState,
  defaultOnboardingProfile,
  evaluateAchievements,
  getDailyQuests,
  getTodayActiveMinutes,
  getTotalActiveMinutes,
  getWeekActivityStrip,
  loadGamificationState,
  loadOnboardingProfile,
  loadThemeMode,
  resetDailyQuestsIfNewDay,
  saveGamificationState,
  saveOnboardingProfile,
  saveThemeMode,
} from './services/gamification';
import {
  cefrToSupportLevel,
  loadSupportLevel,
  saveSupportLevel,
} from './services/level-support';
import { subscribeAuthChanges } from './services/firebase';
import {
  CloudLearningSnapshot,
  fetchCloudSnapshot,
  hasLocalGuestData,
  mergeGuestAndCloudSnapshot,
  pushCloudSnapshot,
} from './services/cloud-sync';
import { parseBackupJson, serializeBackup } from './utils/backup';
import { useT, useLang } from './i18n/store';
import {
  Settings,
  KeyRound,
  Download,
  UserCircle2,
  Cloud,
} from 'lucide-react';

const PREFS_STORAGE_KEY = 'speakai_prefs';

const ALL_ROLE_IDS: CoachRole[] = [
  'job_interview',
  'workplace_comm',
  'ielts_examiner',
  'friendly_chat',
  'shadowing_coach',
  'pronunciation_drill',
  'roleplay_scenario',
  'debate_partner',
  'storytelling',
  'vocabulary_builder',
];

function loadPrefs(): {
  role: CoachRole;
  voice: string;
  topicId: string;
  customTopic: string;
  vietnameseHints: boolean;
  fromUrlRole: boolean;
} {
  try {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlRole = params?.get('role') as CoachRole | null;
    const validUrlRole = urlRole && ALL_ROLE_IDS.includes(urlRole) ? urlRole : null;

    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      role: validUrlRole || parsed.role || 'friendly_chat',
      voice: parsed.voice || 'Aoede',
      topicId: parsed.topicId || 'free',
      customTopic: parsed.customTopic || '',
      vietnameseHints: parsed.vietnameseHints !== undefined ? Boolean(parsed.vietnameseHints) : true,
      fromUrlRole: Boolean(validUrlRole),
    };
  } catch {
    return {
      role: 'friendly_chat',
      voice: 'Aoede',
      topicId: 'free',
      customTopic: '',
      vietnameseHints: true,
      fromUrlRole: false,
    };
  }
}

export default function App() {
  const t = useT();
  const [lang, setLangState] = useLang();
  const isVi = lang === 'vi';

  const initialPrefs = useMemo(loadPrefs, []);
  const [activeTab, setActiveTab] = useState<AppTab>(initialPrefs.fromUrlRole ? 'practice' : 'home');
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadThemeMode);
  const [settings, setSettings] = useState<ProviderSettings>(loadProviderSettings);
  const [role, setRole] = useState<CoachRole>(initialPrefs.role);
  const [voice, setVoice] = useState(initialPrefs.voice);
  const [topicId, setTopicId] = useState<string>(initialPrefs.topicId);
  const [customTopicText, setCustomTopicText] = useState<string>(initialPrefs.customTopic);
  const [vietnameseHints, setVietnameseHints] = useState<boolean>(initialPrefs.vietnameseHints);
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(loadInterviewConfig);

  // Fluently Learning, Onboarding, Gamification & Level-Support State
  const [onboarding, setOnboarding] = useState<OnboardingProfile>(loadOnboardingProfile);
  const [gamification, setGamification] = useState<GamificationState>(() => loadGamificationState());
  const [placements, setPlacements] = useState<PlacementReport[]>(loadPlacementReports);
  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(loadRoadmap);
  const [speechAnalyses, setSpeechAnalyses] = useState<SpeechAnalysisEntry[]>(loadSpeechAnalyses);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<DailyGoalMinutes>(loadDailyGoalMinutes);
  const [supportLevel, setSupportLevel] = useState<SupportLevel>(() =>
    loadSupportLevel(loadPlacementReports()[0]?.cefrLevel),
  );
  const [sessionActiveSeconds, setSessionActiveSeconds] = useState<number>(0);
  const [confettiTrigger, setConfettiTrigger] = useState<number>(0);

  // Firebase Auth & Offline-first Cloud Sync State
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [pendingGuestMerge, setPendingGuestMerge] = useState(false);
  const [cloudCacheForMerge, setCloudCacheForMerge] = useState<CloudLearningSnapshot | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');

  // Modals & Drawers
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isKeyGuideOpen, setIsKeyGuideOpen] = useState(false);
  const [quickPresetId, setQuickPresetId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPlacementOpen, setIsPlacementOpen] = useState(false);
  const [isReassessmentMode, setIsReassessmentMode] = useState(false);
  const [isRoadmapOpen, setIsRoadmapOpen] = useState(false);
  const [showShadowStudio, setShowShadowStudio] = useState<boolean>(
    initialPrefs.role === 'shadowing_coach' || initialPrefs.role === 'pronunciation_drill',
  );
  const [showPhraseBooster, setShowPhraseBooster] = useState<boolean>(false);
  const [showQuickHint, setShowQuickHint] = useState<boolean>(false);
  const [pinnedShadowText, setPinnedShadowText] = useState<string | null>(null);

  // PWA install prompt
  const [deferredPwaPrompt, setDeferredPwaPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [pwaInstallHint, setPwaInstallHint] = useState<string | null>(null);

  // Apply theme mode on mount & change
  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  const handleToggleTheme = (mode: ThemeMode) => {
    setThemeMode(mode);
    saveThemeMode(mode);
  };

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
        ? '📲 Cài thủ công trên Android Chrome: bấm menu (⋮) góc trên phải → chọn "Cài đặt ứng dụng" hoặc "Thêm vào Màn hình chính". Trên iOS Safari: bấm Chia sẻ → "Thêm vào MH chính".'
        : '📲 Manual install on Android Chrome: tap menu (⋮) → "Install App" or "Add to Home Screen". On iOS Safari: Share → "Add to Home Screen".',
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

  // Leitner parent iframe sync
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
    replaceVocabCards,
    historyEntries,
    clearHistory,
    replaceHistoryEntries,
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

  // Active Speaking Time Tracker: increments ONLY when user is genuinely speaking!
  const recordActiveSeconds = useCallback((seconds: number) => {
    if (seconds <= 0) return;
    setGamification((prev) => {
      const next = addActiveSpeakingSeconds(prev, seconds);
      saveGamificationState(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isConnected) {
      setSessionActiveSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      const userActivelySpeaking =
        sessionMode === 'voice' && !isPaused && !isMuted && !isTalking && micVolume > 0.04;
      if (userActivelySpeaking) {
        setSessionActiveSeconds((s) => s + 1);
        recordActiveSeconds(1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isConnected, sessionMode, isPaused, isMuted, isTalking, micVolume, recordActiveSeconds]);

  // Compute Streak with Streak Freeze & Achievements
  const streakInfo = useMemo(
    () => computeStreakWithFreeze(gamification, dailyGoalMinutes),
    [gamification, dailyGoalMinutes],
  );

  // Persist streak freeze updates & evaluate achievements
  useEffect(() => {
    const evalRes = evaluateAchievements(
      streakInfo.updatedState,
      streakInfo.streakDays,
      placements,
      historyEntries,
    );
    const changed =
      evalRes.newlyUnlocked.length > 0 ||
      streakInfo.usedFreezeToday ||
      evalRes.state.streakFreezes !== gamification.streakFreezes ||
      evalRes.state.lastFreezeAwardMilestone !== gamification.lastFreezeAwardMilestone;

    if (changed) {
      setGamification(evalRes.state);
      saveGamificationState(evalRes.state);
      if (evalRes.newlyUnlocked.length > 0) {
        setConfettiTrigger((c) => c + 1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streakInfo.streakDays, placements.length, historyEntries.length]);

  const todayActiveMinutes = useMemo(() => getTodayActiveMinutes(gamification), [gamification]);
  const totalActiveMinutes = useMemo(() => getTotalActiveMinutes(gamification), [gamification]);
  const weekStrip = useMemo(
    () => getWeekActivityStrip(gamification, dailyGoalMinutes),
    [gamification, dailyGoalMinutes],
  );
  const dailyQuests = useMemo(
    () => getDailyQuests(gamification, dailyGoalMinutes),
    [gamification, dailyGoalMinutes],
  );

  // Build snapshot helper for Firebase Cloud Sync (NEVER includes API keys!)
  const buildLocalSnapshot = useCallback(
    (): CloudLearningSnapshot => ({
      schemaVersion: 1,
      updatedAtIso: new Date().toISOString(),
      onboarding,
      dailyGoalMinutes,
      placements,
      roadmap,
      history: historyEntries,
      speechAnalyses,
      vocabCards,
      gamification,
    }),
    [onboarding, dailyGoalMinutes, placements, roadmap, historyEntries, speechAnalyses, vocabCards, gamification],
  );

  const applySnapshotToLocal = useCallback(
    (snap: CloudLearningSnapshot) => {
      setOnboarding(snap.onboarding);
      saveOnboardingProfile(snap.onboarding);
      setDailyGoalMinutes(snap.dailyGoalMinutes);
      saveDailyGoalMinutes(snap.dailyGoalMinutes);
      setPlacements(snap.placements);
      savePlacementReportsList(snap.placements);
      setRoadmap(snap.roadmap);
      saveRoadmap(snap.roadmap);
      replaceHistoryEntries(snap.history);
      setSpeechAnalyses(snap.speechAnalyses);
      saveSpeechAnalysesList(snap.speechAnalyses);
      replaceVocabCards(snap.vocabCards);
      setGamification(snap.gamification);
      saveGamificationState(snap.gamification);
    },
    [replaceHistoryEntries, replaceVocabCards],
  );

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsub = subscribeAuthChanges(async (user) => {
      setAuthUser(user);
      if (!user) {
        setPendingGuestMerge(false);
        setSyncStatus('idle');
        return;
      }
      try {
        setSyncStatus('syncing');
        const cloud = await fetchCloudSnapshot(user.uid);
        const local = buildLocalSnapshot();
        if (hasLocalGuestData(local) && cloud) {
          setCloudCacheForMerge(cloud);
          setPendingGuestMerge(true);
          setSyncStatus('idle');
        } else if (cloud && !hasLocalGuestData(local)) {
          applySnapshotToLocal(cloud);
          setSyncStatus('synced');
        } else {
          await pushCloudSnapshot(user.uid, local);
          setSyncStatus('synced');
        }
      } catch {
        setSyncStatus('error');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offline-first debounced background sync to Firestore whenever signed in
  const syncTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!authUser || authUser.isGuest || pendingGuestMerge) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        await pushCloudSnapshot(authUser.uid, buildLocalSnapshot());
        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    }, 1800);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [authUser, pendingGuestMerge, buildLocalSnapshot]);

  const handleConfirmMergeGuestToCloud = async () => {
    if (!authUser) return;
    const merged = mergeGuestAndCloudSnapshot(buildLocalSnapshot(), cloudCacheForMerge);
    applySnapshotToLocal(merged);
    setPendingGuestMerge(false);
    try {
      setSyncStatus('syncing');
      await pushCloudSnapshot(authUser.uid, merged);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  const handleSkipGuestMerge = () => {
    if (cloudCacheForMerge) {
      applySnapshotToLocal(cloudCacheForMerge);
    }
    setPendingGuestMerge(false);
    setSyncStatus('synced');
  };

  const handleForceSyncNow = async () => {
    if (!authUser) return;
    try {
      setSyncStatus('syncing');
      await pushCloudSnapshot(authUser.uid, buildLocalSnapshot());
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  // Adaptive Roadmap: auto-mark today's task done & inject recurring mistakes when a new session is recorded
  const prevHistoryCountRef = useRef<number>(historyEntries.length);
  useEffect(() => {
    if (historyEntries.length > prevHistoryCountRef.current && roadmap) {
      const latest = historyEntries[0];
      const mistakeNotes = (latest?.feedbackLogs || [])
        .map((f) => f.explanation || f.userSpoke)
        .filter(Boolean)
        .slice(0, 3);
      const updated = adaptRoadmapAfterActivity(roadmap, {
        action:
          latest?.role === 'shadowing_coach'
            ? 'shadowing'
            : latest?.role === 'pronunciation_drill'
              ? 'pronunciation'
              : 'voice_session',
        role: latest?.role,
        newMistakeNotes: mistakeNotes,
      });
      setRoadmap(updated);
      saveRoadmap(updated);
    }
    prevHistoryCountRef.current = historyEntries.length;
  }, [historyEntries, roadmap]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'SPEAKAI_VOCAB_SYNC', cards: vocabCards }, '*');
      }
    } catch {
      // ignore cross-frame errors
    }
  }, [vocabCards]);

  // Derived Fluently analytics
  const studyMetrics = useMemo(
    () => computeStudyMetrics(historyEntries, speechAnalyses, placements),
    [historyEntries, speechAnalyses, placements],
  );
  const progressTimeline = useMemo(
    () => buildProgressTimeline(historyEntries, placements, speechAnalyses),
    [historyEntries, placements, speechAnalyses],
  );
  const recurringMistakes = useMemo(
    () => computeRecurringMistakes(historyEntries, speechAnalyses, placements),
    [historyEntries, speechAnalyses, placements],
  );
  const currentLevelInfo = useMemo(
    () => getCurrentCefrAndSkills(placements, progressTimeline),
    [placements, progressTimeline],
  );

  const reportProvider = useMemo(
    () =>
      findProvider(settings, settings.reportProviderId) ||
      findProvider(settings, settings.voiceProviderId) ||
      settings.providers[0] ||
      null,
    [settings],
  );

  const handleRoleChange = (nextRole: CoachRole) => {
    setRole(nextRole);
    if (nextRole === 'shadowing_coach' || nextRole === 'pronunciation_drill') {
      setShowShadowStudio(true);
    }
    const nextCats = getSuggestedCategoriesForRole(nextRole);
    const nextAvailable = PRACTICE_TOPICS.filter((tp) => nextCats.includes(tp.category));
    if (topicId !== 'custom_topic' && !nextAvailable.some((tp) => tp.id === topicId)) {
      const preferred = nextAvailable.find((tp) => tp.id !== 'free') || nextAvailable[0];
      setTopicId(preferred ? preferred.id : 'free');
    }
  };

  const allowedCategories = getSuggestedCategoriesForRole(role);
  const availableTopics = PRACTICE_TOPICS.filter((tp) => allowedCategories.includes(tp.category));
  const selectedTopic =
    topicId === 'custom_topic'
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
    const interestsList = [...onboarding.interests, onboarding.customInterest].filter(Boolean).join(', ');
    const recentMistakeNote =
      recurringMistakes.length > 0
        ? `User's recent recurring mistake to gently weave in for practice: "${recurringMistakes[0].pattern}".`
        : '';
    const personaNote = `You are ${onboarding.tutorName}, a warm Fluently-style AI English speaking coach. User interests: ${interestsList || 'daily life & career'}. Correction style: ${onboarding.correctionStyle === 'gentle_end_of_turn' ? 'gentle brief tip at end of turn' : 'save corrections for end of session to preserve flow'}. ${recentMistakeNote}`;

    if (role === 'job_interview') {
      const customBrief = buildInterviewPrompt(interviewConfig);
      return `${personaNote}\n\n${selectedTopic.prompt ? `${customBrief}\n\n${selectedTopic.prompt}` : customBrief}`;
    }
    return selectedTopic.prompt ? `${personaNote}\n\n${selectedTopic.prompt}` : personaNote;
  };

  const sessionOptions = {
    vietnameseHints,
    speechSpeed: role === 'job_interview' ? interviewConfig.speechSpeed : onboarding.speechSpeed,
    interviewConfig: role === 'job_interview' ? interviewConfig : undefined,
  };

  const handleStartVoice = () => {
    setActiveTab('practice');
    startSession(role, voice, buildEffectivePrompt(), getActiveTopicTitle(), 'voice', sessionOptions);
  };

  const handleStartTextChat = () => {
    setActiveTab('practice');
    startSession(role, voice, buildEffectivePrompt(), getActiveTopicTitle(), 'text', sessionOptions);
  };

  const handleSendText = (text: string) => {
    sendTextMessage(text, role, voice, buildEffectivePrompt(), getActiveTopicTitle(), sessionOptions);
    // Estimate ~6s active speaking/composition credit for text-chat fallback
    recordActiveSeconds(6);
  };

  const handleShadowFromTranscript = (text: string) => {
    setPinnedShadowText(text);
    setShowShadowStudio(true);
  };

  const handleSupportLevelChange = (lvl: SupportLevel) => {
    setSupportLevel(lvl);
    saveSupportLevel(lvl);
  };

  const handleCompleteOnboarding = (profile: OnboardingProfile, startPlacementNow: boolean) => {
    setOnboarding(profile);
    saveOnboardingProfile(profile);
    setDailyGoalMinutes(profile.dailyGoalMinutes);
    saveDailyGoalMinutes(profile.dailyGoalMinutes);
    setIsOnboardingOpen(false);

    // Auto-generate personalized local roadmap immediately so Journey tab is never empty
    const mappedGoals: FocusGoalId[] = profile.goals.filter((g): g is FocusGoalId =>
      ['daily_comm', 'workplace', 'job_interview', 'ielts', 'pronunciation_fillers'].includes(g),
    );
    const startCefr = placements[0]?.cefrLevel || (profile.confidenceLevel <= 2 ? 'A2' : 'B1');
    const autoMap = generateLearningRoadmap({
      durationMonths: profile.roadmapMonths,
      dailyMinutes: profile.dailyGoalMinutes,
      focusGoals: mappedGoals.length > 0 ? mappedGoals : ['workplace'],
      startCefr,
      targetCefr: suggestTargetCefr(startCefr, profile.roadmapMonths),
      placement: placements[0] || null,
      recurringMistakes,
    });
    setRoadmap(autoMap);
    saveRoadmap(autoMap);
    handleSupportLevelChange(cefrToSupportLevel(startCefr));

    if (startPlacementNow) {
      setIsReassessmentMode(false);
      setIsPlacementOpen(true);
    }
  };

  const handleCompleteRetryDrill = () => {
    setGamification((prev) => {
      const fresh = resetDailyQuestsIfNewDay(prev);
      const next: GamificationState = {
        ...fresh,
        xp: fresh.xp + 10,
        dailyRetryDrillsCount: fresh.dailyRetryDrillsCount + 1,
        totalRetryDrills: fresh.totalRetryDrills + 1,
      };
      saveGamificationState(next);
      return next;
    });
  };

  const handleCompleteMiniGame = (activeSec: number, xpEarned: number) => {
    setGamification((prev) => {
      const withTime = addActiveSpeakingSeconds(prev, activeSec);
      const next: GamificationState = {
        ...withTime,
        xp: withTime.xp + xpEarned,
        dailyMiniGameOrFlashcardCount: withTime.dailyMiniGameOrFlashcardCount + 1,
        totalMiniGames: withTime.totalMiniGames + 1,
      };
      saveGamificationState(next);
      return next;
    });
    setConfettiTrigger((c) => c + 1);
  };

  const handleClaimQuest = (questId: 'speak_goal' | 'retry_drill' | 'mini_or_flash', xpReward: number) => {
    setGamification((prev) => {
      const next = claimQuestReward(prev, questId, xpReward);
      saveGamificationState(next);
      return next;
    });
    setConfettiTrigger((c) => c + 1);
  };

  const handleLaunchRoadmapTask = (task: RoadmapTask) => {
    if (task.action === 'reassessment') {
      setIsReassessmentMode(true);
      setIsPlacementOpen(true);
      return;
    }
    if (task.action === 'speech_analyzer' || task.action === 'flashcards') {
      setActiveTab('progress');
      return;
    }
    if (task.action === 'shadowing') {
      handleRoleChange('shadowing_coach');
      setShowShadowStudio(true);
      setActiveTab('practice');
      return;
    }
    if (task.action === 'pronunciation') {
      handleRoleChange('pronunciation_drill');
      setShowShadowStudio(true);
      setActiveTab('practice');
      return;
    }
    if (task.role) handleRoleChange(task.role);
    if (task.topicId) setTopicId(task.topicId);
    setActiveTab('practice');
  };

  const handleToggleRoadmapTask = (dayNumber: number, taskId: string, completed: boolean) => {
    if (!roadmap) return;
    const next = markRoadmapTaskCompleted(roadmap, dayNumber, taskId, completed);
    setRoadmap(next);
    saveRoadmap(next);
  };

  const handlePlacementComplete = (newReport: PlacementReport) => {
    const nextList = savePlacementReport(newReport);
    setPlacements(nextList);
    savePlacementSkipped(false);
    handleSupportLevelChange(cefrToSupportLevel(newReport.cefrLevel));
    setConfettiTrigger((c) => c + 1);
    if (roadmap && newReport.isReassessment) {
      const adapted = adaptRoadmapAfterActivity(roadmap, { action: 'reassessment' });
      setRoadmap(adapted);
      saveRoadmap(adapted);
    }
  };

  const handleAnalysisComplete = (entry: SpeechAnalysisEntry) => {
    const next = saveSpeechAnalysis(entry);
    setSpeechAnalyses(next);
    recordActiveSeconds(Math.max(15, entry.durationSeconds || 30));
    if (roadmap) {
      const adapted = adaptRoadmapAfterActivity(roadmap, {
        action: 'speech_analyzer',
        newMistakeNotes: entry.recurringWeaknesses.slice(0, 2),
      });
      setRoadmap(adapted);
      saveRoadmap(adapted);
    }
  };

  const handleExportBackup = (includeApiKeys: boolean) => {
    const json = serializeBackup({
      includeApiKeys,
      history: historyEntries,
      vocab: vocabCards,
      placements,
      roadmap,
      speechAnalyses,
      dailyGoalMinutes,
      interviewConfig,
      prefs: { role, voice, topicId, customTopic: customTopicText, vietnameseHints },
      providers: includeApiKeys ? settings : undefined,
    });
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SpeakAI_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (rawJson: string): { ok: boolean; message: string } => {
    const parsed = parseBackupJson(rawJson);
    if (!parsed.ok) {
      return { ok: false, message: parsed.error };
    }
    const d = parsed.payload.data;
    if (d.history) replaceHistoryEntries(d.history);
    if (d.vocab) replaceVocabCards(d.vocab);
    if (d.placements) {
      setPlacements(d.placements);
      savePlacementReportsList(d.placements);
    }
    if (d.roadmap !== undefined) {
      setRoadmap(d.roadmap ?? null);
      saveRoadmap(d.roadmap ?? null);
    }
    if (d.speechAnalyses) {
      setSpeechAnalyses(d.speechAnalyses);
      saveSpeechAnalysesList(d.speechAnalyses);
    }
    if (d.dailyGoalMinutes) {
      setDailyGoalMinutes(d.dailyGoalMinutes);
      saveDailyGoalMinutes(d.dailyGoalMinutes);
    }
    if (d.interviewConfig) {
      handleInterviewConfigChange(d.interviewConfig);
    }
    if (d.providers && d.providers.providers?.length) {
      updateSettings(d.providers);
    }
    return {
      ok: true,
      message: isVi
        ? `Đã khôi phục thành công: ${parsed.summary.historyCount} buổi nói, ${parsed.summary.vocabCount} flashcard, ${parsed.summary.placementCount} bài test${parsed.summary.hasRoadmap ? ', lộ trình học' : ''}.`
        : `Restored ${parsed.summary.historyCount} sessions, ${parsed.summary.vocabCount} flashcards, and ${parsed.summary.placementCount} placement records.`,
    };
  };

  const handleWipeAllData = () => {
    try {
      [
        'speakai_providers',
        'gemini_api_key',
        VOCAB_STORAGE_KEY,
        HISTORY_STORAGE_KEY,
        INTERVIEW_CONFIG_STORAGE_KEY,
        PREFS_STORAGE_KEY,
        PLACEMENT_STORAGE_KEY,
        ROADMAP_STORAGE_KEY,
        SPEECH_ANALYSES_STORAGE_KEY,
        DAILY_GOAL_STORAGE_KEY,
        PLACEMENT_SKIPPED_KEY,
        GAMIFICATION_STORAGE_KEY,
        ONBOARDING_STORAGE_KEY,
      ].forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    updateSettings({ providers: [], voiceProviderId: null, reportProviderId: null });
    clearVocab();
    clearHistory();
    setPlacements([]);
    setRoadmap(null);
    setSpeechAnalyses([]);
    setDailyGoalMinutes(10);
    setOnboarding(defaultOnboardingProfile());
    setGamification(defaultGamificationState());
    setIsSettingsOpen(false);
    setPwaInstallHint(t('settings.wipeDone'));
  };

  const lastCoachQuestion = useMemo(() => {
    const found = [...transcript].reverse().find((e) => e.role === 'model' && e.text.trim().length > 0);
    return found?.text;
  }, [transcript]);

  const hasReportAvailable =
    stats.durationSeconds > 0 || transcript.length > 0 || report !== null || historyEntries.length > 0;
  const isSessionActive = isConnected || phase === 'connecting';

  const headerTitle =
    activeTab === 'home'
      ? isVi
        ? 'Hôm nay'
        : 'Today'
      : activeTab === 'practice'
      ? isVi
        ? 'Luyện nói AI'
        : 'Speak'
      : activeTab === 'journey'
      ? isVi
        ? 'Hành trình'
        : 'Journey'
      : isVi
      ? 'Tiến độ & Phân tích'
      : 'Progress';

  const effectiveStreak = Math.max(streakInfo.streakDays, studyMetrics.streakDays);

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex w-full overflow-x-clip">
      <ConfettiBurst triggerKey={confettiTrigger} />

      {/* Desktop Left Sidebar + Mobile Bottom Tab Bar */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hideMobileBar={isSessionActive && activeTab === 'practice'}
        streakDays={effectiveStreak}
        xp={gamification.xp}
        hasPlacement={placements.length > 0}
        isStandalone={isStandalone}
        authUser={authUser}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenKeyGuide={() => setIsKeyGuideOpen(true)}
        onInstallPwa={handleInstallPwa}
      />

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col justify-between px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-24 lg:pb-8 max-w-5xl mx-auto w-full">
        {/* TOP HEADER */}
        <header className="flex items-center justify-between pb-3 border-b border-line gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./icon.svg"
              alt="SpeakAI Coach"
              className="lg:hidden w-8 h-8 rounded-xl shadow-brand-soft select-none shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-ink tracking-tight truncate">
                {headerTitle}
              </h1>
              <p className="text-[11px] font-medium text-inkMuted truncate">
                {activeTab === 'practice'
                  ? `${onboarding.tutorName} • ${t(`roles.${role}`)}`
                  : isVi
                  ? 'SpeakAI Coach • Gia sư tiếng Anh AI'
                  : 'SpeakAI Coach • AI Speaking Tutor'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-soft hover:bg-brand/15 text-brand transition text-xs font-extrabold"
                title={t('header.installTitle')}
                aria-label={t('header.installTitle')}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{isVi ? 'Cài App' : 'Install'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAuthOpen(true)}
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center px-2 rounded-xl bg-card border border-line text-brand transition"
              title={isVi ? 'Tài khoản & Đồng bộ Cloud' : 'Account & Cloud Sync'}
              aria-label="Account"
            >
              {authUser && !authUser.isGuest ? (
                <Cloud className="w-4 h-4 text-mint" />
              ) : (
                <UserCircle2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsKeyGuideOpen(true)}
              className="hidden sm:flex lg:hidden min-h-[38px] min-w-[38px] items-center justify-center px-2 rounded-xl bg-mint-soft text-emerald-700 dark:text-emerald-300 transition"
              title={t('header.freeKeysTitle')}
              aria-label={t('header.freeKeysTitle')}
            >
              <KeyRound className="w-4 h-4" />
            </button>

            <div className="lg:hidden flex items-center rounded-xl bg-card border border-line p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setLangState('vi')}
                className={`px-2 py-1 rounded-lg transition ${
                  isVi ? 'bg-brand text-white' : 'text-inkMuted'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLangState('en')}
                className={`px-2 py-1 rounded-lg transition ${
                  !isVi ? 'bg-brand text-white' : 'text-inkMuted'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-card border border-line text-inkBody hover:text-ink transition"
              title={t('settings.title')}
              aria-label={t('settings.title')}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Manual PWA Install Hint Banner */}
        {pwaInstallHint && (
          <button
            type="button"
            onClick={() => setPwaInstallHint(null)}
            className="mt-3 w-full flex items-center gap-2 text-xs text-brand bg-brand-soft border border-brand/25 px-3.5 py-2.5 rounded-2xl text-left font-medium"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="leading-relaxed">{pwaInstallHint}</span>
          </button>
        )}

        {/* TAB CONTENT */}
        <main className="flex-1 my-4 w-full">
          {activeTab === 'home' && (
            <HomeTab
              hasProviders={settings.providers.length > 0}
              onboarding={onboarding}
              todayActiveMinutes={todayActiveMinutes}
              dailyGoalMinutes={dailyGoalMinutes}
              streakDays={effectiveStreak}
              streakFreezes={gamification.streakFreezes}
              xp={gamification.xp}
              weekStrip={weekStrip}
              dailyQuests={dailyQuests}
              onClaimQuest={handleClaimQuest}
              latestPlacement={placements[0] || null}
              roadmap={roadmap}
              onStartTask={(task) => handleLaunchRoadmapTask(task)}
              onToggleTask={handleToggleRoadmapTask}
              onOpenOnboarding={() => setIsOnboardingOpen(true)}
              onOpenPlacement={() => {
                setIsReassessmentMode(placements.length > 0);
                setIsPlacementOpen(true);
              }}
              onOpenRoadmap={() => setIsRoadmapOpen(true)}
              onOpenJourneyTab={() => setActiveTab('journey')}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenKeyGuide={() => setIsKeyGuideOpen(true)}
              onQuickStartPractice={() => setActiveTab('practice')}
            />
          )}

          {activeTab === 'practice' && (
            <PracticeTab
              role={role}
              onRoleChange={handleRoleChange}
              availableTopics={availableTopics}
              selectedTopic={selectedTopic}
              topicId={topicId}
              onTopicChange={setTopicId}
              customTopicText={customTopicText}
              onCustomTopicChange={setCustomTopicText}
              vietnameseHints={vietnameseHints}
              onToggleVietnameseHints={() => setVietnameseHints((v) => !v)}
              interviewConfig={interviewConfig}
              onInterviewConfigChange={handleInterviewConfigChange}
              showShadowStudio={showShadowStudio}
              onToggleShadowStudio={() => setShowShadowStudio((v) => !v)}
              pinnedShadowText={pinnedShadowText}
              onClearPinnedShadowText={() => setPinnedShadowText(null)}
              onShadowFromTranscript={handleShadowFromTranscript}
              showPhraseBooster={showPhraseBooster}
              onTogglePhraseBooster={() => setShowPhraseBooster((v) => !v)}
              showQuickHint={showQuickHint}
              onToggleQuickHint={() => setShowQuickHint((v) => !v)}
              lastCoachQuestion={lastCoachQuestion}
              supportLevel={supportLevel}
              onSupportLevelChange={handleSupportLevelChange}
              activeSpeakingSeconds={sessionActiveSeconds}
              tutorName={onboarding.tutorName}
              interests={[...onboarding.interests, onboarding.customInterest].filter(Boolean)}
              recurringMistakes={recurringMistakes}
              translationProvider={reportProvider}
              onCompleteRetryDrill={handleCompleteRetryDrill}
              onCompleteMiniGame={handleCompleteMiniGame}
              phase={phase}
              sessionMode={sessionMode}
              isConnected={isConnected}
              isTalking={isTalking}
              isProcessing={isProcessing}
              isPaused={isPaused}
              onTogglePause={togglePause}
              isMuted={isMuted}
              onToggleMute={toggleMute}
              micVolume={micVolume}
              aiVolume={aiVolume}
              sessionSeconds={sessionSeconds}
              transcript={transcript}
              feedbackLogs={feedbackLogs}
              vocabCards={vocabCards}
              onClearVocab={clearVocab}
              onDeleteVocabCard={deleteVocabCard}
              error={error}
              onClearError={clearError}
              notice={notice}
              onClearNotice={clearNotice}
              hasReportAvailable={hasReportAvailable}
              onOpenReport={() => {
                if (stats.durationSeconds > 0 || transcript.length > 0 || report !== null) {
                  setShowSummary(true);
                } else if (historyEntries.length > 0) {
                  openHistoricalReport(historyEntries[0]);
                }
              }}
              onStartVoice={handleStartVoice}
              onStartTextChat={handleStartTextChat}
              onSendText={handleSendText}
              onEndSession={endSession}
            />
          )}

          {activeTab === 'journey' && (
            <JourneyTab
              roadmap={roadmap}
              gamification={gamification}
              streakDays={effectiveStreak}
              onStartTask={(task) => handleLaunchRoadmapTask(task)}
              onOpenRoadmapCreator={() => setIsRoadmapOpen(true)}
              onStartReassessment={() => {
                setIsReassessmentMode(true);
                setIsPlacementOpen(true);
              }}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressTab
              cefr={currentLevelInfo.cefr}
              overallScore={currentLevelInfo.overallScore}
              skills={currentLevelInfo.skills}
              hasData={currentLevelInfo.hasData}
              timeline={progressTimeline}
              recurringMistakes={recurringMistakes}
              metrics={studyMetrics}
              totalActiveMinutes={totalActiveMinutes}
              placements={placements}
              roadmap={roadmap}
              history={historyEntries}
              vocabCards={vocabCards}
              onClearVocab={clearVocab}
              onDeleteVocabCard={deleteVocabCard}
              providerSettings={settings}
              speechAnalyses={speechAnalyses}
              onAnalysisComplete={handleAnalysisComplete}
              onSelectHistoryEntry={(entry) => openHistoricalReport(entry)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenPlacement={() => {
                setIsReassessmentMode(placements.length > 0);
                setIsPlacementOpen(true);
              }}
              onOpenHistory={() => setIsHistoryOpen(true)}
            />
          )}
        </main>

        {/* DESKTOP FOOTER */}
        <footer className="hidden lg:block text-center text-xs text-inkMuted pt-4 border-t border-line">
          {t('footer')}
        </footer>
      </div>

      {/* MODALS */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        initialProfile={onboarding}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={handleCompleteOnboarding}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        authUser={authUser}
        pendingGuestMerge={pendingGuestMerge}
        syncStatus={syncStatus}
        onConfirmMergeGuestToCloud={handleConfirmMergeGuestToCloud}
        onSkipGuestMerge={handleSkipGuestMerge}
        onForceSyncNow={handleForceSyncNow}
      />

      <PlacementModal
        isOpen={isPlacementOpen}
        onClose={() => setIsPlacementOpen(false)}
        onSkipForLater={() => {
          savePlacementSkipped(true);
        }}
        provider={reportProvider}
        isReassessment={isReassessmentMode}
        existingReport={!isReassessmentMode ? placements[0] || null : null}
        tutorName={onboarding.tutorName}
        onComplete={handlePlacementComplete}
        onRecordActiveSeconds={recordActiveSeconds}
        onOpenRoadmapCreator={() => {
          setIsPlacementOpen(false);
          setIsRoadmapOpen(true);
        }}
      />

      <RoadmapModal
        isOpen={isRoadmapOpen}
        onClose={() => setIsRoadmapOpen(false)}
        roadmap={roadmap}
        latestPlacement={placements[0] || null}
        recurringMistakes={recurringMistakes}
        provider={reportProvider}
        defaultDailyMinutes={dailyGoalMinutes}
        onSaveRoadmap={(nextMap, nextDaily) => {
          setRoadmap(nextMap);
          saveRoadmap(nextMap);
          setDailyGoalMinutes(nextDaily);
          saveDailyGoalMinutes(nextDaily);
        }}
        onLaunchTask={(task) => handleLaunchRoadmapTask(task)}
        onToggleTask={handleToggleRoadmapTask}
      />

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
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        isStandalone={isStandalone}
        onInstallPwa={handleInstallPwa}
        initialPresetId={quickPresetId}
        onConsumeInitialPreset={() => setQuickPresetId(null)}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenOnboarding={() => setIsOnboardingOpen(true)}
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
