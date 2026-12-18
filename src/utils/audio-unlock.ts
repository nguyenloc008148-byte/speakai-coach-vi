/**
 * Synchronous Audio & SpeechSynthesis Unlocker for Android Chrome / iOS Safari.
 *
 * CRITICAL: `unlockAudioSync()` MUST be called synchronously inside a user
 * click/tap event handler (NEVER after an `await` or inside `useEffect`),
 * otherwise mobile browsers enforce Autoplay Policy and silently block audio.
 */

let sharedAudioContext: AudioContext | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let audioUnlockedFlag = false;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // ignore speechSynthesis access errors in restricted environments
  }
  return cachedVoices;
}

function attachVoicesListener(): void {
  if (voicesListenerAttached || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  voicesListenerAttached = true;
  refreshVoices();
  try {
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
    } else {
      synth.onvoiceschanged = refreshVoices;
    }
  } catch {
    // ignore
  }
}

/**
 * Returns the shared AudioContext (preferring the one already unlocked by a user tap).
 */
export function getSharedAudioContext(): AudioContext | null {
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext;
  }
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    sharedAudioContext = new Ctor({ sampleRate: 24000 });
  } catch {
    try {
      sharedAudioContext = new Ctor();
    } catch {
      sharedAudioContext = null;
    }
  }
  return sharedAudioContext;
}

/**
 * Returns whether audio unlock has been triggered in a user gesture.
 */
export function isAudioUnlocked(): boolean {
  return audioUnlockedFlag;
}

/**
 * Synchronously unlocks Web Audio hardware & Web SpeechSynthesis on Android Chrome / iOS Safari.
 * Must be invoked directly inside `onClick` / `onPointerDown` before any `await`.
 */
export function unlockAudioSync(): boolean {
  if (typeof window === 'undefined') return false;
  let unlocked = false;

  // 1. Unlock Web Audio API synchronously
  try {
    const ctx = getSharedAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        // Trigger resume synchronously inside the user gesture (do not await)
        ctx.resume().catch(() => {});
      }
      // Play a 1-frame silent buffer to firmly open mobile audio routing
      const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate || 24000);
      const source = ctx.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(ctx.destination);
      source.start(0);
      unlocked = true;
    }
  } catch {
    // ignore audio context failure
  }

  // 2. Wake up SpeechSynthesis & preload preferred English voices synchronously
  try {
    if ('speechSynthesis' in window) {
      attachVoicesListener();
      const synth = window.speechSynthesis;
      if (typeof synth.resume === 'function') {
        synth.resume();
      }
      // Speak an ultra-short silent utterance to unlock Android Chrome TTS queue
      if (typeof SpeechSynthesisUtterance !== 'undefined') {
        const primer = new SpeechSynthesisUtterance(' ');
        primer.volume = 0;
        primer.rate = 2;
        primer.lang = 'en-US';
        synth.speak(primer);
      }
      unlocked = true;
    }
  } catch {
    // ignore speechSynthesis failure
  }

  if (unlocked) {
    audioUnlockedFlag = true;
  }
  return unlocked;
}

/**
 * Picks the highest-quality English voice available on Android / iOS / Desktop.
 * Optional `gender` hints selection towards matching female/male en-US voices.
 * Priority: Google US English -> en-US (Google/natural) -> en-US -> en-GB -> any en*.
 */
export function getPreferredEnglishVoice(gender?: 'female' | 'male'): SpeechSynthesisVoice | null {
  attachVoicesListener();
  const voices = refreshVoices();
  if (!voices.length) return null;

  if (gender) {
    const enUS = voices.filter((v) => /^en[-_]US/i.test(v.lang));
    const enAny = voices.filter((v) => /^en/i.test(v.lang));
    const femaleRe = /(female|samantha|ava|allison|aria|jenny|zira|victoria|karen|susan|linda|emma|chloe|maya|tessa|moira|veena|google us english)/i;
    const maleRe = /(male|alex|daniel|david|mark|george|ryan|guy|andrew|christopher|eric|roger|steffan|fred|aaron|arthur|oliver|liam|noah)/i;
    const matcher = gender === 'male' ? maleRe : femaleRe;

    const genderMatch =
      enUS.find((v) => matcher.test(v.name)) ||
      enAny.find((v) => matcher.test(v.name));
    if (genderMatch) return genderMatch;
  }

  return (
    voices.find((v) => /google\s+us\s+english/i.test(v.name)) ||
    voices.find((v) => /google/i.test(v.name) && /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /(samantha|ava|allison|aria|jenny|zira|natural)/i.test(v.name) && /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /google\s+uk\s+english/i.test(v.name)) ||
    voices.find((v) => /^en[-_]GB/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0] ||
    null
  );
}

export interface SpeakOptions {
  rate?: number;
  gender?: 'female' | 'male';
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

/**
 * Speaks English text via SpeechSynthesis using the preferred English voice,
 * with a safety watchdog for Android Chrome where `onend` occasionally stalls.
 */
export function speakEnglishTTS(text: string, options: SpeakOptions = {}): boolean {
  const clean = text.trim();
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    options.onError?.('Thiết bị chưa hỗ trợ phát giọng nói tự động. Kiểm tra âm lượng hoặc trình duyệt.');
    options.onEnd?.();
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (typeof synth.resume === 'function') {
      synth.resume();
    }

    const utter = new SpeechSynthesisUtterance(clean);
    const voice = getPreferredEnglishVoice(options.gender);
    if (voice) {
      utter.voice = voice;
    }
    utter.lang = voice?.lang || 'en-US';
    utter.rate = Math.max(0.7, Math.min(1.3, options.rate ?? 0.98));
    utter.volume = 1.0;

    let finished = false;
    let watchdog: number | null = null;

    const complete = (errored = false, errMsg = '') => {
      if (finished) return;
      finished = true;
      if (watchdog !== null) {
        window.clearTimeout(watchdog);
        watchdog = null;
      }
      if (errored && errMsg) {
        options.onError?.(errMsg);
      }
      options.onEnd?.();
    };

    utter.onstart = () => {
      options.onStart?.();
    };
    utter.onend = () => complete(false);
    utter.onerror = (ev: SpeechSynthesisErrorEvent) => {
      const code = ev?.error || 'unknown';
      if (code === 'canceled' || code === 'interrupted') {
        complete(false);
      } else {
        complete(true, 'Không phát được giọng nói — kiểm tra âm lượng điện thoại hoặc API Key.');
      }
    };

    // Safety watchdog: estimate max duration (~110ms/char + 5s buffer) in case Android Chrome drops `onend`
    const maxMs = Math.max(7000, Math.min(35000, clean.length * 110 + 5000));
    watchdog = window.setTimeout(() => complete(false), maxMs);

    synth.speak(utter);
    return true;
  } catch {
    options.onError?.('Không phát được giọng nói — kiểm tra âm lượng điện thoại hoặc API Key.');
    options.onEnd?.();
    return false;
  }
}

export function stopEnglishTTS(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

/**
 * Reset internal state (useful for unit tests).
 */
export function __resetAudioUnlockForTests(): void {
  sharedAudioContext = null;
  cachedVoices = [];
  voicesListenerAttached = false;
  audioUnlockedFlag = false;
}
