import React from 'react';
import { FeedbackLog } from '../types';
import { AlertCircle, CheckCircle2, Volume2, Sparkles } from 'lucide-react';
import { useT } from '../i18n/store';
import { speakText } from '../utils/exporters';

interface Props {
  logs: FeedbackLog[];
  compact?: boolean;
}

export const LiveFeedbackPanel: React.FC<Props> = ({ logs, compact = false }) => {
  const t = useT();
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
          logs.map((item) => (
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
                <button
                  onClick={() => speakText(item.betterAlternative, 0.92)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-emerald-300 hover:bg-slate-800 transition shrink-0"
                  title={t('feedback.listen')}
                  aria-label={t('feedback.listen')}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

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
          ))
        )}
      </div>
    </div>
  );
};
