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
  createAudioBoostChain,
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

export const TIMEOUT_TTS_FALLBACK_NOTICE =
  'Kết nối chậm (>3s) — đang phát tạm giọng mẫu thiết bị';

export const VOICE_PREVIEW_TIMEOUT_MS = 3000;

const GEMINI_TTS_MODELS = [
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
];

const IDB_NAME = 'speakai_voice_preview_db';
const IDB_VERSION = 1;
const IDB_STORE = 'voice_samples';

interface CachedVoiceSample {
  base64Audio: string;
  mimeType: string;
  updatedAt?: number;
}

const sessionSampleCache = new Map<string, CachedVoiceSample>();
let prefetchedOnce = false;
let prefetchInFlight: Promise<boolean> | null = null;

let activeGen = 0;
let activeAbortController: AbortController | null = null;
let activeStopPlayback: (() => void) | null = null;
let activeVoiceId: string | null = null;
let activeEndNotifier: (() => void) | null = null;

function buildSpeedCacheKey(voiceId: string, speed: number): string {
  const normalized = Math.round(Math.max(0.7, Math.min(1.3, speed)) * 100) / 100;
  return `${voiceId}@${normalized.toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// IndexedDB Persistent Audio Cache (gracefully no-ops if unavailable)
// ---------------------------------------------------------------------------

function openPreviewDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetSample(key: string): Promise<CachedVoiceSample | null> {
  const db = await openPreviewDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result as CachedVoiceSample | undefined;
        resolve(val && val.base64Audio ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutSample(key: string, sample: CachedVoiceSample): Promise<void> {
  const db = await openPreviewDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ ...sample, updatedAt: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function loadCachedSample(voiceId: string, speed: number): Promise<CachedVoiceSample | null> {
  const speedKey = buildSpeedCacheKey(voiceId, speed);
  const mem = sessionSampleCache.get(speedKey) || sessionSampleCache.get(voiceId);
  if (mem) return mem;

  const fromIdb = (await idbGetSample(speedKey)) || (await idbGetSample(voiceId));
  if (fromIdb) {
    sessionSampleCache.set(voiceId, fromIdb);
    sessionSampleCache.set(speedKey, fromIdb);
    return fromIdb;
  }
  return null;
}

function saveCachedSample(voiceId: string, speed: number, sample: CachedVoiceSample): void {
  const speedKey = buildSpeedCacheKey(voiceId, speed);
  sessionSampleCache.set(voiceId, sample);
  sessionSampleCache.set(speedKey, sample);
  void idbPutSample(speedKey, sample);
  void idbPutSample(voiceId, sample);
}

// ---------------------------------------------------------------------------
// Public Helpers
// ---------------------------------------------------------------------------

export function getTutorVoiceProfile(voiceIdOrName: string): TutorVoiceProfile {
  const needle = (voiceIdOrName || '').trim().toLowerCase();
  return (
    TUTOR_VOICE_PROFILES.find(
      (v) => v.id.toLowerCase() === needle || v.displayName.toLowerCase() === needle,
    ) || TUTOR_VOICE_PROFILES[0]
  );
}

/**
 * Short, natural 7-word sample sentence for fast first-byte TTS generation (<1-1.5s).
 */
export function buildVoicePreviewText(profile: TutorVoiceProfile): string {
  return `Hi! I'm ${profile.displayName}. Let's practice English together!`;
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
  const uniqueVoices = new Set<string>();
  for (const k of sessionSampleCache.keys()) {
    uniqueVoices.add(k.split('@')[0]);
  }
  return uniqueVoices.size;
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

// ---------------------------------------------------------------------------
// PCM / AudioBuffer Decoding & Streaming Playback
// ---------------------------------------------------------------------------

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

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function pcmBytesToAudioBuffer(
  ctx: AudioContext,
  bytes: Uint8Array,
  sampleRate: number,
): AudioBuffer {
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768.0;
  }
  const audioBuffer = ctx.createBuffer(1, Math.max(1, float32.length), sampleRate);
  audioBuffer.getChannelData(0).set(float32);
  return audioBuffer;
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
    return pcmBytesToAudioBuffer(ctx, bytes, sampleRate);
  }

  // Fallback for container formats (wav/mp3/ogg)
  const copy = bytes.slice().buffer;
  return await ctx.decodeAudioData(copy);
}

function extractInlineAudioParts(data: any): Array<{ base64: string; mimeType: string }> {
  const out: Array<{ base64: string; mimeType: string }> = [];
  const parts = data?.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    const inline = part?.inlineData;
    if (inline?.data) {
      out.push({
        base64: String(inline.data),
        mimeType: String(inline.mimeType || 'audio/L16;codec=pcm;rate=24000'),
      });
    }
  }
  return out;
}

interface FetchSampleResult {
  sample: CachedVoiceSample | null;
  streamedAlready: boolean;
  timedOut: boolean;
}

/**
 * Fetches Gemini TTS sample. When `onFirstStreamChunk` is supplied and the browser
 * supports ReadableStream SSE (`streamGenerateContent?alt=sse`), starts playing
 * the very first audio packet immediately while accumulating the full buffer for cache.
 */
async function fetchGeminiVoiceSample(
  apiKey: string,
  profile: TutorVoiceProfile,
  signal: AbortSignal,
  onStreamChunk?: (chunk: { base64: string; mimeType: string }) => void,
): Promise<FetchSampleResult> {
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
    if (signal.aborted) return { sample: null, streamedAlready: false, timedOut: true };
    try {
      const useStream = Boolean(onStreamChunk);
      const action = useStream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:${action}key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal,
      });

      if (res.status === 429 || res.status === 401 || res.status === 403) {
        return { sample: null, streamedAlready: false, timedOut: false };
      }
      if (!res.ok) {
        continue;
      }

      // If response has a ReadableStream body AND we requested SSE streaming, parse incrementally
      const contentType = res.headers?.get?.('content-type') || '';
      if (useStream && res.body && typeof res.body.getReader === 'function' && /event-stream/i.test(contentType)) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        const rawChunks: Uint8Array[] = [];
        let detectedMime = 'audio/L16;codec=pcm;rate=24000';
        let streamedAny = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(jsonStr);
              const audioParts = extractInlineAudioParts(parsed);
              for (const part of audioParts) {
                detectedMime = part.mimeType;
                rawChunks.push(base64ToUint8Array(part.base64));
                streamedAny = true;
                onStreamChunk?.(part);
              }
            } catch {
              // skip malformed SSE chunk
            }
          }
        }

        if (rawChunks.length > 0) {
          const merged = concatUint8Arrays(rawChunks);
          return {
            sample: {
              base64Audio: uint8ArrayToBase64(merged),
              mimeType: detectedMime,
            },
            streamedAlready: streamedAny,
            timedOut: false,
          };
        }
        continue;
      }

      // Standard JSON response (non-stream or mocked fetch)
      const data = await res.json();
      const parts = extractInlineAudioParts(data);
      if (parts.length > 0) {
        const first = parts[0];
        return {
          sample: {
            base64Audio: first.base64,
            mimeType: first.mimeType,
          },
          streamedAlready: false,
          timedOut: false,
        };
      }
    } catch {
      if (signal.aborted) {
        return { sample: null, streamedAlready: false, timedOut: true };
      }
      // try next model candidate or fall back to device TTS
    }
  }
  return { sample: null, streamedAlready: false, timedOut: false };
}

export type PreviewAudioSource = 'gemini-api' | 'gemini-cache' | 'device-tts' | 'cancelled';

export interface PreviewVoiceOptions {
  voiceId: string;
  speechSpeed?: number;
  gain?: number;
  geminiApiKey?: string | null;
  timeoutMs?: number;
  onStateChange?: (state: 'loading' | 'playing' | 'idle') => void;
  onNotice?: (notice: string | null) => void;
}

export interface PreviewVoiceResult {
  source: PreviewAudioSource;
  voiceId: string;
  notice: string | null;
}

/**
 * Silently prefetches at most 1 default voice sample in the background when the
 * user opens the voice selector and has a Gemini API key configured.
 */
export async function prefetchTutorVoice(
  voiceId: string,
  geminiApiKey?: string | null,
  speechSpeed = 1.0,
): Promise<boolean> {
  if (prefetchedOnce) return false;
  if (prefetchInFlight) return prefetchInFlight;

  const apiKey = geminiApiKey ? cleanApiKey(geminiApiKey) : '';
  if (!apiKey || !isGoogleApiKey(apiKey)) return false;

  const profile = getTutorVoiceProfile(voiceId);
  const speed = Math.max(0.7, Math.min(1.3, speechSpeed));

  prefetchInFlight = (async () => {
    try {
      const existing = await loadCachedSample(profile.id, speed);
      if (existing) {
        prefetchedOnce = true;
        return true;
      }
      prefetchedOnce = true;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), VOICE_PREVIEW_TIMEOUT_MS + 1500);
      try {
        const res = await fetchGeminiVoiceSample(apiKey, profile, ctrl.signal);
        if (res.sample) {
          saveCachedSample(profile.id, speed, res.sample);
          return true;
        }
        return false;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return false;
    } finally {
      prefetchInFlight = null;
    }
  })();

  return prefetchInFlight;
}

/**
 * Plays a short voice sample for the chosen tutor voice.
 * - MUST be called inside a user `onClick` handler (calls `unlockAudioSync()` synchronously).
 * - Immediately stops any previously playing preview.
 * - Uses IndexedDB + session memory cache for instant 0ms playback from 2nd listen onward.
 * - Streams first audio packet immediately when SSE streaming is available.
 * - Enforces a strict 3-second timeout fallback to device `speechSynthesis` so UI never hangs.
 */
export async function previewTutorVoice(
  options: PreviewVoiceOptions,
): Promise<PreviewVoiceResult> {
  const profile = getTutorVoiceProfile(options.voiceId);
  const speed = Math.max(0.7, Math.min(1.3, options.speechSpeed ?? 1.0));
  const gain = clampAudioGain(options.gain ?? loadAudioBoostSettings().aiVolumeGain);
  const timeoutMs = Math.max(500, options.timeoutMs ?? VOICE_PREVIEW_TIMEOUT_MS);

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
    // 2. Check memory + IndexedDB persistent cache first (0ms instant hit)
    let sample = await loadCachedSample(profile.id, speed);
    if (gen !== activeGen) {
      return { source: 'cancelled', voiceId: profile.id, notice: null };
    }
    const fromCache = Boolean(sample);

    if (!sample) {
      options.onStateChange?.('loading');
      options.onNotice?.(null);

      const ctrl = new AbortController();
      activeAbortController = ctrl;
      let firstChunkReceived = false;
      let timedOutByWatchdog = false;
      const timeoutId =
        typeof window !== 'undefined'
          ? window.setTimeout(() => {
              if (!firstChunkReceived) {
                timedOutByWatchdog = true;
                ctrl.abort();
              }
            }, timeoutMs)
          : setTimeout(() => {
              if (!firstChunkReceived) {
                timedOutByWatchdog = true;
                ctrl.abort();
              }
            }, timeoutMs);

      // Prepare streaming audio scheduler so first SSE packet plays immediately
      const streamCtx = getSharedAudioContext();
      const streamSources: AudioBufferSourceNode[] = [];
      let streamChain: ReturnType<typeof createAudioBoostChain> | null = null;
      let nextPlayTime = 0;
      let streamFinished = false;

      const cleanupStream = () => {
        for (const s of streamSources) {
          try {
            s.onended = null;
            s.stop();
            s.disconnect();
          } catch {
            // ignore
          }
        }
        streamSources.length = 0;
        streamChain?.disconnect();
        streamChain = null;
      };

      const onStreamChunk = (chunk: { base64: string; mimeType: string }) => {
        if (gen !== activeGen || !streamCtx) return;
        const mime = chunk.mimeType.toLowerCase();
        if (mime && !/pcm|l16/i.test(mime)) return;

        if (!firstChunkReceived) {
          firstChunkReceived = true;
          clearTimeout(timeoutId);
          if (streamCtx.state === 'suspended') {
            streamCtx.resume().catch(() => {});
          }
          streamChain = createAudioBoostChain(streamCtx, gain);
          nextPlayTime = streamCtx.currentTime + 0.04;
          activeStopPlayback = cleanupStream;
          options.onNotice?.(null);
          options.onStateChange?.('playing');
        }

        try {
          const bytes = base64ToUint8Array(chunk.base64);
          const sr = parseSampleRateFromMime(mime);
          const audioBuf = pcmBytesToAudioBuffer(streamCtx, bytes, sr);
          const src = streamCtx.createBufferSource();
          src.buffer = audioBuf;
          src.playbackRate.value = speed;
          src.connect(streamChain ? streamChain.input : streamCtx.destination);
          const startAt = Math.max(streamCtx.currentTime + 0.02, nextPlayTime);
          src.start(startAt);
          nextPlayTime = startAt + audioBuf.duration / speed;
          streamSources.push(src);

          src.onended = () => {
            const idx = streamSources.indexOf(src);
            if (idx !== -1) streamSources.splice(idx, 1);
            if (streamFinished && streamSources.length === 0 && gen === activeGen) {
              cleanupStream();
              activeStopPlayback = null;
              activeVoiceId = null;
              activeEndNotifier = null;
              options.onStateChange?.('idle');
            }
          };
        } catch {
          // ignore individual chunk decode issues
        }
      };

      let fetched: FetchSampleResult;
      try {
        fetched = await fetchGeminiVoiceSample(apiKey, profile, ctrl.signal, onStreamChunk);
      } finally {
        clearTimeout(timeoutId);
        if (activeAbortController === ctrl) {
          activeAbortController = null;
        }
        streamFinished = true;
      }

      if (gen !== activeGen) {
        cleanupStream();
        return { source: 'cancelled', voiceId: profile.id, notice: null };
      }

      sample = fetched.sample;
      if (sample) {
        saveCachedSample(profile.id, speed, sample);
      }

      if (fetched.streamedAlready && firstChunkReceived) {
        if (streamSources.length === 0 && gen === activeGen) {
          cleanupStream();
          activeStopPlayback = null;
          activeVoiceId = null;
          activeEndNotifier = null;
          options.onStateChange?.('idle');
        }
        return {
          source: 'gemini-api',
          voiceId: profile.id,
          notice: null,
        };
      }

      if (!sample && (timedOutByWatchdog || fetched.timedOut)) {
        return playDeviceFallback(TIMEOUT_TTS_FALLBACK_NOTICE);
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
  prefetchedOnce = false;
  prefetchInFlight = null;
  activeGen = 0;
}
