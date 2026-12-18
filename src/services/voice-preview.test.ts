import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEVICE_TTS_FALLBACK_NOTICE,
  TIMEOUT_TTS_FALLBACK_NOTICE,
  TUTOR_VOICE_PROFILES,
  __resetVoicePreviewForTests,
  buildVoicePreviewText,
  getVoicePreviewCacheSize,
  prefetchTutorVoice,
  previewTutorVoice,
  stopVoicePreview,
} from './voice-preview';
import { __resetAudioUnlockForTests } from '../utils/audio-unlock';

function setupBrowserAudioMocks() {
  const cancelSpy = vi.fn();
  const speakSpy = vi.fn();
  const sourceStopSpies: Array<ReturnType<typeof vi.fn>> = [];
  const spokenUtterances: Array<{ text: string; volume: number; rate: number; lang: string }> = [];

  class MockAudioContext {
    state = 'running';
    sampleRate = 24000;
    currentTime = 0;
    destination = { id: 'dest' };
    resume = vi.fn().mockResolvedValue(undefined);
    createBuffer = vi.fn((_ch: number, len: number) => ({
      duration: len / 24000,
      getChannelData: () => new Float32Array(len),
    }));
    createBufferSource = vi.fn(() => {
      const stopSpy = vi.fn();
      sourceStopSpies.push(stopSpy);
      return {
        buffer: null,
        playbackRate: { value: 1 },
        onended: null as null | (() => void),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: stopSpy,
      };
    });
    createGain = vi.fn(() => ({
      gain: { value: 1, setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));
    createDynamicsCompressor = vi.fn(() => ({
      threshold: { value: 0, setValueAtTime: vi.fn() },
      knee: { value: 0, setValueAtTime: vi.fn() },
      ratio: { value: 1, setValueAtTime: vi.fn() },
      attack: { value: 0, setValueAtTime: vi.fn() },
      release: { value: 0, setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));
  }

  class MockUtterance {
    text: string;
    volume = 0;
    rate = 1;
    lang = '';
    voice: unknown = null;
    onstart: null | (() => void) = null;
    onend: null | (() => void) = null;
    onerror: null | ((e: unknown) => void) = null;
    constructor(text: string) {
      this.text = text;
      spokenUtterances.push(this);
    }
  }

  const fakeWindow = {
    AudioContext: MockAudioContext,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    speechSynthesis: {
      getVoices: vi.fn(() => [
        { name: 'Google US English', lang: 'en-US' },
        { name: 'Daniel', lang: 'en-US' },
      ]),
      resume: vi.fn(),
      cancel: cancelSpy,
      speak: speakSpy,
      addEventListener: vi.fn(),
    },
  };

  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);

  return { cancelSpy, speakSpy, sourceStopSpies, spokenUtterances };
}

// 8-byte silent PCM16 base64 sample
const SAMPLE_PCM_BASE64 = btoa('\x00\x00\x01\x00\x02\x00\x03\x00');

describe('voice-preview', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    __resetAudioUnlockForTests();
    __resetVoicePreviewForTests();
  });

  it('exposes the 6 standard Gemini Live tutor voice profiles', () => {
    const ids = TUTOR_VOICE_PROFILES.map((v) => v.id);
    expect(ids).toEqual(['Aoede', 'Kore', 'Puck', 'Fenrir', 'Charon', 'Zephyr']);
  });

  it('falls back smoothly to device TTS (volume = 1.0) with notice when no API key is set', async () => {
    const { speakSpy, spokenUtterances } = setupBrowserAudioMocks();
    const notices: Array<string | null> = [];

    const res = await previewTutorVoice({
      voiceId: 'Aoede',
      speechSpeed: 0.9,
      geminiApiKey: null,
      onNotice: (n) => notices.push(n),
    });

    expect(res.source).toBe('device-tts');
    expect(res.notice).toBe(DEVICE_TTS_FALLBACK_NOTICE);
    expect(notices).toContain(DEVICE_TTS_FALLBACK_NOTICE);

    // Last utterance is the actual preview (first one is the silent unlock primer)
    const sampleUtter = spokenUtterances.find((u) => u.text.includes("Hi! I'm Chloe"));
    expect(sampleUtter).toBeDefined();
    expect(sampleUtter?.volume).toBe(1.0);
    expect(sampleUtter?.rate).toBe(0.9);
    expect(speakSpy).toHaveBeenCalled();
  });

  it('caches Gemini AI voice audio in session memory and stops previous audio when switching voices', async () => {
    const { sourceStopSpies } = setupBrowserAudioMocks();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/L16;codec=pcm;rate=24000',
                    data: SAMPLE_PCM_BASE64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const apiKey = 'AIzaSyFakeTestKey12345678901234567890';

    // First play: calls Gemini TTS API and caches audio
    const first = await previewTutorVoice({
      voiceId: 'Aoede',
      speechSpeed: 1.0,
      geminiApiKey: apiKey,
    });
    expect(first.source).toBe('gemini-api');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getVoicePreviewCacheSize()).toBe(1);

    // Note: sourceStopSpies[0] is the silent unlock buffer, sourceStopSpies[1] is Aoede's playback source
    const firstPlaybackStopSpy = sourceStopSpies[sourceStopSpies.length - 1];

    // Second play of same voice (even at different speed): uses session cache, 0 extra API calls!
    // Also immediately stops the previous playback source so voices never overlap.
    const second = await previewTutorVoice({
      voiceId: 'Aoede',
      speechSpeed: 1.15,
      geminiApiKey: apiKey,
    });
    expect(second.source).toBe('gemini-cache');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(firstPlaybackStopSpy).toHaveBeenCalledTimes(1);

    // Switching to another voice stops Aoede and fetches Kore
    const secondPlaybackStopSpy = sourceStopSpies[sourceStopSpies.length - 1];
    const third = await previewTutorVoice({
      voiceId: 'Kore',
      speechSpeed: 1.0,
      geminiApiKey: apiKey,
    });
    expect(third.source).toBe('gemini-api');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(secondPlaybackStopSpy).toHaveBeenCalledTimes(1);
    expect(getVoicePreviewCacheSize()).toBe(2);

    stopVoicePreview();
  });

  it('falls back to device TTS when Gemini API returns 429 rate limit', async () => {
    setupBrowserAudioMocks();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Resource exhausted' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await previewTutorVoice({
      voiceId: 'Puck',
      speechSpeed: 1.0,
      geminiApiKey: 'AIzaSyFakeTestKey12345678901234567890',
    });

    expect(res.source).toBe('device-tts');
    expect(res.notice).toBe(DEVICE_TTS_FALLBACK_NOTICE);
    expect(getVoicePreviewCacheSize()).toBe(0);
  });

  it('uses a short 6-8 word preview prompt and falls back cleanly on timeout', async () => {
    setupBrowserAudioMocks();
    const promptWords = buildVoicePreviewText(TUTOR_VOICE_PROFILES[0]).trim().split(/\s+/).length;
    expect(promptWords).toBeGreaterThanOrEqual(6);
    expect(promptWords).toBeLessThanOrEqual(8);

    // Fetch never resolves until aborted by watchdog timeout
    const fetchMock = vi.fn(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new Error('Aborted'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await previewTutorVoice({
      voiceId: 'Aoede',
      speechSpeed: 1.0,
      timeoutMs: 550,
      geminiApiKey: 'AIzaSyFakeTestKey12345678901234567890',
    });

    expect(res.source).toBe('device-tts');
    expect(res.notice).toBe(TIMEOUT_TTS_FALLBACK_NOTICE);
  });

  it('prefetches at most 1 default voice in background and serves subsequent preview from cache', async () => {
    setupBrowserAudioMocks();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/L16;codec=pcm;rate=24000',
                    data: SAMPLE_PCM_BASE64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const apiKey = 'AIzaSyFakeTestKey12345678901234567890';

    const ok1 = await prefetchTutorVoice('Aoede', apiKey, 1.0);
    const ok2 = await prefetchTutorVoice('Kore', apiKey, 1.0); // skipped: max 1 prefetch
    expect(ok1).toBe(true);
    expect(ok2).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const played = await previewTutorVoice({
      voiceId: 'Aoede',
      speechSpeed: 1.0,
      geminiApiKey: apiKey,
    });
    expect(played.source).toBe('gemini-cache');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
