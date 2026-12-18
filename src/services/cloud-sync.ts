import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  DailyGoalMinutes,
  GamificationState,
  LearningRoadmap,
  OnboardingProfile,
  PlacementReport,
  SessionHistoryEntry,
  SpeechAnalysisEntry,
  VocabCard,
} from '../types';
import { getFirebaseDb, isFirebaseConfigured } from './firebase';

/**
 * Cloud sync payload stored at /users/{uid}/app/learningState.
 * SECURITY: API keys (ProviderSettings) are STRICTLY NEVER included in this payload.
 */
export interface CloudLearningSnapshot {
  schemaVersion: 1;
  updatedAtIso: string;
  onboarding: OnboardingProfile;
  dailyGoalMinutes: DailyGoalMinutes;
  placements: PlacementReport[];
  roadmap: LearningRoadmap | null;
  history: SessionHistoryEntry[];
  speechAnalyses: SpeechAnalysisEntry[];
  vocabCards: VocabCard[];
  gamification: GamificationState;
}

export function hasLocalGuestData(snapshot: CloudLearningSnapshot): boolean {
  return (
    snapshot.onboarding.completed ||
    snapshot.placements.length > 0 ||
    snapshot.history.length > 0 ||
    snapshot.speechAnalyses.length > 0 ||
    snapshot.vocabCards.length > 0 ||
    snapshot.gamification.xp > 0 ||
    Object.keys(snapshot.gamification.activeSecondsByDate).length > 0
  );
}

function dedupeById<T extends { id: string }>(primary: T[], secondary: T[], limit: number): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of [...primary, ...secondary]) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  return merged;
}

/**
 * Pure deterministic merge between local Guest data and Cloud Firestore data.
 * Never touches API keys.
 */
export function mergeGuestAndCloudSnapshot(
  local: CloudLearningSnapshot,
  cloud: CloudLearningSnapshot | null,
): CloudLearningSnapshot {
  if (!cloud) {
    return {
      ...local,
      updatedAtIso: new Date().toISOString(),
    };
  }

  const activeSecondsByDate: Record<string, number> = { ...(cloud.gamification?.activeSecondsByDate || {}) };
  for (const [dateKey, sec] of Object.entries(local.gamification?.activeSecondsByDate || {})) {
    activeSecondsByDate[dateKey] = Math.max(activeSecondsByDate[dateKey] || 0, sec || 0);
  }

  const mergedGamification: GamificationState = {
    xp: Math.max(local.gamification.xp || 0, cloud.gamification?.xp || 0),
    activeSecondsByDate,
    streakFreezes: Math.max(local.gamification.streakFreezes || 0, cloud.gamification?.streakFreezes || 0),
    frozenDates: Array.from(
      new Set([...(cloud.gamification?.frozenDates || []), ...(local.gamification.frozenDates || [])]),
    ).slice(-30),
    lastFreezeAwardMilestone: Math.max(
      local.gamification.lastFreezeAwardMilestone || 0,
      cloud.gamification?.lastFreezeAwardMilestone || 0,
    ),
    dailyQuestsDate: local.gamification.dailyQuestsDate || cloud.gamification?.dailyQuestsDate || '',
    dailyRetryDrillsCount: Math.max(
      local.gamification.dailyRetryDrillsCount || 0,
      cloud.gamification?.dailyRetryDrillsCount || 0,
    ),
    dailyMiniGameOrFlashcardCount: Math.max(
      local.gamification.dailyMiniGameOrFlashcardCount || 0,
      cloud.gamification?.dailyMiniGameOrFlashcardCount || 0,
    ),
    claimedQuestIds: Array.from(
      new Set([...(cloud.gamification?.claimedQuestIds || []), ...(local.gamification.claimedQuestIds || [])]),
    ),
    unlockedAchievementIds: Array.from(
      new Set([
        ...(cloud.gamification?.unlockedAchievementIds || []),
        ...(local.gamification.unlockedAchievementIds || []),
      ]),
    ),
    totalRetryDrills: Math.max(local.gamification.totalRetryDrills || 0, cloud.gamification?.totalRetryDrills || 0),
    totalMiniGames: Math.max(local.gamification.totalMiniGames || 0, cloud.gamification?.totalMiniGames || 0),
  };

  const localOnboardingNewer =
    local.onboarding.completed &&
    (!cloud.onboarding?.completed ||
      new Date(local.onboarding.updatedAtIso).getTime() >= new Date(cloud.onboarding.updatedAtIso || 0).getTime());

  const chosenRoadmap = (() => {
    if (local.roadmap && !cloud.roadmap) return local.roadmap;
    if (!local.roadmap && cloud.roadmap) return cloud.roadmap;
    if (!local.roadmap && !cloud.roadmap) return null;
    const lTime = new Date(local.roadmap!.updatedAtIso).getTime();
    const cTime = new Date(cloud.roadmap!.updatedAtIso).getTime();
    return lTime >= cTime ? local.roadmap : cloud.roadmap;
  })();

  return {
    schemaVersion: 1,
    updatedAtIso: new Date().toISOString(),
    onboarding: localOnboardingNewer ? local.onboarding : cloud.onboarding || local.onboarding,
    dailyGoalMinutes: localOnboardingNewer
      ? local.dailyGoalMinutes
      : cloud.dailyGoalMinutes || local.dailyGoalMinutes,
    placements: dedupeById(local.placements, cloud.placements || [], 12),
    roadmap: chosenRoadmap,
    history: dedupeById(local.history, cloud.history || [], 50),
    speechAnalyses: dedupeById(local.speechAnalyses, cloud.speechAnalyses || [], 30),
    vocabCards: dedupeById(local.vocabCards, cloud.vocabCards || [], 200),
    gamification: mergedGamification,
  };
}

/**
 * Strips any accidental sensitive keys before sending to Firestore.
 */
function sanitizeForCloud(snapshot: CloudLearningSnapshot): CloudLearningSnapshot {
  const cloned = JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>;
  delete cloned.providers;
  delete cloned.apiKeys;
  delete cloned.settings;
  return cloned as unknown as CloudLearningSnapshot;
}

export async function fetchCloudSnapshot(uid: string): Promise<CloudLearningSnapshot | null> {
  if (!isFirebaseConfigured() || !uid) return null;
  const db = getFirebaseDb();
  if (!db) return null;
  const ref = doc(db, 'users', uid, 'app', 'learningState');
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as CloudLearningSnapshot;
}

export async function pushCloudSnapshot(uid: string, snapshot: CloudLearningSnapshot): Promise<boolean> {
  if (!isFirebaseConfigured() || !uid) return false;
  const db = getFirebaseDb();
  if (!db) return false;
  const ref = doc(db, 'users', uid, 'app', 'learningState');
  await setDoc(ref, sanitizeForCloud({ ...snapshot, updatedAtIso: new Date().toISOString() }), { merge: true });
  return true;
}
