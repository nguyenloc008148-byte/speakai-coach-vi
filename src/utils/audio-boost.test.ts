import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AUDIO_BOOST_STORAGE_KEY,
  COMPRESSOR_PRESET,
  DEFAULT_AI_GAIN,
  MAX_AI_GAIN,
  MIN_AI_GAIN,
  clampAudioGain,
  createAudioBoostChain,
  loadAudioBoostSettings,
  saveAudioBoostSettings,
} from './audio-boost';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

describe('audio-boost', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('clamps gain safely within [1.0, 3.0] and falls back to 1.8 for invalid values', () => {
    expect(clampAudioGain(0.2)).toBe(MIN_AI_GAIN);
    expect(clampAudioGain(-5)).toBe(MIN_AI_GAIN);
    expect(clampAudioGain(1.0)).toBe(1.0);
    expect(clampAudioGain(1.8)).toBe(1.8);
    expect(clampAudioGain(2.45)).toBe(2.45);
    expect(clampAudioGain(3.0)).toBe(MAX_AI_GAIN);
    expect(clampAudioGain(9.9)).toBe(MAX_AI_GAIN);
    expect(clampAudioGain(Number.NaN)).toBe(DEFAULT_AI_GAIN);
    expect(clampAudioGain(Number.POSITIVE_INFINITY)).toBe(DEFAULT_AI_GAIN);
  });

  it('wires GainNode -> DynamicsCompressorNode (preset) -> destination and clamps dynamic setGain', () => {
    const gainConnect = vi.fn();
    const gainDisconnect = vi.fn();
    const compConnect = vi.fn();
    const compDisconnect = vi.fn();

    const makeParam = () => ({
      value: 0,
      setValueAtTime: vi.fn(function (this: { value: number }, v: number) {
        this.value = v;
      }),
    });

    const mockGainNode = {
      gain: makeParam(),
      connect: gainConnect,
      disconnect: gainDisconnect,
    };

    const mockCompressor = {
      threshold: makeParam(),
      knee: makeParam(),
      ratio: makeParam(),
      attack: makeParam(),
      release: makeParam(),
      connect: compConnect,
      disconnect: compDisconnect,
    };

    const destination = { id: 'dest' };
    const mockCtx = {
      currentTime: 0,
      destination,
      createGain: vi.fn(() => mockGainNode),
      createDynamicsCompressor: vi.fn(() => mockCompressor),
    } as unknown as AudioContext;

    const chain = createAudioBoostChain(mockCtx, 5.0);

    // Clamped to MAX_AI_GAIN (3.0)
    expect(chain.getGain()).toBe(3.0);
    expect(mockGainNode.gain.value).toBe(3.0);

    // Compressor preset values
    expect(mockCompressor.threshold.value).toBe(COMPRESSOR_PRESET.threshold);
    expect(mockCompressor.knee.value).toBe(COMPRESSOR_PRESET.knee);
    expect(mockCompressor.ratio.value).toBe(COMPRESSOR_PRESET.ratio);
    expect(mockCompressor.attack.value).toBe(COMPRESSOR_PRESET.attack);
    expect(mockCompressor.release.value).toBe(COMPRESSOR_PRESET.release);

    // Wiring order: GainNode -> Compressor -> destination
    expect(gainConnect).toHaveBeenCalledWith(mockCompressor);
    expect(compConnect).toHaveBeenCalledWith(destination);

    // Dynamic gain update is also safely clamped
    expect(chain.setGain(0.3)).toBe(1.0);
    expect(mockGainNode.gain.value).toBe(1.0);
    expect(chain.setGain(2.2)).toBe(2.2);
    expect(mockGainNode.gain.value).toBe(2.2);

    chain.disconnect();
    expect(gainDisconnect).toHaveBeenCalledTimes(1);
    expect(compDisconnect).toHaveBeenCalledTimes(1);
  });

  it('defaults speakerphonePriority to true on Android and persists clamped settings', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
    });

    const initial = loadAudioBoostSettings();
    expect(initial.aiVolumeGain).toBe(1.8);
    expect(initial.speakerphonePriority).toBe(true);

    const saved = saveAudioBoostSettings({ aiVolumeGain: 4.5, speakerphonePriority: false });
    expect(saved.aiVolumeGain).toBe(3.0);
    expect(saved.speakerphonePriority).toBe(false);

    const reloaded = loadAudioBoostSettings();
    expect(reloaded).toEqual({ aiVolumeGain: 3.0, speakerphonePriority: false });
    expect(storage.getItem(AUDIO_BOOST_STORAGE_KEY)).toBeTruthy();
  });
});
