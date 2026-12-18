import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  unlockAudioSync,
  getPreferredEnglishVoice,
  isAudioUnlocked,
  __resetAudioUnlockForTests,
} from './audio-unlock';

describe('audio-unlock', () => {
  beforeEach(() => {
    __resetAudioUnlockForTests();
    vi.restoreAllMocks();
  });

  it('unlocks AudioContext and speechSynthesis synchronously inside a user gesture', () => {
    const startSpy = vi.fn();
    const connectSpy = vi.fn();
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const speakSpy = vi.fn();
    const synthResumeSpy = vi.fn();

    class MockAudioContext {
      state = 'suspended';
      sampleRate = 24000;
      destination = {};
      resume = resumeSpy;
      createBuffer = vi.fn(() => ({}));
      createBufferSource = vi.fn(() => ({
        buffer: null,
        connect: connectSpy,
        start: startSpy,
      }));
    }

    class MockUtterance {
      text: string;
      volume = 1;
      rate = 1;
      lang = '';
      constructor(text: string) {
        this.text = text;
      }
    }

    const fakeWindow = {
      AudioContext: MockAudioContext,
      speechSynthesis: {
        getVoices: vi.fn(() => [
          { name: 'Google US English', lang: 'en-US' },
          { name: 'Vietnamese', lang: 'vi-VN' },
        ]),
        resume: synthResumeSpy,
        speak: speakSpy,
        addEventListener: vi.fn(),
      },
    };

    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);

    const result = unlockAudioSync();
    expect(result).toBe(true);
    expect(isAudioUnlocked()).toBe(true);
    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(startSpy).toHaveBeenCalledWith(0);
    expect(synthResumeSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy).toHaveBeenCalledTimes(1);

    const picked = getPreferredEnglishVoice();
    expect(picked?.name).toBe('Google US English');

    vi.unstubAllGlobals();
  });

  it('falls back to en-GB or any en voice when Google US English is absent', () => {
    const fakeWindow = {
      speechSynthesis: {
        getVoices: vi.fn(() => [
          { name: 'Vietnamese', lang: 'vi-VN' },
          { name: 'British Voice', lang: 'en-GB' },
        ]),
        addEventListener: vi.fn(),
      },
    };
    vi.stubGlobal('window', fakeWindow);

    const picked = getPreferredEnglishVoice();
    expect(picked?.lang).toBe('en-GB');

    vi.unstubAllGlobals();
  });
});
