import { describe, it, expect } from 'vitest';
import {
  isThoughtPart,
  mergeStreamingChunk,
  sanitizeAiText,
} from './transcript-sanitizer';
import { mergeTranscript } from './transcript';

describe('transcript-sanitizer', () => {
  it('strips <ctrl46>, pipe tokens, and invisible control characters completely', () => {
    expect(sanitizeAiText('<ctrl46>')).toBe('');
    expect(sanitizeAiText('<ctrl46>Hello there!<ctrl12><|eot_id|>')).toBe('Hello there!');
    expect(sanitizeAiText('Nice\u200B\uFEFF work\u0007!')).toBe('Nice work!');
  });

  it('strips leaked markdown chain-of-thought headers and meta-reasoning paragraphs', () => {
    const leaked =
      "**Analyzing the User's Input**\nI am reflecting on the user's exam stress and setting the stage for an encouraging follow-up.\n\nThat sounds intense! How are you preparing for your exam?";
    expect(sanitizeAiText(leaked)).toBe('That sounds intense! How are you preparing for your exam?');

    const pureThought =
      "**Setting the Stage**\nI'm setting the stage to greet the user warmly according to my persona.";
    expect(sanitizeAiText(pureThought)).toBe('');

    expect(isThoughtPart({ thought: true, text: 'Hello!' })).toBe(true);
    expect(isThoughtPart({ thought: false, text: '<ctrl46>' })).toBe(true);
    expect(isThoughtPart({ thought: false, text: 'How is your day going?' })).toBe(false);
  });

  it('inserts missing spaces after punctuation without breaking decimals or times', () => {
    expect(sanitizeAiText('Great job!What did you study?I studied math,physics,and English.')).toBe(
      'Great job! What did you study? I studied math, physics, and English.',
    );
    expect(sanitizeAiText('Meet me at 10:30 for 3.5 hours with 1,000 students.')).toBe(
      'Meet me at 10:30 for 3.5 hours with 1,000 students.',
    );
  });

  it('mergeStreamingChunk fixes boundary gluing while preserving subword tokens', () => {
    let acc = '';
    acc = mergeStreamingChunk(acc, 'Hel');
    acc = mergeStreamingChunk(acc, 'lo!');
    acc = mergeStreamingChunk(acc, 'How');
    acc = mergeStreamingChunk(acc, ' are you?');
    acc = mergeStreamingChunk(acc, '<ctrl46>');
    acc = mergeStreamingChunk(acc, 'Are you ready?');
    expect(acc).toBe('Hello! How are you? Are you ready?');
  });

  it('mergeTranscript starts a fresh clean AI entry after user turn and ignores pure <ctrl46> turns', () => {
    const t1 = mergeTranscript([], 'model', 'First question?', true);
    const t2 = mergeTranscript(t1, 'user', 'I am preparing for my exam.', true);
    const t3 = mergeTranscript(t2, 'model', '<ctrl46>', false);
    expect(t3).toHaveLength(2); // pure ctrl token did not pollute transcript
    const t4 = mergeTranscript(t3, 'model', 'Awesome!Which subject?', true);
    expect(t4).toHaveLength(3);
    expect(t4[2].text).toBe('Awesome! Which subject?');
  });
});
