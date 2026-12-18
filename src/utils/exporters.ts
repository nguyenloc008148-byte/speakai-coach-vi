import { VocabCard } from '../types';
import { getPreferredEnglishVoice } from './audio-unlock';

export function csvEscape(value: string): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function buildCsv(cards: VocabCard[]): string {
  const hasExtended = cards.some((c) => (c.tags && c.tags.length > 0) || c.sourceQuestion);
  const header = hasExtended
    ? 'Word,Phonetic,Definition,Context Sentence,Tags,Source Question\n'
    : 'Word,Phonetic,Definition,Context Sentence\n';
  const rows = cards
    .map((c) => {
      const base = [c.word, c.phonetic || '', c.definition, c.contextSentence];
      if (hasExtended) {
        base.push((c.tags || []).join(' '), c.sourceQuestion || '');
      }
      return base.map(csvEscape).join(',');
    })
    .join('\n');
  return header + rows;
}

export function buildJson(cards: VocabCard[]): string {
  return JSON.stringify(cards, null, 2);
}

export function buildAnki(cards: VocabCard[]): string {
  return cards
    .map((c) => {
      const phonetic = c.phonetic ? ` /${c.phonetic}/` : '';
      const qLine = c.sourceQuestion ? `<br><small>Q: ${c.sourceQuestion}</small>` : '';
      const back = `${c.definition}<br><i>${c.contextSentence}</i>${phonetic}${qLine}`;
      const tagCol = c.tags && c.tags.length > 0 ? `\t${c.tags.join(' ')}` : '';
      return `${c.word}\t${back.replace(/\t/g, ' ')}${tagCol}`;
    })
    .join('\n');
}

export function buildLeitnerProJson(cards: VocabCard[]): string {
  const now = Date.now();
  const payload = {
    version: 2,
    source: 'SpeakAI-Coach',
    exportedAt: new Date(now).toISOString(),
    cards: cards.map((c, idx) => ({
      id: `speakai_${c.id}_${idx}`,
      word: c.word,
      meaning: c.definition,
      phonetic: c.phonetic ? `/${c.phonetic.replace(/^\/|\/$/g, '')}/` : '',
      example: c.contextSentence,
      tag: c.tags && c.tags.length > 0 ? c.tags.join(',') : 'SpeakAI',
      box: 1,
      created: now,
      nextReview: now,
      reps: 0,
      lapses: 0,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function speakText(text: string, rate = 0.95, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    if (typeof window.speechSynthesis.resume === 'function') {
      window.speechSynthesis.resume();
    }
    const utter = new SpeechSynthesisUtterance(text.trim());
    const voice = getPreferredEnglishVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || 'en-US';
    utter.rate = Math.max(0.5, Math.min(1.5, rate));
    utter.volume = 1.0;
    if (onEnd) {
      utter.onend = () => onEnd();
      utter.onerror = () => onEnd();
    }
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
