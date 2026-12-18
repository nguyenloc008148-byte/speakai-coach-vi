import { describe, it, expect } from 'vitest';
import { buildBackupPayload, parseBackupJson, serializeBackup } from './backup';
import { generateLearningRoadmap } from '../services/roadmap-generator';
import { ProviderSettings } from '../types';

const mockProviders: ProviderSettings = {
  providers: [
    {
      id: 'p1',
      name: 'Google Gemini',
      kind: 'gemini-live',
      baseUrl: 'https://generativelanguage.googleapis.com',
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      keys: ['AIzaSyTEST_FAKE_KEY_DO_NOT_EXPORT_BY_DEFAULT'],
      keyIndex: 0,
    },
  ],
  voiceProviderId: 'p1',
  reportProviderId: 'p1',
};

describe('backup JSON export & restore', () => {
  it('excludes API keys by default when includeApiKeys is false', () => {
    const roadmap = generateLearningRoadmap({
      durationMonths: 1,
      dailyMinutes: 15,
      focusGoals: ['daily_comm'],
      startCefr: 'B1',
      targetCefr: 'B2',
    });

    const raw = serializeBackup({
      includeApiKeys: false,
      history: [],
      vocab: [
        {
          id: 'v1',
          word: 'streamline',
          definition: 'tối ưu hóa quy trình',
          contextSentence: 'We streamlined our onboarding process.',
          timestamp: '10:00',
        },
      ],
      placements: [],
      roadmap,
      speechAnalyses: [],
      dailyGoalMinutes: 15,
      providers: mockProviders,
    });

    expect(raw).not.toContain('AIzaSyTEST_FAKE_KEY_DO_NOT_EXPORT_BY_DEFAULT');
    const parsed = parseBackupJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.includesApiKeys).toBe(false);
      expect(parsed.summary.hasProviders).toBe(false);
      expect(parsed.summary.vocabCount).toBe(1);
      expect(parsed.summary.hasRoadmap).toBe(true);
    }
  });

  it('includes API keys only when explicitly requested', () => {
    const payload = buildBackupPayload({
      includeApiKeys: true,
      history: [],
      vocab: [],
      placements: [],
      roadmap: null,
      speechAnalyses: [],
      dailyGoalMinutes: 20,
      providers: mockProviders,
    });

    expect(payload.includesApiKeys).toBe(true);
    expect(payload.data.providers?.providers).toHaveLength(1);

    const parsed = parseBackupJson(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary.hasProviders).toBe(true);
      expect(parsed.payload.data.dailyGoalMinutes).toBe(20);
    }
  });

  it('rejects invalid or non-SpeakAI JSON cleanly', () => {
    const bad1 = parseBackupJson('not json at all');
    expect(bad1.ok).toBe(false);

    const bad2 = parseBackupJson(JSON.stringify({ app: 'OtherApp', data: {} }));
    expect(bad2.ok).toBe(false);
  });
});
