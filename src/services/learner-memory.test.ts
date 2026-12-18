import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildActiveRecallDirective,
  clearLearnerMemory,
  loadLearnerMemory,
  recordSessionToMemoryLocal,
} from './learner-memory';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('learner-memory', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    clearLearnerMemory();
  });

  it('records mistakes and vocab locally and builds an active-recall directive', () => {
    const profile = recordSessionToMemoryLocal({
      role: 'job_interview',
      topicTitle: 'Marketing Interview',
      transcript: [
        { id: 't1', role: 'model', text: 'What does success depend on in your role?', done: true },
        { id: 't2', role: 'user', text: 'It depend of the team alignment.', done: true },
      ],
      feedbackLogs: [
        {
          id: 'f1',
          userSpoke: 'depend of',
          betterAlternative: 'depends on',
          explanation: 'Dùng giới từ "on" sau động từ depend.',
          type: 'grammar',
          timestamp: '10:01',
        },
      ],
      vocabCards: [
        {
          id: 'v1',
          word: 'take ownership',
          phonetic: '/teɪk ˈoʊnərʃɪp/',
          definition: 'chủ động chịu trách nhiệm',
          contextSentence: 'I took ownership of the launch.',
          timestamp: '10:01',
        },
      ],
    });

    expect(profile.recurringMistakes).toHaveLength(1);
    expect(profile.recurringMistakes[0].correctExample).toBe('depends on');
    expect(profile.activePhrases).toContain('take ownership');

    const directive = buildActiveRecallDirective(profile);
    expect(directive).toContain('depends on');
    expect(directive).toContain('take ownership');
    expect(directive).toContain('ACTIVE-RECALL');
  });

  it('marks a recurring mistake as mastered after learner uses the correct form in 2 subsequent sessions', () => {
    recordSessionToMemoryLocal({
      role: 'friendly_chat',
      transcript: [{ id: 't1', role: 'user', text: 'I am interesting in music', done: true }],
      feedbackLogs: [
        {
          id: 'f1',
          userSpoke: 'interesting in',
          betterAlternative: 'interested in',
          explanation: 'Tính từ đuôi -ed cho cảm xúc người.',
          type: 'grammar',
          timestamp: '10:00',
        },
      ],
      vocabCards: [],
    });

    // Session 2: user uses "interested in" correctly
    recordSessionToMemoryLocal({
      role: 'friendly_chat',
      transcript: [{ id: 't2', role: 'user', text: 'I am really interested in jazz.', done: true }],
      feedbackLogs: [],
      vocabCards: [],
    });
    expect(loadLearnerMemory().recurringMistakes[0].masteryStreak).toBe(1);
    expect(loadLearnerMemory().recurringMistakes[0].mastered).toBe(false);

    // Session 3: user uses "interested in" correctly again -> mastered!
    recordSessionToMemoryLocal({
      role: 'friendly_chat',
      transcript: [{ id: 't3', role: 'user', text: 'I have always been interested in travel.', done: true }],
      feedbackLogs: [],
      vocabCards: [],
    });
    expect(loadLearnerMemory().recurringMistakes[0].masteryStreak).toBe(2);
    expect(loadLearnerMemory().recurringMistakes[0].mastered).toBe(true);
  });
});
