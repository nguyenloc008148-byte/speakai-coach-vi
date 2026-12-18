/**
 * Web Audio Boost & Anti-Clipping Compressor Chain + Android Speakerphone Settings.
 *
 * Pipeline:
 *   SourceNode → GainNode (default 1.8x, clamped 1.0–3.0)
 *             → DynamicsCompressorNode (threshold -12, knee 18, ratio 8, attack 0.003, release 0.2)
 *             → AudioContext.destination
 */

export const AUDIO_BOOST_STORAGE_KEY = 'speakai_audio_boost_settings';

export const MIN_AI_GAIN = 1.0;
export const MAX_AI_GAIN = 3.0;
export const DEFAULT_AI_GAIN = 1.8;

export const COMPRESSOR_PRESET = {
  threshold: -12,
  knee: 18,
  ratio: 8,
  attack: 0.003,
  release: 0.2,
} as const;

export interface AudioBoostSettings {
  /** Gain multiplier in [1.0, 3.0], default 1.8 (180%) */
  aiVolumeGain: number;
  /**
   * Android Chrome Speakerphone Priority (half-duplex):
   * Releases getUserMedia tracks while AI is speaking so Android switches from
   * quiet VOICE_COMMUNICATION earpiece back to loud main Media speaker.
   */
  speakerphonePriority: boolean;
}

export interface AudioBoostChain {
  input: GainNode;
  gainNode: GainNode;
  compressor: DynamicsCompressorNode | null;
  setGain: (gain: number) => number;
  getGain: () => number;
  disconnect: () => void;
}

/**
 * Safely clamps AI audio gain to [1.0, 3.0] (100% – 300%).
 * Falls back to DEFAULT_AI_GAIN (1.8) for NaN / non-finite inputs.
 */
export function clampAudioGain(gain: number): number {
  if (typeof gain !== 'number' || !Number.isFinite(gain)) {
    return DEFAULT_AI_GAIN;
  }
  const clamped = Math.max(MIN_AI_GAIN, Math.min(MAX_AI_GAIN, gain));
  return Math.round(clamped * 100) / 100;
}

/**
 * Detects Android mobile devices where active getUserMedia forces VOICE_COMMUNICATION routing.
 */
export function isAndroidMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua);
}

export function defaultAudioBoostSettings(): AudioBoostSettings {
  return {
    aiVolumeGain: DEFAULT_AI_GAIN,
    speakerphonePriority: isAndroidMobile(),
  };
}

export function loadAudioBoostSettings(): AudioBoostSettings {
  const defaults = defaultAudioBoostSettings();
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(AUDIO_BOOST_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioBoostSettings>;
    return {
      aiVolumeGain:
        typeof parsed.aiVolumeGain === 'number'
          ? clampAudioGain(parsed.aiVolumeGain)
          : defaults.aiVolumeGain,
      speakerphonePriority:
        typeof parsed.speakerphonePriority === 'boolean'
          ? parsed.speakerphonePriority
          : defaults.speakerphonePriority,
    };
  } catch {
    return defaults;
  }
}

export function saveAudioBoostSettings(settings: AudioBoostSettings): AudioBoostSettings {
  const normalized: AudioBoostSettings = {
    aiVolumeGain: clampAudioGain(settings.aiVolumeGain),
    speakerphonePriority: Boolean(settings.speakerphonePriority),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDIO_BOOST_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function setParamValue(param: AudioParam | { value: number } | undefined, value: number, currentTime?: number): void {
  if (!param) return;
  try {
    if (
      typeof currentTime === 'number' &&
      'setValueAtTime' in param &&
      typeof param.setValueAtTime === 'function'
    ) {
      param.setValueAtTime(value, currentTime);
    } else {
      param.value = value;
    }
  } catch {
    try {
      param.value = value;
    } catch {
      // ignore
    }
  }
}

/**
 * Creates the boosted + compressed Web Audio output chain:
 *   input (GainNode) -> DynamicsCompressorNode -> AudioContext.destination
 */
export function createAudioBoostChain(
  ctx: AudioContext,
  initialGain = DEFAULT_AI_GAIN,
): AudioBoostChain {
  const safeInitial = clampAudioGain(initialGain);
  const gainNode = ctx.createGain();
  setParamValue(gainNode.gain, safeInitial, ctx.currentTime);

  let compressor: DynamicsCompressorNode | null = null;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    compressor = ctx.createDynamicsCompressor();
    setParamValue(compressor.threshold, COMPRESSOR_PRESET.threshold, ctx.currentTime);
    setParamValue(compressor.knee, COMPRESSOR_PRESET.knee, ctx.currentTime);
    setParamValue(compressor.ratio, COMPRESSOR_PRESET.ratio, ctx.currentTime);
    setParamValue(compressor.attack, COMPRESSOR_PRESET.attack, ctx.currentTime);
    setParamValue(compressor.release, COMPRESSOR_PRESET.release, ctx.currentTime);

    gainNode.connect(compressor);
    compressor.connect(ctx.destination);
  } else {
    gainNode.connect(ctx.destination);
  }

  let currentGain = safeInitial;

  return {
    input: gainNode,
    gainNode,
    compressor,
    setGain: (gain: number) => {
      currentGain = clampAudioGain(gain);
      setParamValue(gainNode.gain, currentGain, ctx.currentTime);
      return currentGain;
    },
    getGain: () => currentGain,
    disconnect: () => {
      try {
        gainNode.disconnect();
      } catch {
        // ignore
      }
      try {
        compressor?.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Plays a decoded AudioBuffer through the Gain + Compressor chain.
 */
export function playBufferWithBoost(
  ctx: AudioContext,
  buffer: AudioBuffer,
  options: {
    gain?: number;
    playbackRate?: number;
    onEnded?: () => void;
  } = {},
): { source: AudioBufferSourceNode; chain: AudioBoostChain; stop: () => void } {
  const chain = createAudioBoostChain(ctx, options.gain ?? loadAudioBoostSettings().aiVolumeGain);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  if (typeof options.playbackRate === 'number' && Number.isFinite(options.playbackRate)) {
    source.playbackRate.value = Math.max(0.7, Math.min(1.4, options.playbackRate));
  }
  source.connect(chain.input);

  let stopped = false;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    try {
      source.disconnect();
    } catch {
      // ignore
    }
    chain.disconnect();
    options.onEnded?.();
  };

  source.onended = cleanup;
  source.start(0);

  return {
    source,
    chain,
    stop: () => {
      if (stopped) return;
      try {
        source.onended = null;
        source.stop();
      } catch {
        // ignore already stopped
      }
      cleanup();
    },
  };
}
