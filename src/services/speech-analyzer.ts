import {
  Provider,
  SkillScoreMap,
  SpeechAnalysisEntry,
  SpeechRewriteItem,
} from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';
import { analyzeFluency } from '../utils/shadowing';
import { scoreToCefr } from './learning-store';

export const MAX_AUDIO_FILE_BYTES = 8 * 1024 * 1024; // 8 MB safe limit for Gemini inlineData
export const MAX_AUDIO_DURATION_SEC = 300; // 5 minutes max

export function validateAudioLimits(
  sizeBytes: number,
  durationSec?: number,
): { ok: true } | { ok: false; errorVi: string } {
  if (sizeBytes <= 0) {
    return { ok: false, errorVi: 'File âm thanh trống hoặc chưa thu được tiếng.' };
  }
  if (sizeBytes > MAX_AUDIO_FILE_BYTES) {
    const mb = (sizeBytes / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      errorVi: `File âm thanh quá lớn (${mb} MB). Vui lòng chọn file dưới 8 MB (khoảng 1–5 phút) để tránh lỗi giới hạn gói Gemini Free Tier.`,
    };
  }
  if (durationSec !== undefined && durationSec > MAX_AUDIO_DURATION_SEC) {
    const mins = (durationSec / 60).toFixed(1);
    return {
      ok: false,
      errorVi: `Thời lượng âm thanh (${mins} phút) vượt quá giới hạn an toàn 5 phút. Vui lòng cắt ngắn bài nói dưới 5 phút.`,
    };
  }
  return { ok: true };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function findGeminiCapableProvider(providers: Provider[], preferredId: string | null): Provider | null {
  const isGemini = (p: Provider) =>
    p.keys.length > 0 &&
    (p.kind === 'gemini-live' ||
      /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(normalizeBaseUrl(p.baseUrl)) ||
      p.keys.some((k) => isGoogleApiKey(cleanApiKey(k))));

  if (preferredId) {
    const pref = providers.find((p) => p.id === preferredId && isGemini(p));
    if (pref) return pref;
  }
  return providers.find(isGemini) || null;
}

export async function analyzeAudioWithGemini(options: {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
  source: 'recording' | 'upload';
  fileName?: string;
  provider: Provider;
  fallbackTranscript?: string;
}): Promise<SpeechAnalysisEntry> {
  const limitCheck = validateAudioLimits(options.blob.size, options.durationSeconds);
  if (!limitCheck.ok) {
    throw new Error(limitCheck.errorVi);
  }

  const base64Audio = await blobToBase64(options.blob);
  const cleanMime = (options.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
  const durationSec = Math.max(10, Math.round(options.durationSeconds || 30));

  const prompt = `You are Fluently-style AI Speech Analyzer for Vietnamese learners of English.
Listen carefully to the attached English speech audio (${durationSec} seconds).
1. Transcribe the exact English speech including filler words (um, uh, like, you know, actually, basically).
2. Calculate speaking metrics and 6-skill scores (0-100): pronunciation, fluency, grammar, vocabulary, speed, coherence.
3. Identify recurring weaknesses (2-4 concise Vietnamese bullets).
4. Provide 2-5 natural rewrite cards from actual sentences in the audio.

Return ONLY valid JSON:
{
  "transcript": "full English transcript",
  "wpm": 125,
  "fillerCount": 3,
  "topFillers": ["um", "like"],
  "recurringWeaknesses": ["Vietnamese bullet 1", "Vietnamese bullet 2"],
  "rewrites": [
    {
      "userSpoke": "exact phrase user said",
      "betterNatural": "more natural native-like English version",
      "explanationVi": "concise Vietnamese explanation",
      "category": "grammar" | "vocabulary" | "pronunciation" | "fluency"
    }
  ],
  "skills": {
    "pronunciation": 72,
    "fluency": 68,
    "grammar": 70,
    "vocabulary": 71,
    "speed": 75,
    "coherence": 69
  },
  "summaryVi": "2 concise Vietnamese sentences summarizing pace, fillers, and main takeaway."
}`;

  const keys = options.provider.keys;
  const start = Math.min(Math.max(options.provider.keyIndex, 0), keys.length - 1);
  const base = normalizeBaseUrl(options.provider.baseUrl) || 'https://generativelanguage.googleapis.com';
  const rawModel = options.provider.reportModel?.trim() || 'gemini-3.5-flash-lite';
  const safeModel =
    rawModel.includes('native-audio') || /^gemini-(2\.0-flash|2\.5-flash)$/i.test(rawModel)
      ? 'gemini-3.5-flash-lite'
      : rawModel;

  let lastStatus = 0;

  for (let i = 0; i < keys.length; i++) {
    const idx = (start + i) % keys.length;
    const key = cleanApiKey(keys[idx]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 55000);

    try {
      const endpoint = /aiplatform\.googleapis\.com/i.test(base)
        ? `${base}/v1beta1/publishers/google/models/${safeModel}:generateContent?key=${encodeURIComponent(key)}`
        : `${base}/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(key)}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: cleanMime, data: base64Audio } },
                { text: prompt },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal: ctrl.signal,
      });

      lastStatus = res.status;
      if (res.status === 429) {
        if (i < keys.length - 1) continue;
        throw new Error(
          'API Gemini đang chạm giới hạn tốc độ (lỗi 429 Free Tier). Hãy đợi 30–60 giây, thêm API key dự phòng trong Cài đặt để xoay vòng tự động, hoặc dùng đoạn audio ngắn hơn.',
        );
      }
      if (res.status === 413) {
        throw new Error('File âm thanh vượt quá giới hạn dung lượng của API. Vui lòng chọn file nhỏ hơn 8 MB.');
      }
      if (res.status === 401 || res.status === 403) {
        if (i < keys.length - 1) continue;
        throw new Error('API key Gemini không hợp lệ hoặc bị từ chối (401/403). Vui lòng kiểm tra lại key trong Cài đặt.');
      }
      if (!res.ok) {
        if (i < keys.length - 1) continue;
        throw new Error(`Không thể phân tích âm thanh (HTTP ${res.status}). Vui lòng thử lại sau ít phút.`);
      }

      const data = await res.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      if (!text) throw new Error('Gemini không trả về kết quả phân tích.');

      const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleaned);

      const transcript = String(parsed.transcript || options.fallbackTranscript || '').trim();
      const wordsCount = Math.max(1, transcript.split(/\s+/).filter(Boolean).length);
      const localFluency = analyzeFluency(
        [{ id: '1', role: 'user', text: transcript, done: true }],
        durationSec,
      );

      const wpm = clamp(Number(parsed.wpm) || Math.round((wordsCount / durationSec) * 60), 40, 210);
      const fillerCount = Number.isFinite(Number(parsed.fillerCount))
        ? Math.max(0, Math.round(Number(parsed.fillerCount)))
        : localFluency.fillerCount;
      const fillerDensityPct = Number(((fillerCount / wordsCount) * 100).toFixed(1));
      const topFillers: string[] =
        Array.isArray(parsed.topFillers) && parsed.topFillers.length > 0
          ? parsed.topFillers.map(String).slice(0, 6)
          : localFluency.topFillers;

      const s = parsed.skills || {};
      const skills: SkillScoreMap = {
        pronunciation: clamp(Number(s.pronunciation) || 68, 20, 98),
        fluency: clamp(Number(s.fluency) || 66, 20, 98),
        grammar: clamp(Number(s.grammar) || 68, 20, 98),
        vocabulary: clamp(Number(s.vocabulary) || 68, 20, 98),
        speed: clamp(Number(s.speed) || (wpm >= 110 && wpm <= 155 ? 80 : 65), 20, 98),
        coherence: clamp(Number(s.coherence) || 68, 20, 98),
      };

      const overallScore = clamp(
        (skills.pronunciation +
          skills.fluency +
          skills.grammar +
          skills.vocabulary +
          skills.speed +
          skills.coherence) /
          6,
        20,
        98,
      );

      const rewrites: SpeechRewriteItem[] = Array.isArray(parsed.rewrites)
        ? parsed.rewrites.slice(0, 5).map((rw: Record<string, unknown>, rIdx: number) => ({
            id: `rw_${Date.now().toString(36)}_${rIdx}`,
            userSpoke: String(rw.userSpoke || ''),
            betterNatural: String(rw.betterNatural || ''),
            explanationVi: String(rw.explanationVi || ''),
            category:
              rw.category === 'grammar' ||
              rw.category === 'vocabulary' ||
              rw.category === 'pronunciation' ||
              rw.category === 'fluency'
                ? rw.category
                : 'fluency',
          }))
        : [];

      return {
        id: `sa_${Date.now().toString(36)}`,
        dateIso: new Date().toISOString(),
        source: options.source,
        fileName: options.fileName,
        durationSeconds: durationSec,
        transcript,
        wpm,
        fillerCount,
        fillerDensityPct,
        topFillers,
        recurringWeaknesses: Array.isArray(parsed.recurringWeaknesses)
          ? parsed.recurringWeaknesses.map(String).slice(0, 5)
          : [],
        rewrites,
        skills,
        overallScore,
        cefrLevel: scoreToCefr(overallScore),
        summaryVi: String(
          parsed.summaryVi ||
            `Tốc độ nói khoảng ${wpm} WPM, ghi nhận ${fillerCount} từ đệm (${fillerDensityPct}%).`,
        ),
      };
    } catch (err) {
      if (err instanceof Error && (err.message.includes('429') || err.message.includes('401') || err.message.includes('8 MB'))) {
        throw err;
      }
      if (i === keys.length - 1) {
        if (lastStatus === 429) {
          throw new Error(
            'API Gemini đang chạm giới hạn tốc độ (429 Free Tier). Vui lòng đợi 30–60 giây hoặc thêm key dự phòng.',
          );
        }
        throw err instanceof Error
          ? err
          : new Error('Phân tích bài nói thất bại. Vui lòng kiểm tra kết nối mạng và API key Gemini.');
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Không thể phân tích bài nói bằng API key hiện tại.');
}
