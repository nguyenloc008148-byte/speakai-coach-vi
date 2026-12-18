import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGeminiLive, VOCAB_STORAGE_KEY, HISTORY_STORAGE_KEY } from './hooks/useGeminiLive';
import { BottomNav } from './components/BottomNav';
import { PracticeHomeTab } from './components/PracticeHomeTab';
import { ProgressModulesTab } from './components/ProgressModulesTab';
import { HistoryMeetingsTab } from './components/HistoryMeetingsTab';
import { MoreSettingsTab } from './components/MoreSettingsTab';
import { LiveCallScreen } from './components/LiveCallScreen';
import { ApiKeyWizardModal } from './components/ApiKeyWizardModal';
import { PlacementModal } from './components/PlacementModal';
import { OnboardingModal } from './components/OnboardingModal';
import { AuthModal } from './components/AuthModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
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
  RoadmapDurationMonths,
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
} from './services/learning-store';
import {
  adaptRoadmapAfterActivity,
  generateLearningRoadmap,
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

const PREFS_STORAGE_KEY = 'speakai_prefs';

const MODE_LABELS: Record<CoachRole, string> = {
  friendly_chat: 'Gia sư 1-1',
  vocabulary_builder: 'Luyện Từ vựng',
  job_interview: 'Phỏng vấn xin việc',
  workplace_comm: 'Giao tiếp công sở',
  ielts_examiner: 'Luyện thi IELTS',
  debate_partner: 'Tranh luận AI',
  shadowing_coach: 'Shadowing',
  pronunciation_drill: 'Phát âm',
  roleplay_scenario: 'Nhập vai',
  storytelling: 'Kể chuyện',
};

function loadInitialVoice(): string {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed.voice || 'Aoede';
  } catch {
    return 'Aoede';
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('practice');
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadThemeMode);
  const [settings, setSettings] = useState<ProviderSettings>(loadProviderSettings);
  const [role, setRole] = useState<CoachRole>('friendly_chat');
  const [voice, setVoice] = useState<string>(loadInitialVoice);
  const [activeModeLabel, setActiveModeLabel] = useState<string>('Gia sư 1-1');
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(loadInterviewConfig);

  // Learning, Onboarding, Gamification & Level-Support State
  const [onboarding, setOnboarding] = useState<OnboardingProfile>(loadOnboardingProfile);
  const [gamification, setGamification] = useState<GamificationState>(() => loadGamificationState());
  const [placements, setPlacements] = useState<PlacementReport[]>(loadPlacementReports);
  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(loadRoadmap);
  const [speechAnalyses, setSpeechAnalyses] = useState<SpeechAnalysisEntry[]>(loadSpeechAnalyses);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<DailyGoalMinutes>(loadDailyGoalMinutes);
  const [supportLevel, setSupportLevel] = useState<SupportLevel>(() =>
    loadSupportLevel(loadPlacementReports()[0]?.cefrLevel),
  );
  const [confettiTrigger, setConfettiTrigger] = useState<number>(0);

  // Firebase Auth & Offline-first Cloud Sync State
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [pendingGuestMerge, setPendingGuestMerge] = useState(false);
  const [cloudCacheForMerge, setCloudCacheForMerge] = useState<CloudLearningSnapshot | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');

  // Modals
  const [isApiKeyWizardOpen, setIsApiKeyWizardOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isPlacementOpen, setIsPlacementOpen] = useState(false);
  const [isReassessmentMode, setIsReassessmentMode] = useState(false);

  // Pending action if user tried to call/test without an API key
  const pendingActionRef = useRef<null | (() => void)>(null);

  const hasApiKey = useMemo(
    () => settings.providers.some((p) => p.keys && p.keys.length > 0),
    [settings.providers],
  );

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  const handleToggleTheme = (mode: ThemeMode) => {
    setThemeMode(mode);
    saveThemeMode(mode);
  };

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ role, voice }));
    } catch {
      // ignore storage errors
    }
  }, [role, voice]);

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
    notice,
    isTalking,
    isProcessing,
    isPaused,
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
    feedbackLogs,
    transcript,
    sessionSeconds,
    stats,
    showSummary,
    setShowSummary,
    report,
    reportStatus,
    startSession,
    endSession,
  } = useGeminiLive(settings, updateSettings);

  // Active Speaking Time Tracker (real speaking seconds only)
  const recordActiveSeconds = useCallback((seconds: number) => {
    if (seconds <= 0) return;
    setGamification((prev) => {
      const next = addActiveSpeakingSeconds(prev, seconds);
      saveGamificationState(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      const userActivelySpeaking =
        sessionMode === 'voice' && !isPaused && !isMuted && !isTalking && micVolume > 0.04;
      if (userActivelySpeaking) {
        recordActiveSeconds(1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isConnected, sessionMode, isPaused, isMuted, isTalking, micVolume, recordActiveSeconds]);

  // Streak & Achievements
  const streakInfo = useMemo(
    () => computeStreakWithFreeze(gamification, dailyGoalMinutes),
    [gamification, dailyGoalMinutes],
  );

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

  // Firebase Cloud Sync Snapshot (NEVER includes API keys)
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
    if (cloudCacheForMerge) applySnapshotToLocal(cloudCacheForMerge);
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

  // Adaptive Roadmap sync after sessions
  const prevHistoryCountRef = useRef<number>(historyEntries.length);
  useEffect(() => {
    if (historyEntries.length > prevHistoryCountRef.current && roadmap) {
      const latest = historyEntries[0];
      const mistakeNotes = (latest?.feedbackLogs || [])
        .map((f) => f.explanation || f.userSpoke)
        .filter(Boolean)
        .slice(0, 3);
      const updated = adaptRoadmapAfterActivity(roadmap, {
        action: 'voice_session',
        role: latest?.role,
        newMistakeNotes: mistakeNotes,
      });
      setRoadmap(updated);
      saveRoadmap(updated);
    }
    prevHistoryCountRef.current = historyEntries.length;
  }, [historyEntries, roadmap]);

  // Derived analytics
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

  const handleSupportLevelChange = (lvl: SupportLevel) => {
    setSupportLevel(lvl);
    saveSupportLevel(lvl);
  };

  const handleUpdateOnboarding = (next: OnboardingProfile) => {
    setOnboarding(next);
    saveOnboardingProfile(next);
  };

  const handleChangeDailyGoal = (minutes: DailyGoalMinutes) => {
    setDailyGoalMinutes(minutes);
    saveDailyGoalMinutes(minutes);
    handleUpdateOnboarding({ ...onboarding, dailyGoalMinutes: minutes });
  };

  const handleChangeRoadmapMonths = (months: RoadmapDurationMonths) => {
    handleUpdateOnboarding({ ...onboarding, roadmapMonths: months });
    const startCefr = placements[0]?.cefrLevel || currentLevelInfo.cefr || 'B1';
    const nextMap = generateLearningRoadmap({
      durationMonths: months,
      dailyMinutes: dailyGoalMinutes,
      focusGoals: ['workplace', 'daily_comm'],
      startCefr,
      targetCefr: suggestTargetCefr(startCefr, months),
      placement: placements[0] || null,
      recurringMistakes,
    });
    setRoadmap(nextMap);
    saveRoadmap(nextMap);
  };

  // Start a voice call with automatic API Key Wizard guard
  const launchVoiceCall = (targetRole: CoachRole, customTopic?: string) => {
    const startNow = () => {
      setRole(targetRole);
      const label = customTopic || MODE_LABELS[targetRole] || 'Gia sư AI';
      setActiveModeLabel(label);

      const interestsList = [...onboarding.interests, onboarding.customInterest].filter(Boolean).join(', ');
      const recentMistakeNote =
        recurringMistakes.length > 0
          ? `User's recent recurring mistake to gently practice: "${recurringMistakes[0].pattern}".`
          : '';
      const personaNote = `You are ${onboarding.tutorName}, a warm Fluently-style AI English speaking coach. User interests: ${interestsList || 'daily life & career'}. Correction style: ${onboarding.correctionStyle === 'gentle_end_of_turn' ? 'gentle brief tip at end of turn' : 'save corrections for end of session'}. ${recentMistakeNote}`;

      let prompt = personaNote;
      if (targetRole === 'job_interview') {
        prompt = `${personaNote}\n\n${buildInterviewPrompt(interviewConfig)}`;
      } else if (customTopic) {
        prompt = `${personaNote}\n\nFocus this speaking session on the topic: "${customTopic}". Start with a warm, engaging opening question.`;
      }

      startSession(targetRole, voice, prompt, label, 'voice', {
        vietnameseHints: supportLevel !== 'advanced',
        speechSpeed: onboarding.speechSpeed,
        interviewConfig: targetRole === 'job_interview' ? interviewConfig : undefined,
      });
    };

    if (!hasApiKey) {
      pendingActionRef.current = startNow;
      setIsApiKeyWizardOpen(true);
      return;
    }
    startNow();
  };

  const launchPlacementTest = (reassessment = false) => {
    const openNow = () => {
      setIsReassessmentMode(reassessment);
      setIsPlacementOpen(true);
    };
    if (!hasApiKey) {
      pendingActionRef.current = openNow;
      setIsApiKeyWizardOpen(true);
      return;
    }
    openNow();
  };

  const handleCompleteOnboarding = (profile: OnboardingProfile, startPlacementNow: boolean) => {
    setOnboarding(profile);
    saveOnboardingProfile(profile);
    setDailyGoalMinutes(profile.dailyGoalMinutes);
    saveDailyGoalMinutes(profile.dailyGoalMinutes);
    setIsOnboardingOpen(false);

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
      launchPlacementTest(false);
    }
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

  const handleClaimQuest = (questId: 'speak_goal' | 'retry_drill' | 'mini_or_flash', xpReward: number) => {
    setGamification((prev) => {
      const next = claimQuestReward(prev, questId, xpReward);
      saveGamificationState(next);
      return next;
    });
    setConfettiTrigger((c) => c + 1);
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
      prefs: { role, voice, topicId: 'free', customTopic: '', vietnameseHints: true },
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
    if (!parsed.ok) return { ok: false, message: parsed.error };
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
    if (d.interviewConfig) handleInterviewConfigChange(d.interviewConfig);
    if (d.providers && d.providers.providers?.length) updateSettings(d.providers);
    return {
      ok: true,
      message: `Đã khôi phục: ${parsed.summary.historyCount} buổi nói, ${parsed.summary.vocabCount} từ vựng.`,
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
      // ignore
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
  };

  const isCallActive = isConnected || phase === 'connecting';
  const effectiveStreak = Math.max(streakInfo.streakDays, studyMetrics.streakDays);

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex justify-center overflow-x-clip">
      <ConfettiBurst triggerKey={confettiTrigger} />

      {/* MOBILE-FIRST FLUENTLY APP CONTAINER (max-w-md centered cleanly on desktop & mobile) */}
      <div className="w-full max-w-md min-h-[100dvh] flex flex-col px-4 pt-3 pb-24">
        <main className="flex-1 w-full">
          {activeTab === 'practice' && (
            <PracticeHomeTab
              hasApiKey={hasApiKey}
              onboarding={onboarding}
              authUser={authUser}
              todayActiveMinutes={todayActiveMinutes}
              dailyGoalMinutes={dailyGoalMinutes}
              streakDays={effectiveStreak}
              streakFreezes={gamification.streakFreezes}
              weekStrip={weekStrip}
              latestPlacement={placements[0] || null}
              interviewConfig={interviewConfig}
              onUpdateInterviewConfig={handleInterviewConfigChange}
              onOpenApiKeyWizard={() => setIsApiKeyWizardOpen(true)}
              onOpenMoreTab={() => setActiveTab('more')}
              onSelectTutorAvatar={(name, gender, v) => {
                handleUpdateOnboarding({ ...onboarding, tutorName: name, tutorGender: gender });
                setVoice(v);
              }}
              onStartPlacement={() => launchPlacementTest(false)}
              onStartQuickCall={(targetRole, customTopic) => launchVoiceCall(targetRole, customTopic)}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressModulesTab
              cefr={currentLevelInfo.cefr}
              overallScore={currentLevelInfo.overallScore}
              totalActiveMinutes={totalActiveMinutes}
              roadmap={roadmap}
              roadmapMonths={onboarding.roadmapMonths}
              onChangeRoadmapMonths={handleChangeRoadmapMonths}
              onboarding={onboarding}
              recurringMistakes={recurringMistakes}
              latestPlacement={placements[0] || null}
              gamification={gamification}
              dailyQuests={dailyQuests}
              dailyGoalMinutes={dailyGoalMinutes}
              onClaimQuest={handleClaimQuest}
              onStartModuleCall={(targetRole, topic) => launchVoiceCall(targetRole, topic)}
              onStartReassessment={() => launchPlacementTest(true)}
            />
          )}

          {activeTab === 'history' && (
            <HistoryMeetingsTab
              entries={historyEntries}
              onStartFirstCall={() => launchVoiceCall('friendly_chat')}
            />
          )}

          {activeTab === 'more' && (
            <MoreSettingsTab
              hasApiKey={hasApiKey}
              authUser={authUser}
              onboarding={onboarding}
              voice={voice}
              dailyGoalMinutes={dailyGoalMinutes}
              themeMode={themeMode}
              vocabCards={vocabCards}
              onOpenApiKeyWizard={() => setIsApiKeyWizardOpen(true)}
              onOpenAuth={() => setIsAuthOpen(true)}
              onUpdateOnboarding={handleUpdateOnboarding}
              onSelectVoice={setVoice}
              onChangeDailyGoal={handleChangeDailyGoal}
              onOpenOnboarding={() => setIsOnboardingOpen(true)}
              onOpenPlacement={() => launchPlacementTest(placements.length > 0)}
              onToggleTheme={handleToggleTheme}
              onDeleteVocabCard={deleteVocabCard}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onWipeAllData={handleWipeAllData}
            />
          )}
        </main>
      </div>

      {/* 4-TAB BOTTOM NAVIGATION (auto-hidden during live call) */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hideBar={isCallActive || showSummary}
        hasApiKey={hasApiKey}
      />

      {/* FULL-SCREEN LIVE CALL SCREEN */}
      <LiveCallScreen
        isOpen={isCallActive}
        phase={phase}
        role={role}
        modeLabel={activeModeLabel}
        tutorName={onboarding.tutorName}
        sessionSeconds={sessionSeconds}
        todayActiveMinutes={todayActiveMinutes}
        dailyGoalMinutes={dailyGoalMinutes}
        isTalking={isTalking}
        isProcessing={isProcessing}
        isMuted={isMuted}
        micVolume={micVolume}
        aiVolume={aiVolume}
        transcript={transcript}
        feedbackLogs={feedbackLogs}
        supportLevel={supportLevel}
        onChangeSupportLevel={handleSupportLevelChange}
        interests={[...onboarding.interests, onboarding.customInterest].filter(Boolean)}
        translationProvider={reportProvider}
        error={error}
        notice={notice}
        onToggleMute={toggleMute}
        onEndCall={endSession}
        onOpenApiKeyWizard={() => {
          endSession();
          setIsApiKeyWizardOpen(true);
        }}
      />

      {/* 2-STEP API KEY WIZARD MODAL */}
      <ApiKeyWizardModal
        isOpen={isApiKeyWizardOpen}
        onClose={() => {
          setIsApiKeyWizardOpen(false);
          pendingActionRef.current = null;
        }}
        settings={settings}
        onSettingsChange={updateSettings}
        onConnectedSuccess={() => {
          const action = pendingActionRef.current;
          pendingActionRef.current = null;
          if (action) {
            window.setTimeout(action, 150);
          }
        }}
      />

      {/* STEP-BY-STEP POST-CALL REPORT */}
      <SessionSummaryModal
        isOpen={showSummary}
        onClose={() => {
          setShowSummary(false);
          setActiveTab('practice');
        }}
        role={role}
        stats={stats}
        report={report}
        reportStatus={reportStatus}
        transcript={transcript}
        feedbackLogs={feedbackLogs}
        vocabCards={vocabCards}
        onSaveFlashcard={addFlashcard}
        onCompleteRetryDrill={handleCompleteRetryDrill}
      />

      {/* PLACEMENT TEST MODAL */}
      <PlacementModal
        isOpen={isPlacementOpen}
        onClose={() => setIsPlacementOpen(false)}
        onSkipForLater={() => savePlacementSkipped(true)}
        provider={reportProvider}
        isReassessment={isReassessmentMode}
        existingReport={!isReassessmentMode ? placements[0] || null : null}
        tutorName={onboarding.tutorName}
        onComplete={handlePlacementComplete}
        onRecordActiveSeconds={recordActiveSeconds}
        onOpenRoadmapCreator={() => {
          setIsPlacementOpen(false);
          setActiveTab('progress');
        }}
      />

      {/* ONBOARDING SURVEY MODAL */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        initialProfile={onboarding}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={handleCompleteOnboarding}
      />

      {/* FIREBASE AUTH & CLOUD SYNC MODAL */}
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
    </div>
  );
}
