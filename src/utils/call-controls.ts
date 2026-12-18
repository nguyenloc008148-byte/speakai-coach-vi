import { ConnectionPhase } from '../types';

export type SpeakingControlMode = 'auto' | 'manual';

export const CALL_CONTROL_MODE_STORAGE_KEY = 'speakai_call_control_mode';

export function loadSpeakingControlMode(): SpeakingControlMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CALL_CONTROL_MODE_STORAGE_KEY);
      if (raw === 'auto' || raw === 'manual') return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveSpeakingControlMode(mode: SpeakingControlMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CALL_CONTROL_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

export type PrimaryMicAction =
  | 'interrupt_and_speak'
  | 'stop_and_send'
  | 'start_speaking'
  | 'waiting';

export interface PrimaryMicViewState {
  action: PrimaryMicAction;
  label: string;
  ariaLabel: string;
  tone: 'interrupt' | 'listening' | 'idle' | 'processing';
  disabled: boolean;
}

export interface CallControlSnapshot {
  phase: ConnectionPhase;
  isTalking: boolean;
  isListening: boolean;
  isProcessing: boolean;
  isMuted: boolean;
  isPaused: boolean;
  controlMode: SpeakingControlMode;
}

/**
 * Pure state resolver for the central thumb-friendly Mic button on LiveCallScreen.
 */
export function resolvePrimaryMicState(snap: CallControlSnapshot): PrimaryMicViewState {
  if (snap.phase === 'connecting') {
    return {
      action: 'waiting',
      label: 'Đang kết nối...',
      ariaLabel: 'Đang kết nối cuộc gọi',
      tone: 'processing',
      disabled: true,
    };
  }

  if (snap.isTalking) {
    return {
      action: 'interrupt_and_speak',
      label: 'Ngắt & Nói ngay',
      ariaLabel: 'Ngắt giọng AI và bật micro nói ngay',
      tone: 'interrupt',
      disabled: false,
    };
  }

  if (snap.isProcessing) {
    return {
      action: 'waiting',
      label: 'Đang chuẩn bị...',
      ariaLabel: 'AI đang chuẩn bị câu trả lời',
      tone: 'processing',
      disabled: true,
    };
  }

  const micActivelyOpen = !snap.isMuted && !snap.isPaused && snap.isListening;
  if (micActivelyOpen) {
    return {
      action: 'stop_and_send',
      label: 'Bấm để gửi',
      ariaLabel: 'Tắt micro và gửi ngay câu vừa nói',
      tone: 'listening',
      disabled: false,
    };
  }

  return {
    action: 'start_speaking',
    label: 'Chạm để nói',
    ariaLabel: 'Bật micro để nói',
    tone: 'idle',
    disabled: false,
  };
}

/**
 * Single-line concise call status shown above the subtitle area.
 */
export function resolveCallStatusLine(
  snap: CallControlSnapshot,
  tutorName: string,
): { text: string; tone: 'ai' | 'user' | 'processing' | 'paused' } {
  if (snap.phase === 'connecting') {
    return { text: `Đang kết nối ${tutorName}...`, tone: 'processing' };
  }
  if (snap.isTalking) {
    return { text: `${tutorName} đang nói...`, tone: 'ai' };
  }
  if (snap.isProcessing) {
    return { text: 'Đang chuẩn bị câu trả lời...', tone: 'processing' };
  }
  if (!snap.isMuted && !snap.isPaused && snap.isListening) {
    return { text: 'Đang nghe bạn nói...', tone: 'user' };
  }
  return { text: 'Đã tạm dừng — bấm Mic để nói', tone: 'paused' };
}

/**
 * Determines whether the microphone should automatically re-open after AI finishes speaking.
 */
export function shouldAutoOpenMicAfterAi(
  controlMode: SpeakingControlMode,
  isPaused: boolean,
  isMutedByUser: boolean,
): boolean {
  if (controlMode === 'manual') return false;
  if (isPaused || isMutedByUser) return false;
  return true;
}
