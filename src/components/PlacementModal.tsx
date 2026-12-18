import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CefrLevel, PlacementReport, Provider, TranscriptEntry } from '../types';
import {
  evaluatePlacementResponses,
  PlacementResponseItem,
} from '../services/placement-service';
import { speakText } from '../utils/exporters';
import { unlockAudioSync } from '../utils/audio-unlock';
import { CountUpNumber } from './FluentlyEffects';
import { TutorAvatar3D } from './PracticeHomeTab';
import {
  X,
  Volume2,
  CheckCircle2,
  Sparkles,
  CalendarDays,
  Info,
  PhoneCall,
  RotateCcw,
  AudioLines,
  BookOpen,
  SpellCheck2,
  Gauge,
  MessageSquareDashed,
  Headphones,
} from 'lucide-react';

export interface PendingAssessmentInput {
  transcript: TranscriptEntry[];
  spokenSeconds: number;
  durationSeconds: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSkipForLater?: () => void;
  provider: Provider | null;
  isReassessment?: boolean;
  existingReport?: PlacementReport | null;
  pendingEvaluation?: PendingAssessmentInput | null;
  onClearPendingEvaluation?: () => void;
  tutorName?: string;
  onStartAssessmentCall: () => void;
  onComplete: (report: PlacementReport) => void;
  onOpenRoadmapCreator: (report: PlacementReport) => void;
}

const BRIEFING_CRITERIA = [
  {
    id: 'pronunciation',
    label: 'Phát âm',
    desc: 'Độ rõ âm đuôi, trọng âm & ngữ điệu',
    icon: AudioLines,
    bg: 'bg-sky-50 dark:bg-sky-500/15',
    color: 'text-sky-600 dark:text-sky-300',
  },
  {
    id: 'vocabulary',
    label: 'Từ vựng',
    desc: 'Phân bổ vốn từ theo khung CEFR A1 → C2',
    icon: BookOpen,
    bg: 'bg-violet-50 dark:bg-violet-500/15',
    color: 'text-violet-600 dark:text-violet-300',
  },
  {
    id: 'grammar',
    label: 'Ngữ pháp',
    desc: 'Thì động từ, cấu trúc câu & cách diễn đạt',
    icon: SpellCheck2,
    bg: 'bg-emerald-50 dark:bg-emerald-500/15',
    color: 'text-emerald-600 dark:text-emerald-300',
  },
  {
    id: 'fluency',
    label: 'Trôi chảy',
    desc: 'Nhịp nói tự nhiên & tốc độ (WPM)',
    icon: Gauge,
    bg: 'bg-amber-50 dark:bg-amber-500/15',
    color: 'text-amber-600 dark:text-amber-300',
  },
  {
    id: 'fillers',
    label: 'Từ đệm',
    desc: 'Mật độ từ ngập ngừng (um, uh, like...)',
    icon: MessageSquareDashed,
    bg: 'bg-rose-50 dark:bg-rose-500/15',
    color: 'text-rose-600 dark:text-rose-300',
  },
];

const EVAL_STEPS_VI = [
  'Phát âm & độ rõ âm đuôi',
  'Độ trôi chảy & nhịp nói (WPM)',
  'Ngữ pháp & cấu trúc câu',
  'Phân bổ vốn từ vựng A1 → C2',
  'Mật độ từ đệm (um, uh, like)',
];

const CEFR_BAR_COLORS: Record<CefrLevel, string> = {
  A1: 'bg-slate-400',
  A2: 'bg-sky-400',
  B1: 'bg-brand',
  B2: 'bg-mint',
  C1: 'bg-sun',
  C2: 'bg-streak',
};

function buildPlacementItemsFromTranscript(input: PendingAssessmentInput): PlacementResponseItem[] {
  const userUtterances = input.transcript
    .filter((e) => e.role === 'user' && e.text.trim().length > 0)
    .map((e) => e.text.trim());

  const combined = userUtterances.join(' ').trim();
  const totalSec = Math.max(15, input.spokenSeconds || input.durationSeconds || 30);

  if (userUtterances.length === 0) {
    return [
      {
        partId: 'part1_intro',
        transcript: '',
        durationSec: totalSec,
      },
    ];
  }

  const partIds: PlacementResponseItem['partId'][] = [
    'part1_intro',
    'part2_story',
    'part3_read_aloud',
    'part4_workplace',
  ];

  // Distribute user turns across the 4 logical assessment dimensions for rich AI scoring
  const chunkSize = Math.max(1, Math.ceil(userUtterances.length / partIds.length));
  return partIds.map((partId, idx) => {
    const slice = userUtterances.slice(idx * chunkSize, (idx + 1) * chunkSize).join(' ').trim();
    return {
      partId,
      transcript: slice || (idx === 0 ? combined : ''),
      durationSec: Math.max(8, Math.round(totalSec / partIds.length)),
    };
  });
}

export const PlacementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSkipForLater,
  provider,
  isReassessment = false,
  existingReport,
  pendingEvaluation,
  onClearPendingEvaluation,
  tutorName = 'Chloe',
  onStartAssessmentCall,
  onComplete,
  onOpenRoadmapCreator,
}) => {
  const [step, setStep] = useState<'briefing' | 'evaluating' | 'report'>('briefing');
  const [evalTickIndex, setEvalTickIndex] = useState(0);
  const [resultReport, setResultReport] = useState<PlacementReport | null>(null);
  const [retryingIdx, setRetryingIdx] = useState<number | null>(null);

  // Sync modal mode when opened
  useEffect(() => {
    if (!isOpen) return;
    setRetryingIdx(null);
    if (pendingEvaluation) {
      setStep('evaluating');
      setEvalTickIndex(0);
    } else if (existingReport && !isReassessment) {
      setResultReport(existingReport);
      setStep('report');
    } else {
      setResultReport(null);
      setStep('briefing');
    }
  }, [isOpen, existingReport, isReassessment, pendingEvaluation]);

  // Run evaluation automatically when returning from LiveCallScreen assessment
  useEffect(() => {
    if (!isOpen || step !== 'evaluating' || !pendingEvaluation) return;
    let cancelled = false;
    setEvalTickIndex(0);

    const interval = window.setInterval(() => {
      setEvalTickIndex((prev) => Math.min(5, prev + 1));
    }, 340);

    const items = buildPlacementItemsFromTranscript(pendingEvaluation);
    evaluatePlacementResponses(items, provider, isReassessment).then((report) => {
      if (cancelled) return;
      window.setTimeout(() => {
        if (cancelled) return;
        window.clearInterval(interval);
        setEvalTickIndex(5);
        setResultReport(report);
        onComplete(report);
        onClearPendingEvaluation?.();
        setStep('report');
      }, 1100);
    });

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step, pendingEvaluation]);

  if (!isOpen) return null;

  const vocabDist = resultReport?.vocabDistribution || { A1: 8, A2: 12, B1: 10, B2: 6, C1: 3, C2: 1 };
  const maxVocabCount = Math.max(1, ...Object.values(vocabDist));

  const handleStartCallClick = () => {
    // CRITICAL: Unlock Web Audio & SpeechSynthesis synchronously inside onClick gesture!
    unlockAudioSync();
    onStartAssessmentCall();
  };

  return (
    <div className="fixed inset-0 z-50 bg-canvas flex justify-center overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-md min-h-[100dvh] flex flex-col justify-between bg-canvas text-ink"
      >
        {/* Minimal Top Header */}
        <header
          className="px-4 pb-2 flex items-center justify-between gap-2 shrink-0"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <span className="text-xs font-extrabold text-brand bg-brand-soft px-3 py-1 rounded-full">
            {isReassessment ? 'Đánh giá lại trình độ' : 'Kiểm tra trình độ'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-card border border-line hover:bg-cardMuted flex items-center justify-center text-inkMuted hover:text-ink transition shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* SCREEN 1: ULTRA-CLEAN ASSESSMENT BRIEFING (FLUENTLY STYLE) */}
        {step === 'briefing' && (
          <>
            <main className="flex-1 px-5 py-3 flex flex-col justify-center space-y-5 overflow-y-auto">
              {/* Tutor Hero */}
              <div className="text-center space-y-3">
                <div className="flex justify-center">
                  <TutorAvatar3D name={tutorName} size="lg" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-[22px] font-extrabold text-ink tracking-tight leading-snug">
                    Kiểm tra trình độ nói (~3 phút)
                  </h2>
                  <p className="text-xs text-inkMuted">
                    Trò chuyện tự nhiên cùng gia sư {tutorName}
                  </p>
                </div>
              </div>

              {/* 5 Clean Pastel Criteria Rows */}
              <div className="bg-card border border-line rounded-[24px] p-4 shadow-fluently space-y-3">
                {BRIEFING_CRITERIA.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl ${item.bg} ${item.color} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-ink leading-tight">{item.label}</p>
                        <p className="text-[11px] text-inkMuted truncate mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Short Audio Note */}
              <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl bg-brand-soft/75 border border-brand/15 text-xs text-inkBody leading-relaxed">
                <Headphones className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <p>
                  Hãy bật âm lượng hoặc đeo tai nghe. Gia sư AI sẽ tự động gọi và trò chuyện với bạn.
                </p>
              </div>
            </main>

            {/* Single Prominent Bottom CTA */}
            <footer
              className="px-5 pt-2 space-y-2 shrink-0"
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={handleStartCallClick}
                className="w-full min-h-[54px] rounded-full bg-brand hover:bg-brand-hover text-white font-extrabold text-[15px] flex items-center justify-center gap-2.5 shadow-brand-soft transition active:scale-[0.98]"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Bắt đầu cuộc gọi</span>
              </button>

              {onSkipForLater && (
                <button
                  type="button"
                  onClick={() => {
                    onSkipForLater();
                    onClose();
                  }}
                  className="w-full py-2 text-xs font-bold text-inkMuted hover:text-ink transition"
                >
                  Để sau
                </button>
              )}
            </footer>
          </>
        )}

        {/* EVALUATING STATE */}
        {step === 'evaluating' && (
          <main className="flex-1 px-5 py-8 flex flex-col justify-center space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-brand-soft text-brand flex items-center justify-center">
                <Sparkles className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-xl font-extrabold text-ink">
                Đang phân tích giọng nói của bạn...
              </h3>
              <p className="text-xs text-inkMuted">
                AI đang chấm từng tiêu chí và lập Top 3 lỗi ưu tiên sửa
              </p>
            </div>

            <div className="space-y-2.5">
              {EVAL_STEPS_VI.map((label, idx) => {
                const done = evalTickIndex > idx;
                return (
                  <motion.div
                    key={label}
                    initial={{ opacity: 0.4, x: -6 }}
                    animate={{ opacity: done ? 1 : 0.6, x: 0 }}
                    className={`px-4 py-3 rounded-2xl border flex items-center justify-between text-xs font-bold ${
                      done
                        ? 'bg-mint-soft border-mint/30 text-emerald-800 dark:text-emerald-200'
                        : 'bg-card border-line text-inkMuted'
                    }`}
                  >
                    <span>{label}</span>
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${done ? 'text-mint' : 'text-line'}`} />
                  </motion.div>
                );
              })}
            </div>
          </main>
        )}

        {/* REPORT STATE */}
        {step === 'report' && resultReport && (
          <>
            <main className="flex-1 px-5 py-3 overflow-y-auto space-y-4">
              {/* Hero CEFR + Score */}
              <div className="fluently-call-bg rounded-[24px] p-5 border border-brand/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-card border border-line text-[11px] font-bold text-inkMuted">
                    <Info className="w-3 h-3 text-brand" />
                    Ước lượng tham khảo từ AI
                  </span>
                  <span className="text-xs font-extrabold text-streak tabular-nums">
                    +{resultReport.nextLevelGapPct ?? 12}% lên cấp
                  </span>
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-4xl font-extrabold text-brand tracking-tight">
                    {resultReport.cefrLevel}
                  </span>
                  <span className="text-lg font-extrabold text-ink tabular-nums">
                    <CountUpNumber value={resultReport.overallScore} suffix="/100" />
                  </span>
                  <span className="text-xs font-semibold text-inkMuted tabular-nums ml-auto">
                    ~{resultReport.estimatedWpm} WPM
                  </span>
                </div>

                <p className="text-xs text-inkBody leading-relaxed">{resultReport.summaryVi}</p>
              </div>

              {/* CEFR Vocabulary Distribution Chart */}
              <div className="fluently-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-ink">
                    Phân bổ vốn từ vựng (A1 → C2)
                  </h4>
                  <span className="text-[11px] font-semibold text-inkMuted">
                    Từ đệm: {resultReport.fillerWordsCount ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2 items-end h-24 pt-2">
                  {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((lvl) => {
                    const count = vocabDist[lvl] || 0;
                    const hPct = Math.max(12, Math.round((count / maxVocabCount) * 100));
                    return (
                      <div key={lvl} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-bold text-inkMuted tabular-nums">{count}</span>
                        <div className="w-full max-w-[34px] bg-cardMuted rounded-t-xl overflow-hidden flex items-end h-16">
                          <div
                            className={`w-full rounded-t-xl ${CEFR_BAR_COLORS[lvl]}`}
                            style={{ height: `${hPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-extrabold text-inkBody">{lvl}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top 3 Priority Fixes */}
              <div className="space-y-2.5 pb-2">
                <h4 className="text-xs font-extrabold text-ink">
                  Top 3 lỗi ưu tiên sửa ngay
                </h4>
                {resultReport.topWeaknesses.slice(0, 3).map((w, idx) => (
                  <div key={idx} className="fluently-card p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-coral">{w.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => speakText(w.betterVersion, 0.92)}
                          className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-[11px] font-bold flex items-center gap-1"
                        >
                          <Volume2 className="w-3 h-3" />
                          Nghe
                        </button>
                        <button
                          type="button"
                          onClick={() => setRetryingIdx(retryingIdx === idx ? null : idx)}
                          className="px-2.5 py-1 rounded-full bg-mint-soft text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Nói lại
                        </button>
                      </div>
                    </div>
                    {w.userQuote && (
                      <p className="text-xs text-inkMuted line-through">“{w.userQuote}”</p>
                    )}
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      → “{w.betterVersion}”
                    </p>
                    <p className="text-xs text-inkBody leading-relaxed">{w.explanationVi}</p>
                    {retryingIdx === idx && (
                      <div className="mt-1 p-2.5 rounded-xl bg-mint-soft border border-mint/30 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
                        🎙️ Hãy đọc to câu màu xanh ở trên 2 lần để luyện cơ miệng!
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </main>

            <footer
              className="px-5 pt-2 flex flex-col gap-2 shrink-0"
              style={{ paddingBottom: 'max(1.1rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={() => onOpenRoadmapCreator(resultReport)}
                className="w-full min-h-[52px] rounded-full bg-brand hover:bg-brand-hover text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft transition active:scale-[0.98]"
              >
                <CalendarDays className="w-4 h-4" />
                <span>Xem lộ trình cá nhân hóa</span>
              </button>
              <button
                type="button"
                onClick={handleStartCallClick}
                className="w-full py-2 text-xs font-bold text-inkMuted hover:text-brand transition"
              >
                Gọi kiểm tra lại trình độ
              </button>
            </footer>
          </>
        )}
      </motion.div>
    </div>
  );
};
