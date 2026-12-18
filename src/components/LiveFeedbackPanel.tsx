import React, { useRef, useState } from 'react';
import { FeedbackLog } from '../types';
import { AlertCircle, CheckCircle2, Volume2, Sparkles, Mic, Square } from 'lucide-react';
import { useLang, useT } from '../i18n/store';
import { speakText } from '../utils/exporters';
import { evaluateShadowing, ShadowingEvaluation } from '../utils/shadowing';

interface Props {
  logs: FeedbackLog[];
  compact?: boolean;
}

interface SimpleSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

function getSpeechRecCtor(): (new () => SimpleSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => SimpleSpeechRecognition)
    | null;
}

export const LiveFeedbackPanel: React.FC<Props> = ({ logs, compact = false }) => {
  const t = useT();
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryResults, setRetryResults] = useState<Record<string, ShadowingEvaluation>>({});
  const srRef = useRef<SimpleSpeechRecognition | null>(null);

  const toggleRetryDrill = (item: FeedbackLog) => {
    if (retryingId === item.id) {
      srRef.current?.stop();
      setRetryingId(null);
      return;
    }
    const Ctor = getSpeechRecCtor();
    if (!Ctor) {
      speakText(item.betterAlternative, 0.9);
      return;
    }
    srRef.current?.stop();
    const sr = new Ctor();
    sr.lang = 'en-US';
    sr.interimResults = true;
    sr.continuous = false;
    let latest = '';
    sr.onresult = (ev) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0].transcript + ' ';
      }
      latest = combined.trim();
      if (latest) {
        setRetryResults((prev) => ({
          ...prev,
          [item.id]: evaluateShadowing(item.betterAlternative, latest),
        }));
      }
    };
    sr.onerror = () => setRetryingId(null);
    sr.onend = () => setRetryingId(null);
    srRef.current = sr;
    setRetryingId(item.id);
    try {
      sr.start();
    } catch {
      setRetryingId(null);
    }
  };

  return (
    <div
      className={`bg-surface/85 backdrop-blur border border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col h-full ${
        compact ? 'max-h-[45dvh]' : 'max-h-[380px]'
      }`}
    >
      <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2 shrink-0">
        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
        {t('feedback.title', { n: logs.length })}
      </h3>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {logs.length === 0 ? (
          <div className="h-full min-h-[120px] flex items-center justify-center text-sm text-slate-400 italic text-center px-3">
            {t('feedback.empty')}
          </div>
        ) : (
          logs.map((item) => {
            const isRetrying = retryingId === item.id;
            const drillEval = retryResults[item.id];
            return (
              <div
                key={item.id}
                className="bg-slate-900/95 border border-slate-800 rounded-xl p-3 text-sm flex flex-col gap-2 shadow-sm"
              >
                <div className="flex items-start gap-2 text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <div className="min-w-0">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-rose-400/90 block">
                      {t('feedback.youSaid')}
                    </span>
                    <span className="line-through opacity-90 text-xs sm:text-sm break-words" dir="ltr">
                      {item.userSpoke}
                    </span>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 text-emerald-300 bg-emerald-950/30 border border-emerald-500/20 rounded-lg p-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <div className="min-w-0">
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-emerald-400/90 block">
                        {t('feedback.natural')}
                      </span>
                      <span className="font-medium text-xs sm:text-sm break-words text-emerald-100" dir="ltr">
                        {item.betterAlternative}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakText(item.betterAlternative, 0.92)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-emerald-300 hover:bg-slate-800 transition"
                      title={t('feedback.listen')}
                      aria-label={t('feedback.listen')}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRetryDrill(item)}
                      className={`min-h-[36px] px-2 flex items-center gap-1 rounded-lg text-[11px] font-semibold border transition ${
                        isRetrying
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                          : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/35 text-indigo-200'
                      }`}
                      title={isVi ? 'Nói lại câu này (Retry Drill)' : 'Retry Speaking'}
                    >
                      {isRetrying ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                      <span>{isRetrying ? (isVi ? 'Dừng' : 'Stop') : isVi ? 'Nói lại' : 'Retry'}</span>
                    </button>
                  </div>
                </div>

                {drillEval && (() => {
                  const missed = drillEval.words.filter((w) => w.status === 'missed').map((w) => w.word);
                  return (
                    <div className="text-[11px] px-2 py-1 rounded-lg bg-indigo-950/40 border border-indigo-500/30 text-indigo-200 flex items-center justify-between gap-2">
                      <span>
                        {isVi ? 'Độ khớp phát âm câu mẫu:' : 'Retry match:'}{' '}
                        <strong className="text-emerald-300">{drillEval.accuracyPct}%</strong>
                      </span>
                      {missed.length > 0 && (
                        <span className="text-amber-300 truncate">
                          {isVi ? 'Thiếu:' : 'Missed:'} {missed.slice(0, 3).join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}

                {item.explanation && (
                  <div className="flex items-start gap-1.5 text-slate-300 text-xs leading-relaxed px-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-400">{t('feedback.explain')}: </span>
                      <span>{item.explanation}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
