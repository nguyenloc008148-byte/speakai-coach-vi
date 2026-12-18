import { getSharedAudioContext, unlockAudioSync } from '../utils/audio-unlock';
import {
  AudioBoostChain,
  DEFAULT_AI_GAIN,
  clampAudioGain,
  createAudioBoostChain,
} from '../utils/audio-boost';

export class AudioPlayer {
  /** Safety jitter buffer (~70ms) on burst start to prevent clicks/clipped first syllable on Android Chrome */
  private static readonly INITIAL_BUFFER_SEC = 0.07;
  private audioContext: AudioContext | null = null;
  private boostChain: AudioBoostChain | null = null;
  private ownsContext = false;
  private scheduledTime = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private playbackRate = 1.0;
  private gain = DEFAULT_AI_GAIN;
  private playing = false;
  public onVolumeChange: ((volume: number) => void) | null = null;
  public onAutoplayBlocked: (() => void) | null = null;
  public onPlaybackStateChange: ((isPlaying: boolean) => void) | null = null;

  constructor(playbackRate = 1.0, initialGain = DEFAULT_AI_GAIN) {
    this.playbackRate = Math.max(0.75, Math.min(1.25, playbackRate));
    this.gain = clampAudioGain(initialGain);
    this.initContext();
  }

  setPlaybackRate(rate: number) {
    this.playbackRate = Math.max(0.75, Math.min(1.25, rate));
  }

  setGain(gain: number): number {
    this.gain = clampAudioGain(gain);
    if (this.boostChain) {
      this.boostChain.setGain(this.gain);
    }
    return this.gain;
  }

  getGain(): number {
    return this.gain;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private setPlayingState(next: boolean) {
    if (this.playing === next) return;
    this.playing = next;
    this.onPlaybackStateChange?.(next);
  }

  private ensureBoostChain() {
    if (!this.audioContext) return;
    if (!this.boostChain) {
      this.boostChain = createAudioBoostChain(this.audioContext, this.gain);
    }
  }

  private initContext() {
    if (typeof window === 'undefined') return;
    const shared = getSharedAudioContext();
    if (shared && shared.state !== 'closed') {
      this.audioContext = shared;
      this.ownsContext = false;
      this.boostChain = createAudioBoostChain(this.audioContext, this.gain);
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.audioContext = new AudioCtx({
        sampleRate: 24000,
      });
    } catch {
      this.audioContext = new AudioCtx();
    }
    this.ownsContext = true;
    this.boostChain = createAudioBoostChain(this.audioContext, this.gain);
  }

  /**
   * Call synchronously inside a user tap/click handler to unlock AudioContext
   * on Android Chrome and iOS Safari before async WebSocket audio arrives.
   */
  async unlock(): Promise<boolean> {
    unlockAudioSync();
    if (!this.audioContext || this.audioContext.state === 'closed') this.initContext();
    if (!this.audioContext) return false;
    try {
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      // Play a 1-sample silent buffer to firmly unlock mobile audio routing
      const silent = this.audioContext.createBuffer(1, 1, this.audioContext.sampleRate || 24000);
      const src = this.audioContext.createBufferSource();
      src.buffer = silent;
      src.connect(this.audioContext.destination);
      src.start(0);
      return this.audioContext.state === 'running';
    } catch {
      this.onAutoplayBlocked?.();
      return false;
    }
  }

  playChunk(base64Audio: string) {
    if (!this.audioContext) this.initContext();
    if (!this.audioContext) return;
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {
        this.onAutoplayBlocked?.();
      });
    }

    const binaryString = atob(base64Audio);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const int16Array = new Int16Array(bytes.buffer);
    const float32Array = new Float32Array(int16Array.length);
    let sum = 0;

    for (let i = 0; i < int16Array.length; i++) {
      const val = int16Array[i] / 32768.0;
      float32Array[i] = val;
      sum += val * val;
    }

    if (this.onVolumeChange) {
      const rms = Math.sqrt(sum / Math.max(1, float32Array.length));
      this.onVolumeChange(Math.min(1, rms * 5));
    }

    const audioBuffer = this.audioContext.createBuffer(1, float32Array.length, 24000);
    audioBuffer.getChannelData(0).set(float32Array);

    this.ensureBoostChain();
    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = this.playbackRate;
    if (this.boostChain) {
      source.connect(this.boostChain.input);
    } else {
      source.connect(this.audioContext.destination);
    }

    const currentTime = this.audioContext.currentTime;
    if (this.scheduledTime < currentTime + 0.015) {
      this.scheduledTime = currentTime + AudioPlayer.INITIAL_BUFFER_SEC;
    }

    try {
      source.start(this.scheduledTime);
    } catch {
      this.scheduledTime = this.audioContext.currentTime + AudioPlayer.INITIAL_BUFFER_SEC;
      source.start(this.scheduledTime);
    }
    this.scheduledTime += audioBuffer.duration / this.playbackRate;
    this.activeSources.push(source);
    this.setPlayingState(true);

    source.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== source);
      if (this.activeSources.length === 0) {
        this.onVolumeChange?.(0);
        this.setPlayingState(false);
      }
    };
  }

  stopAll() {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    this.activeSources = [];
    if (this.audioContext) {
      this.scheduledTime = this.audioContext.currentTime;
    }
    this.onVolumeChange?.(0);
    this.setPlayingState(false);
  }

  close() {
    this.stopAll();
    if (this.boostChain) {
      this.boostChain.disconnect();
      this.boostChain = null;
    }
    if (this.ownsContext && this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
    }
    this.audioContext = null;
  }
}
