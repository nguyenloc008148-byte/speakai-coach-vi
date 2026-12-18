export class AudioRecorder {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private onDataCallback: ((base64Pcm: string) => void) | null = null;
  private sampleRate = 16000;
  private muted = false;
  private suspended = false;
  private resumeInFlight: Promise<void> | null = null;
  public onVolumeChange: ((volume: number) => void) | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.onVolumeChange?.(0);
    }
  }

  isMicSuspended(): boolean {
    return this.suspended;
  }

  private async openCapturePipeline(): Promise<void> {
    if (!this.onDataCallback) return;
    const sampleRate = this.sampleRate;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioCtx({
      sampleRate,
    });

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    // Guard if stop() or suspendMic() was called while getUserMedia was pending
    if (!this.onDataCallback || this.suspended) {
      this.releaseCapturePipeline();
      return;
    }

    this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.processor = this.audioContext.createScriptProcessor(2048, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (this.muted || this.suspended) {
        this.onVolumeChange?.(0);
        return;
      }
      const inputData = e.inputBuffer.getChannelData(0);

      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      if (this.onVolumeChange) {
        this.onVolumeChange(Math.min(1, rms * 4));
      }

      const pcm16 = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        const s = Math.max(-1, Math.min(1, inputData[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }

      const bytes = new Uint8Array(pcm16.buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);

      if (this.onDataCallback) {
        this.onDataCallback(base64);
      }
    };

    this.source.connect(this.processor);
    this.processor.connect(this.audioContext.destination);
  }

  private releaseCapturePipeline(): void {
    if (this.processor) {
      try {
        this.processor.onaudioprocess = null;
        this.processor.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
    }
    this.audioContext = null;
    this.mediaStream = null;
    this.processor = null;
    this.source = null;
    this.onVolumeChange?.(0);
  }

  async start(onData: (base64Pcm: string) => void, sampleRate = 16000): Promise<void> {
    this.onDataCallback = onData;
    this.sampleRate = sampleRate;
    this.muted = false;
    this.suspended = false;
    await this.openCapturePipeline();
  }

  /**
   * Temporarily releases the microphone MediaStream tracks & capture AudioContext
   * while AI is speaking (Android Chrome half-duplex speakerphone routing fix).
   */
  suspendMic(): void {
    if (this.suspended) return;
    this.suspended = true;
    this.releaseCapturePipeline();
  }

  /**
   * Re-acquires the microphone MediaStream after AI finishes speaking.
   */
  async resumeMic(): Promise<void> {
    if (!this.onDataCallback) return;
    if (!this.suspended && this.mediaStream) return;
    this.suspended = false;
    if (this.resumeInFlight) {
      return this.resumeInFlight;
    }
    this.resumeInFlight = this.openCapturePipeline()
      .catch((err) => {
        console.warn('Could not resume microphone after AI turn:', err);
      })
      .finally(() => {
        this.resumeInFlight = null;
      });
    return this.resumeInFlight;
  }

  stop(): void {
    this.suspended = false;
    this.onDataCallback = null;
    this.releaseCapturePipeline();
    this.muted = false;
  }
}
