import { TranscriptEntry, TranscriptRole } from '../types';
import { mergeStreamingChunk, sanitizeAiText } from './transcript-sanitizer';

function newEntryId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// Appends a transcript chunk: consecutive chunks of the same open role are
// merged into one entry; a finished entry (or a role switch) starts a new one.
// Model chunks are always sanitized and merged with boundary-aware spacing.
export function mergeTranscript(
  entries: TranscriptEntry[],
  role: TranscriptRole,
  text: string,
  finished: boolean,
): TranscriptEntry[] {
  const last = entries[entries.length - 1];

  if (role === 'model') {
    // Allow empty finalization ping (e.g., turnComplete) to close the current open model entry
    if (!text.trim()) {
      if (finished && last && last.role === 'model' && !last.done) {
        const finalizedText = sanitizeAiText(last.text);
        if (!finalizedText) {
          return entries.slice(0, -1);
        }
        return [...entries.slice(0, -1), { ...last, text: finalizedText, done: true }];
      }
      return entries;
    }

    if (last && last.role === 'model' && !last.done) {
      const merged = mergeStreamingChunk(last.text, text);
      const finalText = finished ? sanitizeAiText(merged) : merged;
      if (!finalText) {
        return finished ? entries.slice(0, -1) : entries;
      }
      return [...entries.slice(0, -1), { ...last, text: finalText, done: finished || last.done }];
    }

    const sanitized = sanitizeAiText(text);
    if (!sanitized) {
      return entries;
    }
    return [...entries, { id: newEntryId(), role, text: sanitized, done: finished }];
  }

  // User transcript: close any lingering open model entry when user speaks
  const baseEntries =
    last && last.role === 'model' && !last.done
      ? [...entries.slice(0, -1), { ...last, text: sanitizeAiText(last.text), done: true }]
      : entries;

  const baseLast = baseEntries[baseEntries.length - 1];
  if (baseLast && baseLast.role === role && !baseLast.done) {
    return [
      ...baseEntries.slice(0, -1),
      { ...baseLast, text: baseLast.text + text, done: finished || baseLast.done },
    ];
  }
  return [...baseEntries, { id: newEntryId(), role, text, done: finished }];
}
