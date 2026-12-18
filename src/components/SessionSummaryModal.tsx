import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CoachRole,
  FeedbackLog,
  ReportStatus,
  SessionReport,
  SessionStats,
  TranscriptEntry,
  VocabCard,
} from '../types';
import { computeSessionAnalytics } from '../utils/session-analytics';
import { estimateVocabDistribution } from '../services/level-support';
import { evaluateShadowing } from '../utils/shadowing';
import { speakText } from '../utils/exporters';
import { CircularGoalRing } from './FluentlyEffects';
import {
  Star,
  Volume2,
  Mic,
  Square,
  CheckCircle2,
  BookmarkPlus,
  Check,
  X,
  Flame,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  role?: CoachRole;
  stats: SessionStats;
  report: SessionReport | null;
  reportStatus: ReportStatus;
  transcript?: TranscriptEntry[];
  feedbackLogs?: FeedbackLog[];
  vocabCards?: VocabCard[];
  onSaveFlashcard?: (card: Omit<VocabCard, 'id' | 'timestamp'>) => void;
  onCompleteRetryDrill?: () => void;
}

type StepId = 'rate' | 'analyzing' | 'overview' | 'pronunciation' | 'vocab' | 'grammar' | 'fluency';

const SIMPLE_UPGRADES: Array<{ simple: string; upgrades: string; example: string }> = [
  { simple: 'very good', upgrades: 'outstanding, remarkable', example: 'That was a remarkable result.' },
  { simple: 'interesting', upgrades: 'fascinating, compelling', example: 'It is a compelling perspective.' },
  { simple: 'important', upgrades: 'crucial, pivotal', example: 'Clear communication is crucial.' },
  { simple: 'big', upgrades: 'substantial, significant', example: 'We saw a significant improvement.' },
  { simple: 'good', upgrades: 'effective, solid', example: 'We built a solid foundation.' },
  { simple: 'bad', upgrades: 'challenging, suboptimal', example: 'It was a challenging situation.' },
];

function PentagonRadarChart({
  axes,
}: {
  axes: Array<{ label: string; score: number }>;
}) {
  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 78;
  const count = axes.length;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const userPoly = axes
    .map((a, i) => {
      const p = pointAt(i, Math.max(0.15, Math.min(1, a.score / 100)));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] mx-auto overflow-visible">
      {[0.33, 0.66, 1].map((lvl) => (
        <polygon
          key={lvl}
          points={axes
            .map((_, i) => {
              const p = pointAt(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-line"
          strokeWidth="1.2"
        />
      ))}
      {axes.map((_, i) => {
        const p = pointAt(i, 1);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={p.x}
            y2={p.y}
            stroke="currentColor"
            className="text-line"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={userPoly}
        fill="rgba(37, 99, 235, 0.22)"
        stroke="#2563EB"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {axes.map((a, i) => {
        const p = pointAt(i, Math.max(0.15, Math.min(1, a.score / 100)));
        const lp = pointAt(i, 1.24);
        return (
          <g key={a.label}>
            <circle cx={p.x} cy={p.y} r="4" fill="#2563EB" />
            <text
              x={lp.x}
              y={lp.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-ink text-[11px] font-bold"
            >
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const SessionSummaryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  stats,
  report,
  reportStatus,
  transcript = [],
  feedbackLogs = [],
  vocabCards = [],
  onSaveFlashcard,
  onCompleteRetryDrill,
}) => {
  const [step, setStep] = useState<StepId>('rate');
  const [rating, setRating] = useState<number>(0);
  const [analyzePct, setAnalyzePct] = useState<number>(12);

  // Pronunciation drill sheet state
  const [activeDrill, setActiveDrill] = useState<{
    word: string;
    sentence: string;
    explanation: string;
  } | null>(null);
  const [isListeningDrill, setIsListeningDrill] = useState(false);
  const [drillSpokenText, setDrillSpokenText] = useState('');
  const [drillPassed, setDrillPassed] = useState(false);
  const [savedWords, setSavedWords] = useState<Record<string, boolean>>({});
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('rate');
    setRating(0);
    setAnalyzePct(12);
    setActiveDrill(null);
    setDrillPassed(false);
    setDrillSpokenText('');
  }, [isOpen]);

  // Smooth analyzing ring animation
  useEffect(() => {
    if (step !== 'analyzing') return;
    setAnalyzePct(15);
    const interval = window.setInterval(() => {
      setAnalyzePct((prev) => {
        if (prev >= 100) return 100;
        if (reportStatus === 'loading' && prev >= 88) return 88;
        return Math.min(100, prev + 11);
      });
    }, 240);
    return () => clearInterval(interval);
  }, [step, reportStatus]);

  useEffect(() => {
    if (step === 'analyzing' && analyzePct >= 100) {
      const t = window.setTimeout(() => setStep('overview'), 360);
      return () => clearTimeout(t);
    }
  }, [step, analyzePct]);

  const analytics = useMemo(
    () => computeSessionAnalytics(stats, report, transcript, feedbackLogs, vocabCards),
    [stats, report, transcript, feedbackLogs, vocabCards],
  );

  const userTranscriptText = useMemo(
    () =>
      transcript
        .filter((e) => e.role === 'user')
        .map((e) => e.text)
        .join(' '),
    [transcript],
  );

  const vocabDist = useMemo(
    () => estimateVocabDistribution(userTranscriptText),
    [userTranscriptText],
  );
  const maxVocab = Math.max(1, ...Object.values(vocabDist));

  // Build 5-axis radar data: Phát âm, Từ vựng, Ngữ pháp, Trôi chảy, Từ đệm
  const pronScore = analytics.skills.find((s) => s.id === 'pronunciation')?.score ?? 74;
  const vocabScore = analytics.skills.find((s) => s.id === 'vocabulary')?.score ?? 72;
  const grammarScore = analytics.skills.find((s) => s.id === 'accuracy')?.score ?? 76;
  const fluencyScore = analytics.skills.find((s) => s.id === 'speed')?.score ?? 75;
  const fillerScore = Math.max(35, Math.min(98, 96 - analytics.fillerCount * 8));

  const radar5Axes = [
    { label: 'Phát âm', score: pronScore },
    { label: 'Từ vựng', score: vocabScore },
    { label: 'Ngữ pháp', score: grammarScore },
    { label: 'Trôi chảy', score: fluencyScore },
    { label: 'Từ đệm', score: fillerScore },
  ];

  // Pronunciation drill items
  const pronItems = useMemo(() => {
    const fromLogs = feedbackLogs
      .filter((f) => f.type === 'pronunciation')
      .map((f) => ({
        word: f.betterAlternative.split(/\s+/).slice(0, 3).join(' '),
        sentence: f.betterAlternative,
        explanation: f.explanation,
      }));
    if (fromLogs.length > 0) return fromLogs;
    // Fallback helpful practice words from transcript or standard tricky words
    return [
      {
        word: 'comfortable',
        sentence: 'I feel much more comfortable speaking English every day.',
        explanation: 'Nhấn âm đầu COMF-tə-bəl (3 âm tiết, không đọc 4 âm tiết).',
      },
      {
        word: 'schedule',
        sentence: 'Let me check my schedule for tomorrow morning.',
        explanation: 'Phát âm chuẩn Mỹ: /ˈskedʒ.uːl/, chú ý âm /dʒ/.',
      },
    ];
  }, [feedbackLogs]);

  // Vocabulary upgrade items
  const vocabUpgrades = useMemo(() => {
    const fromLogs = feedbackLogs
      .filter((f) => f.type === 'vocabulary')
      .map((f) => ({
        simple: f.userSpoke,
        upgrades: f.betterAlternative,
        example: f.explanation,
      }));
    if (fromLogs.length > 0) return fromLogs;
    const lower = userTranscriptText.toLowerCase();
    const matched = SIMPLE_UPGRADES.filter((u) => lower.includes(u.simple));
    return matched.length > 0 ? matched : SIMPLE_UPGRADES.slice(0, 3);
  }, [feedbackLogs, userTranscriptText]);

  const grammarItems = useMemo(
    () => feedbackLogs.filter((f) => f.type === 'grammar'),
    [feedbackLogs],
  );

  const startDrillMic = () => {
    if (!activeDrill) return;
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setDrillSpokenText(activeDrill.sentence);
      setDrillPassed(true);
      onCompleteRetryDrill?.();
      return;
    }

    try {
      const rec = new SpeechRecognitionCtor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;
      setIsListeningDrill(true);
      setDrillPassed(false);
      setDrillSpokenText('');

      rec.onresult = (ev: any) => {
        const spoken = ev?.results?.[0]?.[0]?.transcript || '';
        setDrillSpokenText(spoken);
        const evalRes = evaluateShadowing(activeDrill.sentence, spoken);
        if (evalRes.accuracyPct >= 55 || spoken.toLowerCase().includes(activeDrill.word.toLowerCase())) {
          setDrillPassed(true);
          onCompleteRetryDrill?.();
        }
        setIsListeningDrill(false);
      };
      rec.onerror = () => setIsListeningDrill(false);
      rec.onend = () => setIsListeningDrill(false);
      rec.start();
    } catch {
      setIsListeningDrill(false);
    }
  };

  const stopDrillMic = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListeningDrill(false);
  };

  if (!isOpen) return null;

  const analyzeLabel =
    analyzePct < 38
      ? 'Đang kiểm tra phát âm...'
      : analyzePct < 68
      ? 'Đang soi ngữ pháp...'
      : analyzePct < 95
      ? 'Đang đo vốn từ A1–C2...'
      : 'Xong!';

  const stepIndex =
    step === 'overview'
      ? 1
      : step === 'pronunciation'
      ? 2
      : step === 'vocab'
      ? 3
      : step === 'grammar'
      ? 4
      : step === 'fluency'
      ? 5
      : 0;

  const nextStepMap: Record<StepId, StepId | 'done'> = {
    rate: 'analyzing',
    analyzing: 'overview',
    overview: 'pronunciation',
    pronunciation: 'vocab',
    vocab: 'grammar',
    grammar: 'fluency',
    fluency: 'done',
  };

  const handleContinue = () => {
    const next = nextStepMap[step];
    if (next === 'done') {
      onClose();
    } else {
      setStep(next);
    }
  };

  const wpmPos = Math.max(6, Math.min(94, ((analytics.wpm - 80) / (190 - 80)) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-canvas flex justify-center">
      <div className="w-full max-w-md h-[100dvh] flex flex-col justify-between">
        {/* TOP PROGRESS BAR (for steps 2..6) */}
        <header
          className="px-4 pb-2 flex items-center justify-between gap-3 shrink-0"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          {stepIndex > 0 ? (
            <div className="flex-1 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i <= stepIndex ? 'bg-brand' : 'bg-line'
                  }`}
                />
              ))}
            </div>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng báo cáo"
            className="w-9 h-9 rounded-full bg-card border border-line text-inkMuted flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* STEP CONTENT */}
        <main className="flex-1 overflow-y-auto px-5 py-4 flex flex-col">
          {/* SCREEN 1: QUICK RATING */}
          {step === 'rate' && (
            <div className="my-auto text-center space-y-6">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-brand-soft text-brand flex items-center justify-center">
                <Sparkles className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-extrabold text-ink">Cuộc gọi hôm nay thế nào?</h2>
                <p className="text-xs text-inkMuted">
                  Đánh giá nhanh giúp gia sư điều chỉnh nhịp nói phù hợp với bạn.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setRating(s);
                      window.setTimeout(() => setStep('analyzing'), 260);
                    }}
                    className="p-2 transition active:scale-90"
                    aria-label={`${s} sao`}
                  >
                    <Star
                      className={`w-9 h-9 ${
                        s <= rating ? 'fill-sun text-sun' : 'text-line'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStep('analyzing')}
                className="text-xs font-bold text-inkMuted hover:text-ink underline"
              >
                Bỏ qua
              </button>
            </div>
          )}

          {/* SCREEN 1B: ANALYZING % RING */}
          {step === 'analyzing' && (
            <div className="my-auto flex flex-col items-center text-center space-y-6">
              <CircularGoalRing progressPct={analyzePct} size={132} strokeWidth={10} completed={analyzePct >= 100}>
                <span className="text-2xl font-extrabold text-ink tabular-nums">{analyzePct}%</span>
              </CircularGoalRing>
              <div className="space-y-1.5">
                <h2 className="text-lg font-extrabold text-ink">{analyzeLabel}</h2>
                <p className="text-xs text-inkMuted">AI đang tổng hợp điểm số chi tiết cho buổi nói của bạn</p>
              </div>
            </div>
          )}

          {/* SCREEN 2: OVERVIEW (5-AXIS RADAR CHART) */}
          {step === 'overview' && (
            <div className="space-y-5 my-auto">
              <div className="text-center space-y-1.5">
                <span className="inline-flex px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-extrabold">
                  Tổng quan buổi nói
                </span>
                <h2 className="text-3xl font-extrabold text-ink tracking-tight">
                  {analytics.cefrLevel} • {analytics.overallScore100}/100
                </h2>
                <p className="text-xs text-inkMuted">{analytics.cefrTitleVi}</p>
              </div>

              <div className="fluently-card p-5">
                <PentagonRadarChart axes={radar5Axes} />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="fluently-card p-3">
                  <p className="text-[10px] font-bold text-inkMuted">Thời lượng</p>
                  <p className="text-sm font-extrabold text-ink tabular-nums mt-0.5">
                    {Math.max(1, Math.round(stats.durationSeconds / 60))} phút
                  </p>
                </div>
                <div className="fluently-card p-3">
                  <p className="text-[10px] font-bold text-inkMuted">Tốc độ</p>
                  <p className="text-sm font-extrabold text-ink tabular-nums mt-0.5">
                    {analytics.wpm} WPM
                  </p>
                </div>
                <div className="fluently-card p-3">
                  <p className="text-[10px] font-bold text-inkMuted">Từ đã nói</p>
                  <p className="text-sm font-extrabold text-ink tabular-nums mt-0.5">
                    {analytics.userWordCount}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 3: PRONUNCIATION */}
          {step === 'pronunciation' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 fluently-card p-4">
                <CircularGoalRing progressPct={pronScore} size={74} strokeWidth={7} completed={pronScore >= 85}>
                  <span className="text-base font-extrabold text-ink">{pronScore}</span>
                </CircularGoalRing>
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Phát âm</h2>
                  <p className="text-xs text-inkMuted mt-0.5">
                    Chạm vào từng từ bên dưới để nghe mẫu và đọc lại ngay.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-inkMuted px-1">
                  Từ cần cải thiện
                </p>
                {pronItems.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveDrill(item);
                      setDrillPassed(false);
                      setDrillSpokenText('');
                    }}
                    className="w-full fluently-card p-4 flex items-center justify-between text-left hover:border-brand/40 transition"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-sm font-extrabold text-ink">{item.word}</p>
                      <p className="text-xs text-inkMuted truncate mt-0.5">{item.explanation}</p>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-brand-soft text-brand text-xs font-extrabold shrink-0">
                      Luyện đọc
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SCREEN 4: VOCABULARY */}
          {step === 'vocab' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 fluently-card p-4">
                <CircularGoalRing progressPct={vocabScore} size={74} strokeWidth={7} completed={vocabScore >= 85}>
                  <span className="text-base font-extrabold text-ink">{vocabScore}</span>
                </CircularGoalRing>
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Từ vựng</h2>
                  <p className="text-xs text-inkMuted mt-0.5">Phân bổ từ vựng theo khung CEFR A1 → C2</p>
                </div>
              </div>

              <div className="fluently-card p-4 space-y-3">
                <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
                  {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((lvl) => {
                    const count = vocabDist[lvl] || 0;
                    const hPct = Math.max(12, Math.round((count / maxVocab) * 100));
                    return (
                      <div key={lvl} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-bold text-inkMuted">{count}</span>
                        <div className="w-full rounded-t-lg bg-brand/85" style={{ height: `${hPct}%` }} />
                        <span className="text-[11px] font-extrabold text-ink">{lvl}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-inkMuted px-1">
                  Từ đơn giản nên nâng cấp
                </p>
                {vocabUpgrades.map((u, idx) => {
                  const saved = savedWords[u.upgrades];
                  return (
                    <div key={idx} className="fluently-card p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <p className="text-xs text-inkMuted">
                            Bạn nói: <span className="font-bold text-ink">{u.simple}</span>
                          </p>
                          <p className="text-sm font-extrabold text-mint">
                            Gợi ý hay hơn: {u.upgrades}
                          </p>
                        </div>
                        {onSaveFlashcard && (
                          <button
                            type="button"
                            onClick={() => {
                              onSaveFlashcard({
                                word: u.upgrades,
                                definition: `Nâng cấp cho "${u.simple}"`,
                                contextSentence: u.example,
                              });
                              setSavedWords((prev) => ({ ...prev, [u.upgrades]: true }));
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 shrink-0 ${
                              saved ? 'bg-mint-soft text-mint' : 'bg-brand-soft text-brand'
                            }`}
                          >
                            {saved ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                            <span>{saved ? 'Đã lưu' : 'Lưu'}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-inkMuted italic">{u.example}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SCREEN 5: GRAMMAR */}
          {step === 'grammar' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 fluently-card p-4">
                <CircularGoalRing progressPct={grammarScore} size={74} strokeWidth={7} completed={grammarScore >= 85}>
                  <span className="text-base font-extrabold text-ink">{grammarScore}</span>
                </CircularGoalRing>
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Ngữ pháp</h2>
                  <p className="text-xs text-inkMuted mt-0.5">
                    Sửa câu gạch đỏ thành cách diễn đạt tự nhiên hơn.
                  </p>
                </div>
              </div>

              {grammarItems.length === 0 ? (
                <div className="fluently-card p-6 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-mint mx-auto" />
                  <p className="text-sm font-extrabold text-ink">Ngữ pháp rất chắc chắn!</p>
                  <p className="text-xs text-inkMuted">
                    Không phát hiện lỗi ngữ pháp đáng kể nào trong buổi nói này.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {grammarItems.map((g) => (
                    <div key={g.id} className="fluently-card p-4 space-y-2">
                      <p className="text-xs line-through text-coral font-semibold">{g.userSpoke}</p>
                      <p className="text-sm font-extrabold text-mint">{g.betterAlternative}</p>
                      <p className="text-xs text-inkBody leading-relaxed">{g.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 6: FLUENCY (WPM SLIDER & FILLERS) */}
          {step === 'fluency' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 fluently-card p-4">
                <CircularGoalRing progressPct={fluencyScore} size={74} strokeWidth={7} completed={fluencyScore >= 85}>
                  <span className="text-base font-extrabold text-ink">{fluencyScore}</span>
                </CircularGoalRing>
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Độ trôi chảy</h2>
                  <p className="text-xs text-inkMuted mt-0.5">{analytics.paceLabelVi}</p>
                </div>
              </div>

              {/* WPM Slider */}
              <div className="fluently-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-ink">Tốc độ nói của bạn</p>
                  <span className="text-lg font-extrabold text-brand tabular-nums">
                    {analytics.wpm} WPM
                  </span>
                </div>

                <div className="relative pt-4 pb-1">
                  <div
                    className="absolute -top-1 -translate-x-1/2 text-[10px] font-extrabold text-brand"
                    style={{ left: `${wpmPos}%` }}
                  >
                    ▼
                  </div>
                  <div className="h-3 rounded-full bg-gradient-to-r from-amber-400 via-emerald-500 to-rose-400" />
                  <div
                    className="absolute top-2.5 -translate-x-1/2 w-5 h-5 rounded-full bg-card border-2 border-brand shadow"
                    style={{ left: `${wpmPos}%` }}
                  />
                </div>

                <div className="flex justify-between text-[11px] font-bold text-inkMuted">
                  <span>Chậm 110</span>
                  <span className="text-mint font-extrabold">Vừa đẹp</span>
                  <span>Nhanh 160</span>
                </div>
              </div>

              {/* Fillers Card */}
              <div className="fluently-card p-5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold text-ink">Từ đệm (um, uh, like...)</p>
                  <p className="text-xs text-inkMuted mt-0.5">
                    {analytics.topFillers.length > 0
                      ? `Hay lặp: ${analytics.topFillers.join(', ')}`
                      : 'Rất tự nhiên, ít từ đệm!'}
                  </p>
                </div>
                <span className="text-2xl font-extrabold text-ink tabular-nums">
                  {analytics.fillerCount}
                </span>
              </div>
            </div>
          )}
        </main>

        {/* FULL-WIDTH BOTTOM CTA */}
        {step !== 'rate' && step !== 'analyzing' && (
          <footer
            className="px-5 pt-2 shrink-0"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <button
              type="button"
              onClick={handleContinue}
              className={`w-full min-h-[52px] rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft transition active:scale-[0.98] ${
                step === 'fluency'
                  ? 'bg-gradient-to-r from-[#FF6B35] to-[#F59E0B] text-white'
                  : 'bg-brand hover:bg-brand-hover text-white'
              }`}
            >
              {step === 'fluency' ? (
                <>
                  <Flame className="w-4 h-4 fill-white" />
                  <span>Hoàn tất</span>
                </>
              ) : (
                <>
                  <span>Tiếp tục</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </footer>
        )}
      </div>

      {/* PRONUNCIATION RETRY BOTTOM SHEET */}
      {activeDrill && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">{activeDrill.word}</h3>
              <button
                type="button"
                onClick={() => {
                  stopDrillMic();
                  setActiveDrill(null);
                }}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-cardMuted p-4 space-y-1.5">
              <p className="text-sm font-bold text-ink leading-relaxed">"{activeDrill.sentence}"</p>
              <p className="text-xs text-inkMuted">{activeDrill.explanation}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => speakText(activeDrill.sentence, 0.85)}
                className="min-h-[44px] rounded-2xl bg-brand-soft text-brand text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                <span>Nghe Gia sư</span>
              </button>
              <button
                type="button"
                onClick={() => drillSpokenText && speakText(drillSpokenText, 1.0)}
                disabled={!drillSpokenText}
                className="min-h-[44px] rounded-2xl bg-cardMuted border border-line disabled:opacity-45 text-ink text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                <span>Bạn vừa đọc</span>
              </button>
            </div>

            {drillSpokenText && (
              <p className="text-xs text-center text-inkMuted italic">
                Bạn đọc: "{drillSpokenText}"
              </p>
            )}

            {drillPassed ? (
              <div className="rounded-2xl bg-mint-soft border border-mint/30 py-3.5 text-center text-emerald-700 dark:text-emerald-300 text-sm font-extrabold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-mint" />
                <span>Bạn làm được rồi! ✓</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={isListeningDrill ? stopDrillMic : startDrillMic}
                className={`w-full min-h-[50px] rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition ${
                  isListeningDrill
                    ? 'bg-coral text-white'
                    : 'bg-brand text-white shadow-brand-soft'
                }`}
              >
                {isListeningDrill ? <Square className="w-4 h-4 fill-white" /> : <Mic className="w-4 h-4" />}
                <span>{isListeningDrill ? 'Đang nghe... (Chạm để dừng)' : 'Bấm Mic để đọc lại'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
