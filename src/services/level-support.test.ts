import { describe, it, expect } from 'vitest';
import {
  SUPPORT_LEVEL_CONFIGS,
  buildContextualSuggestions,
  cefrToSupportLevel,
  estimateVocabDistribution,
  evaluateTurnQuality,
} from './level-support';

describe('level-support: Adaptive Vietnamese translation & reply hints', () => {
  it('maps CEFR levels accurately to basic / intermediate / advanced support tiers', () => {
    expect(cefrToSupportLevel('A1')).toBe('basic');
    expect(cefrToSupportLevel('A2')).toBe('basic');
    expect(cefrToSupportLevel('B1')).toBe('intermediate');
    expect(cefrToSupportLevel('B2')).toBe('advanced');
    expect(cefrToSupportLevel('C1')).toBe('advanced');
    expect(cefrToSupportLevel('C2')).toBe('advanced');
  });

  it('enables auto Vietnamese translation for basic and C1 upgrade for advanced', () => {
    expect(SUPPORT_LEVEL_CONFIGS.basic.autoShowViTranslation).toBe(true);
    expect(SUPPORT_LEVEL_CONFIGS.basic.autoShowBilingualReplies).toBe(true);
    expect(SUPPORT_LEVEL_CONFIGS.intermediate.autoShowViTranslation).toBe(false);
    expect(SUPPORT_LEVEL_CONFIGS.intermediate.showPhraseStrip).toBe(true);
    expect(SUPPORT_LEVEL_CONFIGS.advanced.showC1Upgrade).toBe(true);
  });

  it('builds bilingual EN-VI suggestions tailored to role and context', () => {
    const interviewCards = buildContextualSuggestions(
      'Tell me about a challenging project you led.',
      'job_interview',
      'basic',
    );
    expect(interviewCards).toHaveLength(3);
    expect(interviewCards[0].en.length).toBeGreaterThan(10);
    expect(interviewCards[0].vi.length).toBeGreaterThan(10);
    expect(interviewCards[0].starter.length).toBeGreaterThan(3);
  });

  it('evaluates turn quality and estimates CEFR A1-C2 vocabulary distribution', () => {
    const goodBadge = evaluateTurnQuality(
      'I proactively aligned stakeholders and delivered the release ahead of schedule with measurable impact.',
      [],
    );
    expect(goodBadge.tier).toBe('excellent');

    const dist = estimateVocabDistribution(
      'I proactively aligned stakeholders to implement a scalable strategy because this project is important.',
    );
    expect(dist.C1 + dist.C2).toBeGreaterThan(0);
    expect(dist.B2).toBeGreaterThan(0);
  });
});
