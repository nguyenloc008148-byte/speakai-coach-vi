import React, { useEffect, useRef, useState } from 'react';
import { RecurringMistakeSummary } from '../types';
import { speakText } from '../utils/exporters';
import { analyzeFluency, evaluateShadowing } from '../utils/shadowing';
import { useLang } from '../i18n/store';
import {
  Gamepad2,
  Mic,
  Square,
  Volume2,
  CheckCircle2,
  Flame,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';

interface Props {
  recurringMistakes: RecurringMistakeSummary[];
  interests: string[];
  onCompleteMiniGame: (activeSeconds: number, xpEarned: number) => void;
}

type MiniGameId = 'speak_score' | 'filler_free' | 'speed_fix';

const SPEAK_SCORE_SENTENCES = [
  {
    en: 'I took ownership of the release and delivered measurable results ahead of schedule.',
    vi: 'Tôi đã chủ động phụ trách đợt phát hành và mang lại kết quả đo lường được trước tiến độ.',
    focus: 'ending sounds (-ed, -s) & stress on "ownership", "measurable"',
  },
  {
    en: 'Could we align on the top three priorities before we wrap up this meeting?',
    vi: 'Mình có thể thống nhất 3 ưu tiên hàng đầu trước khi kết thúc cuộc họp này không?',
    focus: 'rising intonation & linking "wrap up"',
  },
  {
    en: 'Although the timeline was tight, our team stayed focused and solved the bottleneck.',
    vi: 'Dù thời gian khá gấp, nhóm mình vẫn tập trung và giải quyết được nút thắt.',
    focus: 'smooth rhythm & clear "th" in "although"',
  },
];

interface SimpleSR {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

function getSRCtor(): (new () => SimpleSR) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => SimpleSR) | null;
}

export const MiniGamesPanel: React.FC<Props> = ({
  recurringMistakes,
  interests,
  onCompleteMiniGame,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [activeGame, setActiveGame] = useState<MiniGameId>('speak_score');

  // Shared recording state
  const [isRecording, setIsRecording] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [fixIdx, setFixIdx] = useState(0);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const srRef = useRef<SimpleSR | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopRec = () => {
    srRef.current?.stop();
    srRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
  };

  useEffect(() => () => stopRec(), []);

  const startRec = (maxSec = 60) => {
    const Ctor = getSRCtor();
    if (!Ctor) return;
    stopRec();
    setSpokenText('');
    setElapsedSec(0);
    setResultMsg(null);
    const sr = new Ctor();
    sr.lang = 'en-US';
    sr.interimResults = true;
    sr.continuous = true;
    sr.onresult = (ev) => {
      let chunk = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        chunk += `${ev.results[i][0].transcript} `;
      }
      setSpokenText(chunk.trim());
    };
    sr.onerror = () => stopRec();
    sr.onend = () => setIsRecording(false);
    try {
      sr.start();
      srRef.current = sr;
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= maxSec) {
            stopRec();
          }
          return next;
        });
      }, 1000);
    } catch {
      setIsRecording(false);
    }
  };

  const currentSentence = SPEAK_SCORE_SENTENCES[sentenceIdx % SPEAK_SCORE_SENTENCES.length];
  const currentMistake =
    recurringMistakes.length > 0
      ? recurringMistakes[fixIdx % recurringMistakes.length]
      : {
          id: 'default-fix',
          category: 'grammar' as const,
          pattern: 'Missing past tense / preposition',
          count: 1,
          latestExample: 'Yesterday I go to meeting and discuss about budget.',
          betterVersion: 'Yesterday I went to the meeting and discussed the budget.',
          explanation: 'Động từ "discuss" đi trực tiếp với tân ngữ (không dùng "about") và chia quá khứ "went".',
        };

  const handleCheckResult = () => {
    stopRec();
    if (!spokenText.trim()) return;
    const activeSec = Math.max(5, elapsedSec);

    if (activeGame === 'speak_score') {
      const evalRes = evaluateShadowing(currentSentence.en, spokenText);
      setResultMsg(
        isVi
          ? `🎯 Độ khớp phát âm: ${evalRes.accuracyPct}%! (+25 XP)`
          : `🎯 Pronunciation match: ${evalRes.accuracyPct}%! (+25 XP)`,
      );
      onCompleteMiniGame(activeSec, 25);
    } else if (activeGame === 'filler_free') {
      const fluency = analyzeFluency(
        [{ id: '1', role: 'user', text: spokenText, done: true }],
        activeSec,
      );
      setResultMsg(
        fluency.fillerCount === 0
          ? isVi
            ? `🔥 Tuyệt đỉnh! 0 từ đệm trong ${activeSec}s (~${fluency.wpm} WPM)! (+35 XP)`
            : `🔥 Clean run! 0 fillers in ${activeSec}s (~${fluency.wpm} WPM)! (+35 XP)`
          : isVi
          ? `⚡ Phát hiện ${fluency.fillerCount} từ đệm (${fluency.topFillers.join(', ')}). Cố gắng giảm về 0 nhé! (+20 XP)`
          : `⚡ Detected ${fluency.fillerCount} filler(s) (${fluency.topFillers.join(', ')}). Try again for 0! (+20 XP)`,
      );
      onCompleteMiniGame(activeSec, fluency.fillerCount === 0 ? 35 : 20);
    } else {
      const evalRes = evaluateShadowing(currentMistake.betterVersion, spokenText);
      setResultMsg(
        isVi
          ? `✅ Đã luyện sửa lỗi đạt ${evalRes.accuracyPct}%! Não bộ đã ghi nhớ mẫu chuẩn (+25 XP)`
          : `✅ Error fix drill scored ${evalRes.accuracyPct}%! (+25 XP)`,
      );
      onCompleteMiniGame(activeSec, 25);
    }
  };

  const topicSuggestion = interests[0] || (isVi ? 'công việc hoặc sở thích gần đây' : 'your recent work or hobby');

  return (
    <section className="fluently-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-sun-soft text-sun flex items-center justify-center">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-ink">
              {isVi ? 'Mini-Games luyện nói nhanh (2–3 phút)' : 'Quick Speaking Mini-Games (2–3 min)'}
            </h3>
            <p className="text-xs text-inkMuted">
              {isVi ? 'Khởi động cơ miệng & nhận XP hoàn thành nhiệm vụ ngày' : 'Warm up & earn daily quest XP'}
            </p>
          </div>
        </div>
      </div>

      {/* 3 Game Selector Pills */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'speak_score' as MiniGameId, icon: '🎯', vi: 'Speak & Score', en: 'Speak & Score' },
          { id: 'filler_free' as MiniGameId, icon: '🔥', vi: 'Diệt từ đệm 60s', en: '60s No-Filler' },
          { id: 'speed_fix' as MiniGameId, icon: '⚡', vi: 'Sửa lỗi tốc độ', en: 'Speed Error Fix' },
        ].map((g) => {
          const active = activeGame === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                stopRec();
                setActiveGame(g.id);
                setSpokenText('');
                setResultMsg(null);
              }}
              className={`min-h-[44px] px-2.5 py-2 rounded-2xl border text-xs font-bold transition-all active:scale-[0.97] ${
                active
                  ? 'bg-brand text-white border-brand shadow-brand-soft'
                  : 'bg-cardMuted text-inkBody border-line hover:border-brand/40'
              }`}
            >
              {g.icon} {isVi ? g.vi : g.en}
            </button>
          );
        })}
      </div>

      {/* Game Stage */}
      <div className="bg-cardMuted/80 border border-line rounded-2xl p-4 space-y-3">
        {activeGame === 'speak_score' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[11px] font-extrabold text-brand uppercase">
                  {isVi ? 'Đọc to chuẩn ngữ điệu & âm đuôi' : 'Read aloud with clear rhythm'}
                </span>
                <p className="text-sm sm:text-base font-bold text-ink">“{currentSentence.en}”</p>
                <p className="text-xs text-inkMuted">{currentSentence.vi}</p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  💡 Focus: {currentSentence.focus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakText(currentSentence.en, 0.92)}
                className="w-10 h-10 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0"
                title={isVi ? 'Nghe mẫu' : 'Listen'}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setSentenceIdx((i) => i + 1);
                setSpokenText('');
                setResultMsg(null);
              }}
              className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> {isVi ? 'Đổi câu khác' : 'Next sentence'}
            </button>
          </>
        )}

        {activeGame === 'filler_free' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-streak uppercase flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                {isVi ? 'Thử thách 60 giây không dùng um / uh / like' : '60-Second Zero-Filler Challenge'}
              </span>
              <span className="text-xs font-extrabold text-ink tabular-nums">{elapsedSec}s / 60s</span>
            </div>
            <p className="text-sm font-bold text-ink">
              {isVi
                ? `Nói liên tục về chủ đề bạn thích (${topicSuggestion}) — thay vì "um/uh", hãy dừng 1 nhịp im lặng!`
                : `Speak continuously about ${topicSuggestion} — pause silently instead of saying "um/uh"!`}
            </p>
          </div>
        )}

        {activeGame === 'speed_fix' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-coral uppercase flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" />
                {isVi ? 'Sửa lỗi cũ của chính bạn' : 'Fix Your Recurring Mistake'}
              </span>
              <button
                type="button"
                onClick={() => speakText(currentMistake.betterVersion, 0.92)}
                className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-[11px] font-bold flex items-center gap-1"
              >
                <Volume2 className="w-3 h-3" /> {isVi ? 'Nghe chuẩn' : 'Listen'}
              </button>
            </div>
            <p className="text-xs text-coral line-through">“{currentMistake.latestExample}”</p>
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
              → “{currentMistake.betterVersion}”
            </p>
            <p className="text-xs text-inkMuted">{currentMistake.explanation}</p>
            {recurringMistakes.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setFixIdx((i) => i + 1);
                  setSpokenText('');
                  setResultMsg(null);
                }}
                className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> {isVi ? 'Lỗi tiếp theo' : 'Next mistake'}
              </button>
            )}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => (isRecording ? stopRec() : startRec(60))}
            className={`min-h-[44px] px-5 py-2 rounded-full text-xs font-extrabold flex items-center gap-2 transition active:scale-[0.97] ${
              isRecording
                ? 'bg-coral text-white'
                : 'bg-brand hover:bg-brand-hover text-white shadow-brand-soft'
            }`}
          >
            {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
            {isRecording
              ? isVi
                ? `Đang nói (${elapsedSec}s) — Dừng`
                : `Speaking (${elapsedSec}s) — Stop`
              : isVi
              ? 'Bắt đầu nói'
              : 'Start Speaking'}
          </button>

          {spokenText.trim() && (
            <button
              type="button"
              onClick={handleCheckResult}
              className="min-h-[44px] px-4 py-2 rounded-full bg-mint hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1.5 transition active:scale-[0.97]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isVi ? 'Chấm điểm ngay' : 'Score Now'}
            </button>
          )}
        </div>

        <input
          type="text"
          value={spokenText}
          onChange={(e) => setSpokenText(e.target.value)}
          placeholder={isVi ? 'Bản ghi giọng nói của bạn hiện ở đây (hoặc gõ thử)...' : 'Your spoken words appear here...'}
          className="w-full px-3.5 py-2 rounded-xl bg-card border border-line text-xs text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand"
        />

        {resultMsg && (
          <div className="p-3 rounded-xl bg-mint-soft border border-mint/30 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-mint shrink-0" />
            <span>{resultMsg}</span>
          </div>
        )}
      </div>
    </section>
  );
};
