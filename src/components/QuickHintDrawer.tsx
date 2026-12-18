import React from 'react';
import { CoachRole, InterviewConfig } from '../types';
import { getQuickHints } from '../services/interview-presets';
import { speakText } from '../utils/exporters';
import { useLang } from '../i18n/store';
import { Sparkles, Volume2, X, ListChecks } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  role: CoachRole;
  topicId: string;
  interviewConfig?: InterviewConfig;
  lastCoachQuestion?: string;
}

export const QuickHintDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  role,
  topicId,
  interviewConfig,
  lastCoachQuestion,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  if (!isOpen) return null;

  const pack = getQuickHints(role, topicId, interviewConfig);
  const bullets = isVi ? pack.starBulletsVi : pack.starBulletsEn;

  return (
    <div className="w-full max-w-2xl bg-slate-900/95 border border-emerald-500/40 rounded-2xl p-3.5 sm:p-4 shadow-2xl text-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/35 flex items-center justify-center text-emerald-300 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              {isVi ? pack.titleVi : pack.titleEn}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Nhìn nhanh sườn ý & từ khóa để ghép câu nói tiếp ngay'
                : 'Quick outline & keywords to keep speaking smoothly'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {lastCoachQuestion && (
        <div className="bg-indigo-950/40 border border-indigo-500/30 rounded-xl px-3 py-2 text-xs text-indigo-200">
          <span className="font-semibold text-indigo-300">
            {isVi ? 'Câu hỏi gần nhất: ' : 'Latest question: '}
          </span>
          <span dir="ltr">{lastCoachQuestion}</span>
        </div>
      )}

      {/* 2-3 STAR / Structure Bullets */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
          <ListChecks className="w-3.5 h-3.5" />
          <span>{isVi ? 'Sườn trả lời gợi ý:' : 'Suggested Outline:'}</span>
        </div>
        <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200 list-disc pl-5">
          {bullets.map((b, i) => (
            <li key={i} className="leading-snug">
              {b}
            </li>
          ))}
        </ul>
      </div>

      {/* 3-5 English Keywords + Short Vietnamese Meaning */}
      <div>
        <div className="text-xs font-bold text-amber-300 mb-1.5">
          {isVi ? 'Từ khóa nên dùng (chạm để nghe phát âm):' : 'Useful Keywords (tap to listen):'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {pack.keywords.map((kw, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => speakText(kw.en, 0.9)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/40 text-xs transition"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-semibold text-slate-100" dir="ltr">
                {kw.en}
              </span>
              {isVi && <span className="text-slate-400">({kw.vi})</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Natural opener */}
      <button
        type="button"
        onClick={() => speakText(pack.starterEn, 0.92)}
        className="w-full text-start bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-xl p-2.5 flex items-center justify-between gap-2 transition"
      >
        <div className="text-xs text-emerald-100" dir="ltr">
          <span className="font-bold text-emerald-300">Starter: </span>
          &ldquo;{pack.starterEn}&rdquo;
        </div>
        <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
      </button>
    </div>
  );
};
