import { describe, it, expect } from 'vitest';
import {
  VOCAB_TOPIC_PACKS,
  detectSpokenTargetWords,
  matchesTargetWord,
} from './target-words';

describe('target-words matching', () => {
  it('matches exact words, plurals, and verb conjugations (-ed, -ing, irregulars)', () => {
    expect(matchesTargetWord('I am preparing for my entrance exam.', 'prepare for')).toBe(true);
    expect(matchesTargetWord('I prepared for the test yesterday.', 'prepare for')).toBe(true);
    expect(matchesTargetWord('Sometimes I feel overwhelmed by homework.', 'overwhelmed')).toBe(true);
    expect(matchesTargetWord('The workload can overwhelm me.', 'overwhelmed')).toBe(true);
    expect(matchesTargetWord('I took ownership of the launch.', 'take ownership')).toBe(true);
    expect(matchesTargetWord('We collaborated on the project.', 'collaborate')).toBe(true);
    expect(matchesTargetWord('I prioritize urgent deadlines.', 'prioritize')).toBe(true);
  });

  it('does not false-positive on unrelated words', () => {
    expect(matchesTargetWord('I need to repair my car.', 'prepare for')).toBe(false);
    expect(matchesTargetWord('Hello, nice to meet you.', 'admission')).toBe(false);
  });

  it('detectSpokenTargetWords returns IDs of all target words spoken across user turns', () => {
    const studyPack = VOCAB_TOPIC_PACKS.find((p) => p.id === 'study_exams')!;
    const utterances = [
      'Right now I am preparing for my final exams.',
      'I hope to get admission to a good university.',
    ];
    const hits = detectSpokenTargetWords(utterances, studyPack.words);
    expect(hits).toContain('study-prepare');
    expect(hits).toContain('study-admission');
    expect(hits).not.toContain('study-concentrate');
    expect(hits).not.toContain('study-manage-time');
  });
});
