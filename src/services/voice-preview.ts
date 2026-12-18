import { Provider } from '../types';
import { cleanApiKey, isGoogleApiKey } from './providers';
import {
  getSharedAudioContext,
  speakEnglishTTS,
  stopEnglishTTS,
  unlockAudioSync,
} from '../utils/audio-unlock';
import {
  clampAudioGain,
  loadAudioBoostSettings,
  playBufferWithBoost,
} from '../utils/audio-boost';

export interface TutorVoiceProfile {
  /** Standard Gemini Live voice name */
  id: 'Aoede' | 'Kore' | 'Puck' | 'Fenrir' | 'Charon' | 'Zephyr';
  displayName: string;
  gender: 'female' | 'male';
  traitsVi: string;
  traitsEn: string;
  labelVi: string;
  recommended?: boolean;
}

export const TUTOR_VOICE_PROFILES: TutorVoiceProfile[] = [
  {
    id: 'Aoede',
    displayName: 'Chloe',
    gender: 'female',
    traitsVi: 'Nữ • Ấm áp, tự nhiên',
    traitsEn: 'Female • Warm, natural',
    labelVi: 'Chloe (Nữ • Ấm áp, tự nhiên — Khuyên dùng)',
    recommended: true,
  },
  {
    id: 'Kore',
    displayName: 'Maya',
    gender: 'female',
    traitsVi: 'Nữ • Rõ ràng, chuyên nghiệp',
    traitsEn: 'Female • Clear, professional',
    labelVi: 'Maya (Nữ • Rõ ràng, chuyên nghiệp)',
  },
  {
    id: 'Puck',
    displayName: 'Liam',
    gender: 'male',
    traitsVi: 'Nam • Năng động, thân thiện',
    traitsEn: 'Male • Upbeat, friendly',
    labelVi: 'Liam (Nam • Năng động, thân thiện)',
  },
  {
    id: 'Fenrir',
    displayName: 'Noah',
    gender: 'male',
    traitsVi: 'Nam • Trầm ấm, chậm rãi',
    traitsEn: 'Male • Deep, steady pace',
    labelVi: 'Noah (Nam • Trầm ấm, chậm rãi)',
  },
  {
    id: 'Charon',
    displayName: 'David',
    gender: 'male',
    traitsVi: 'Nam • Điềm đạm, chuẩn phỏng vấn',
    traitsEn: 'Male • Calm, interview-ready',
    labelVi: 'David (Nam • Điềm đạm, chuẩn phỏng vấn)',
  },
  {
    id: 'Zephyr',
    displayName: 'Emma',
    gender: 'female',
    traitsVi: 'Nữ • Trẻ trung, dễ nghe',
    traitsEn: 'Female • Youthful, crisp',
    labelVi: 'Emma (Nữ • Trẻ trung, dễ nghe)',
  },
];

export const DEVICE_TTS_FALLBACK_NOTICE =
  'Đang nghe giọng mẫu thiết bị — gắn API Key để nghe giọng AI thật';

const GEMINI_TTS_MODELS = [
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-3.8-flash-tts',
];

interface CachedVoiceSample {
  base64Audio: string;
  mimeType: string;
}

const sessionSampleCache = new Map<string, CachedVoiceSample>();

let activeGen = 0;
let activeAbortController: AbortController | null = null;
let activeStopPlayback: (() => void) | null = null;
let activeVoiceId: string | null = null;
let activeEndNotifier: (() => void) | null = null;

export function getTutorVoiceProfile(voiceIdOrName: string): TutorVoiceProfile {
  const needle = (voiceIdOrName || '').trim().toLowerCase();
  return (
    TUTOR_VOICE_PROFILES.find(
      (v) => v.id.toLowerCase() === needle || v.displayName.toLowerCase() === needle,
    ) || TUTOR_VOICE_PROFILES[0]
  );
}

export function buildVoicePreviewText(profile: TutorVoiceProfile): string {
  return `Hi! I'm ${profile.displayName}, your personal English coach. Let's make speaking natural and confident today!`;
}

/**
 * Extracts a usable Google Gemini API key from configured providers (if any).
 */
export function findGeminiApiKey(providers: Provider[]): string | null {
  for (const p of providers || []) {
    if (!p.keys || p.keys.length === 0) continue;
    const ordered = [
      p.keys[Math.min(Math.max(p.keyIndex || 0, 0), p.keys.length - 1)],
      ...p.keys,
    ];
    for (const raw of ordered) {
      const cleaned = cleanApiKey(raw);
      if (cleaned && isGoogleApiKey(cleaned)) {
        return cleaned;
      }
    }
  }
  return null;
}

export function getActivePreviewVoiceId(): string | null {
  return activeVoiceId;
}

export function getVoicePreviewCacheSize(): number {
  return sessionSampleCache.size;
}

/**
 * Immediately stops any playing or loading voice preview (both Web Audio and SpeechSynthesis).
 */
export function stopVoicePreview(): void {
  activeGen += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }
  if (activeStopPlayback) {
    const stopFn = activeStopPlayback;
    activeStopPlayback = null;
    try {
      stopFn();
    } catch {
      // ignore
    }
  }
  stopEnglishTTS();
  activeVoiceId = null;
  if (activeEndNotifier) {
    const notify = activeEndNotifier;
    activeEndNotifier = null;
    notify();
  }
}

function parseSampleRateFromMime(mimeType: string): number {
  const m = /rate=(\d+)/i.exec(mimeType || '');
  const parsed = m ? Number(m[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 48000 ? parsed : 24000;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function decodeSampleToAudioBuffer(
  ctx: AudioContext,
  sample: CachedVoiceSample,
): Promise<AudioBuffer> {
  const bytes = base64ToUint8Array(sample.base64Audio);
  const mime = (sample.mimeType || '').toLowerCase();

  // Gemini TTS typically returns raw 16-bit signed PCM at 24kHz (audio/L16 or audio/pcm)
  if (!mime || /pcm|l16/i.test(mime)) {
    const sampleRate = parseSampleRateFromMime(mime);
    const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768.0;
    }
    const audioBuffer = ctx.createBuffer(1, Math.max(1, float32.length), sampleRate);
    audioBuffer.getChannelData(0).set(float32);
    return audioBuffer;
  }

  // Fallback for container formats (wav/mp3/ogg)
  const copy = bytes.slice().buffer;
  return await ctx.decodeAudioData(copy);
}

async function fetchGeminiVoiceSample(
  apiKey: string,
  profile: TutorVoiceProfile,
  signal: AbortSignal,
): Promise<CachedVoiceSample | null> {
  const sampleText = buildVoicePreviewText(profile);
  const payload = JSON.stringify({
    contents: [
      {
        parts: [{ text: sampleText }],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: profile.id,
          },
        },
      },
    },
  });

  for (const model of GEMINI_TTS_MODELS) {
    if (signal.aborted) return null;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal,
      });

      if (res.status === 429 || res.status === 401 || res.status === 403) {
        return null;
      }
      if (!res.ok) {
        continue;
      }

      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        const inline = part?.inlineData;
        if (inline?.data) {
          return {
            base64Audio: String(inline.data),
            mimeType: String(inline.mimeType || 'audio/L16;codec=pcm;rate=24000'),
          };
        }
      }
    } catch {
      if (signal.aborted) return null;
      // try next model candidate or fall back to device TTS
    }
  }
  return null;
}

export type PreviewAudioSource = 'gemini-api' | 'gemini-cache' | 'device-tts' | 'cancelled';

export interface PreviewVoiceOptions {
  voiceId: string;
  speechSpeed?: number;
  gain?: number;
  geminiApiKey?: string | null;
  onStateChange?: (state: 'loading' | 'playing' | 'idle') => void;
  onNotice?: (notice: string | null) => void;
}

export interface PreviewVoiceResult {
  source: PreviewAudioSource;
  voiceId: string;
  notice: string | null;
}

/**
 * Plays a short voice sample for the chosen tutor voice.
 * - MUST be called inside a user `onClick` handler (calls `unlockAudioSync()` synchronously).
 * - Immediately stops any previously playing preview.
 * - Prioritizes real Gemini AI voice (with in-memory session caching) + Web Audio boost chain.
 * - Seamlessly falls back to device `speechSynthesis` (`en-US`, `volume = 1.0`) when no key or API fails.
 */
export async function previewTutorVoice(
  options: PreviewVoiceOptions,
): Promise<PreviewVoiceResult> {
  const profile = getTutorVoiceProfile(options.voiceId);
  const speed = Math.max(0.7, Math.min(1.3, options.speechSpeed ?? 1.0));
  const gain = clampAudioGain(options.gain ?? loadAudioBoostSettings().aiVolumeGain);

  // 1. Immediately stop previous preview & unlock Android Chrome audio synchronously
  stopVoicePreview();
  unlockAudioSync();

  const gen = ++activeGen;
  activeVoiceId = profile.id;
  activeEndNotifier = () => {
    options.onStateChange?.('idle');
  };

  const playDeviceFallback = (notice: string): PreviewVoiceResult => {
    if (gen !== activeGen) {
      return { source: 'cancelled', voiceId: profile.id, notice: null };
    }
    options.onNotice?.(notice);
    options.onStateChange?.('playing');
    const started = speakEnglishTTS(buildVoicePreviewText(profile), {
      rate: speed,
      gender: profile.gender,
      onStart: () => {
        if (gen === activeGen) options.onStateChange?.('playing');
      },
      onEnd: () => {
        if (gen === activeGen) {
          activeVoiceId = null;
          activeEndNotifier = null;
          options.onStateChange?.('idle');
        }
      },
    });
    if (!started && gen === activeGen) {
      activeVoiceId = null;
      activeEndNotifier = null;
      options.onStateChange?.('idle');
    }
    return { source: 'device-tts', voiceId: profile.id, notice };
  };

  const apiKey = options.geminiApiKey ? cleanApiKey(options.geminiApiKey) : '';

  if (apiKey && isGoogleApiKey(apiKey)) {
    let sample = sessionSampleCache.get(profile.id) || null;
    let fromCache = Boolean(sample);

    if (!sample) {
      options.onStateChange?.('loading');
      options.onNotice?.(null);
      const ctrl = new AbortController();
      activeAbortController = ctrl;
      const timeoutId =
        typeof window !== 'undefined'
          ? window.setTimeout(() => ctrl.abort(), 10000)
          : setTimeout(() => ctrl.abort(), 10000);

      try {
        sample = await fetchGeminiVoiceSample(apiKey, profile, ctrl.signal);
      } finally {
        clearTimeout(timeoutId);
        if (activeAbortController === ctrl) {
          activeAbortController = null;
        }
      }

      if (gen !== activeGen) {
        return { source: 'cancelled', voiceId: profile.id, notice: null };
      }

      if (sample) {
        sessionSampleCache.set(profile.id, sample);
      }
    }

    if (sample) {
      try {
        const ctx = getSharedAudioContext();
        if (ctx) {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (gen !== activeGen) {
            return { source: 'cancelled', voiceId: profile.id, notice: null };
          }
          const audioBuffer = await decodeSampleToAudioBuffer(ctx, sample);
          if (gen !== activeGen) {
            return { source: 'cancelled', voiceId: profile.id, notice: null };
          }

          options.onNotice?.(null);
          options.onStateChange?.('playing');

          const handle = playBufferWithBoost(ctx, audioBuffer, {
            gain,
            playbackRate: speed,
            onEnded: () => {
              if (gen === activeGen) {
                activeStopPlayback = null;
                activeVoiceId = null;
                activeEndNotifier = null;
                options.onStateChange?.('idle');
              }
            },
          });
          activeStopPlayback = handle.stop;

          return {
            source: fromCache ? 'gemini-cache' : 'gemini-api',
            voiceId: profile.id,
            notice: null,
          };
        }
      } catch {
        // Fall through to device TTS if Web Audio decode fails
      }
    }
  }

  return playDeviceFallback(DEVICE_TTS_FALLBACK_NOTICE);
}

/**
 * Clears session cache and active preview state (for unit tests).
 */
export function __resetVoicePreviewForTests(): void {
  stopVoicePreview();
  sessionSampleCache.clear();
  activeGen = 0;
}
