import { describe, it, expect } from 'vitest';
import {
  resolveCallStatusLine,
  resolvePrimaryMicState,
  shouldAutoOpenMicAfterAi,
} from './call-controls';

describe('call-controls: 2-mode (Tự động / Bấm nói) & interrupt state machine', () => {
  it('shows "Ngắt & Nói ngay" when AI is talking in both auto and manual modes', () => {
    const autoState = resolvePrimaryMicState({
      phase: 'connected',
      isTalking: true,
      isListening: false,
      isProcessing: false,
      isMuted: false,
      isPaused: false,
      controlMode: 'auto',
    });
    expect(autoState.action).toBe('interrupt_and_speak');
    expect(autoState.label).toBe('Ngắt & Nói ngay');
    expect(autoState.disabled).toBe(false);

    const manualState = resolvePrimaryMicState({
      phase: 'connected',
      isTalking: true,
      isListening: false,
      isProcessing: false,
      isMuted: true,
      isPaused: false,
      controlMode: 'manual',
    });
    expect(manualState.action).toBe('interrupt_and_speak');
    expect(manualState.label).toBe('Ngắt & Nói ngay');
  });

  it('shows "Bấm để gửi" when microphone is open and listening to user', () => {
    const listeningState = resolvePrimaryMicState({
      phase: 'connected',
      isTalking: false,
      isListening: true,
      isProcessing: false,
      isMuted: false,
      isPaused: false,
      controlMode: 'auto',
    });
    expect(listeningState.action).toBe('stop_and_send');
    expect(listeningState.label).toBe('Bấm để gửi');
    expect(listeningState.tone).toBe('listening');
  });

  it('shows "Chạm để nói" when waiting in manual mode or muted/paused', () => {
    const manualWaiting = resolvePrimaryMicState({
      phase: 'connected',
      isTalking: false,
      isListening: false,
      isProcessing: false,
      isMuted: false,
      isPaused: false,
      controlMode: 'manual',
    });
    expect(manualWaiting.action).toBe('start_speaking');
    expect(manualWaiting.label).toBe('Chạm để nói');

    const mutedState = resolvePrimaryMicState({
      phase: 'connected',
      isTalking: false,
      isListening: true,
      isProcessing: false,
      isMuted: true,
      isPaused: false,
      controlMode: 'auto',
    });
    expect(mutedState.action).toBe('start_speaking');
    expect(mutedState.label).toBe('Chạm để nói');
  });

  it('only auto-opens mic after AI finishes in auto mode (never in manual mode)', () => {
    expect(shouldAutoOpenMicAfterAi('auto', false, false)).toBe(true);
    expect(shouldAutoOpenMicAfterAi('auto', true, false)).toBe(false);
    expect(shouldAutoOpenMicAfterAi('auto', false, true)).toBe(false);
    expect(shouldAutoOpenMicAfterAi('manual', false, false)).toBe(false);
  });

  it('resolves clear single-line Vietnamese status messages for every call phase', () => {
    expect(
      resolveCallStatusLine(
        {
          phase: 'connected',
          isTalking: true,
          isListening: false,
          isProcessing: false,
          isMuted: false,
          isPaused: false,
          controlMode: 'auto',
        },
        'Chloe',
      ).text,
    ).toBe('Chloe đang nói...');

    expect(
      resolveCallStatusLine(
        {
          phase: 'connected',
          isTalking: false,
          isListening: true,
          isProcessing: false,
          isMuted: false,
          isPaused: false,
          controlMode: 'auto',
        },
        'Chloe',
      ).text,
    ).toBe('Đang nghe bạn nói...');

    expect(
      resolveCallStatusLine(
        {
          phase: 'connected',
          isTalking: false,
          isListening: false,
          isProcessing: true,
          isMuted: false,
          isPaused: false,
          controlMode: 'manual',
        },
        'Chloe',
      ).text,
    ).toBe('Đang chuẩn bị câu trả lời...');

    expect(
      resolveCallStatusLine(
        {
          phase: 'connected',
          isTalking: false,
          isListening: false,
          isProcessing: false,
          isMuted: false,
          isPaused: false,
          controlMode: 'manual',
        },
        'Chloe',
      ).text,
    ).toBe('Đã tạm dừng — bấm Mic để nói');
  });
});
