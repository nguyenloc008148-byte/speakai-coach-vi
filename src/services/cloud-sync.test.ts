import { describe, it, expect } from 'vitest';
import {
  CloudLearningSnapshot,
  hasLocalGuestData,
  mergeGuestAndCloudSnapshot,
} from './cloud-sync';
import { defaultGamificationState, defaultOnboardingProfile } from './gamification';
import { isFirebaseConfigured } from './firebase';

function makeSnapshot(overrides: Partial<CloudLearningSnapshot> = {}): CloudLearningSnapshot {
  return {
    schemaVersion: 1,
    updatedAtIso: '2026-12-18T10:00:00.000Z',
    onboarding: defaultOnboardingProfile(),
    dailyGoalMinutes: 10,
    placements: [],
    roadmap: null,
    history: [],
    speechAnalyses: [],
    vocabCards: [],
    gamification: defaultGamificationState(new Date('2026-12-18T10:00:00')),
    ...overrides,
  };
}

describe('cloud-sync: Guest Mode fallback & Guest-to-Cloud merge', () => {
  it('detects Firebase unconfigured safely without crashing (Guest Mode)', () => {
    expect(typeof isFirebaseConfigured()).toBe('boolean');
  });

  it('merges local Guest progress with Cloud Firestore snapshot without losing data or leaking API keys', () => {
    const local = makeSnapshot({
      onboarding: { ...defaultOnboardingProfile(), completed: true, tutorName: 'Emma' },
      vocabCards: [
        {
          id: 'v1',
          word: 'stakeholder',
          definition: 'Bên liên quan',
          contextSentence: 'Align stakeholders early.',
          timestamp: '2026-12-18T10:00:00Z',
        },
      ],
      gamification: {
        ...defaultGamificationState(new Date('2026-12-18T10:00:00')),
        xp: 120,
        activeSecondsByDate: { '2026-12-18': 420, '2026-12-17': 300 },
        unlockedAchievementIds: ['streak_3'],
      },
    });

    const cloud = makeSnapshot({
      vocabCards: [
        {
          id: 'v2',
          word: 'trade-off',
          definition: 'Sự đánh đổi',
          contextSentence: 'We discussed a practical trade-off.',
          timestamp: '2026-12-17T10:00:00Z',
        },
      ],
      gamification: {
        ...defaultGamificationState(new Date('2026-12-18T10:00:00')),
        xp: 250,
        activeSecondsByDate: { '2026-12-18': 180, '2026-12-16': 600 },
        unlockedAchievementIds: ['minutes_60'],
      },
    });

    expect(hasLocalGuestData(local)).toBe(true);

    const merged = mergeGuestAndCloudSnapshot(local, cloud);
    expect(merged.gamification.xp).toBe(250);
    expect(merged.gamification.activeSecondsByDate['2026-12-18']).toBe(420);
    expect(merged.gamification.activeSecondsByDate['2026-12-17']).toBe(300);
    expect(merged.gamification.activeSecondsByDate['2026-12-16']).toBe(600);
    expect(merged.vocabCards.map((v) => v.id)).toEqual(['v1', 'v2']);
    expect(merged.gamification.unlockedAchievementIds).toEqual(
      expect.arrayContaining(['streak_3', 'minutes_60']),
    );
    expect(merged.onboarding.tutorName).toBe('Emma');
    // Verify API keys are never part of CloudLearningSnapshot
    expect('providers' in merged).toBe(false);
  });
});
