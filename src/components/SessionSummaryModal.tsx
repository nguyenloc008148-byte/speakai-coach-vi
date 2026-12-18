import React, { useMemo, useRef, useState } from 'react';
import {
  CoachRole,
  SessionStats,
  SessionReport,
  ReportStatus,
  TranscriptEntry,
  FeedbackLog,
  VocabCard,
} from '../types';
import {
  Award,
  Clock,
  AlertCircle,
  X,
  Loader2,
  ThumbsUp,
  TrendingUp,
  Gauge,
  CheckCircle2,
  Sparkles,
  Copy,
  Check,
  Download,
  BarChart3,
  MessageSquare,
  Mic,
  Square,
  Volume2,
  Briefcase,
  BookmarkPlus,
  RotateCcw,
} from 'lucide-react';
import { useT, useLang } from '../i18n/store';
import { computeSessionAnalytics, SkillMetric } from '../utils/session-analytics';
import { evaluateShadowing, ShadowingEvaluation } from '../utils/shadowing';
import { speakText } from '../utils/exporters';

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
}

type ViewTab = 'all' | 'charts' | 'skills' | 'details';

const COLOR_STYLES: Record<
  SkillMetric['color'],
  { bar: string; badge: string; border: string; text: string }
> = {
  indigo: {
    bar: 'from-indigo-500 to-blue-400',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    border: 'border-indigo-500/25',
    text: 'text-indigo-300',
  },
  emerald: {
    bar: 'from-emerald-500 to-teal-400',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    border: 'border-emerald-500/25',
    text: 'text-emerald-300',
  },
  amber: {
    bar: 'from-amber-500 to-yellow-400',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    border: 'border-amber-500/25',
    text: 'text-amber-300',
  },
  cyan: {
    bar: 'from-cyan-500 to-sky-400',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    border: 'border-cyan-500/25',
    text: 'text-cyan-300',
  },
  rose: {
    bar: 'from-rose-500 to-pink-400',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    border: 'border-rose-500/25',
    text: 'text-rose-300',
  },
};

function RadarChartSvg({ axes, isVi }: { axes: SkillMetric[]; isVi: boolean }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 76;
  const count = axes.length;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const ringLevels = [0.33, 0.66, 1];
  const targetRatio = 80 / 100;

  const userPolygon = axes
    .map((a, i) => {
      const p = pointAt(i, Math.max(0.12, Math.min(1, a.score / 100)));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const targetPolygon = axes
    .map((_, i) => {
      const p = pointAt(i, targetRatio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[260px] h-auto overflow-visible select-none"
        role="img"
        aria-label="Speaking Skills Radar Chart"
      >
        <defs>
          <linearGradient id="radarFillGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.42" />
          </linearGradient>
        </defs>

        {ringLevels.map((lvl, rIdx) => {
          const pts = axes
            .map((_, i) => {
              const p = pointAt(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={rIdx}
              points={pts}
              fill="none"
              stroke="#334155"
              strokeWidth={lvl === 1 ? '1.2' : '0.8'}
              strokeDasharray={lvl < 1 ? '2 2' : undefined}
            />
          );
        })}

        {axes.map((_, i) => {
          const end = pointAt(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="#334155"
              strokeWidth="0.8"
            />
          );
        })}

        <polygon
          points={targetPolygon}
          fill="none"
          stroke="#10b981"
          strokeWidth="1.2"
          strokeDasharray="4 3"
          opacity="0.65"
        />

        <polygon
          points={userPolygon}
          fill="url(#radarFillGrad)"
          stroke="#818cf8"
          strokeWidth="2.2"
        />

        {axes.map((a, i) => {
          const p = pointAt(i, Math.max(0.12, Math.min(1, a.score / 100)));
          const labelPt = pointAt(i, 1.3);
          return (
            <g key={a.id}>
              <circle cx={p.x} cy={p.y} r="3.8" fill="#34d399" stroke="#0f172a" strokeWidth="1.5" />
              <text
                x={labelPt.x}
                y={labelPt.y - 4}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-200 text-[9.5px] font-semibold"
              >
                {isVi ? a.shortVi : a.shortEn}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 8}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-indigo-300 text-[9px] font-bold"
              >
                {a.score}%
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center gap-4 text-[11px] text-slate-400 mt-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400/70 border border-indigo-400 inline-block" />
          {isVi ? 'Kết quả của bạn' : 'Your Performance'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-400 inline-block" />
          {isVi ? 'Mục tiêu (80%)' : 'Target (80%)'}
        </span>
      </div>
    </div>
  );
}

function WpmGaugeSvg({
  wpm,
  paceRating,
  isVi,
}: {
  wpm: number;
  paceRating: 'slow' | 'moderate' | 'ideal' | 'fast';
  isVi: boolean;
}) {
  const clamped = Math.max(0, Math.min(200, wpm));
  const angleDeg = -90 + (clamped / 200) * 180;
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = 100;
  const cy = 92;
  const r = 68;
  const needleX = cx + Math.cos(angleRad) * (r - 10);
  const needleY = cy + Math.sin(angleRad) * (r - 10);

  const paceBadge = {
    slow: {
      labelVi: 'Hơi chậm (<85 WPM)',
      labelEn: 'Slow Pace (<85 WPM)',
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    moderate: {
      labelVi: 'Vừa phải & rõ (85–110 WPM)',
      labelEn: 'Moderate Pace (85–110 WPM)',
      cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    },
    ideal: {
      labelVi: 'Tốc độ lý tưởng ⭐ (110–155 WPM)',
      labelEn: 'Ideal Native Pace ⭐ (110–155 WPM)',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    fast: {
      labelVi: 'Hơi nhanh (>160 WPM)',
      labelEn: 'Fast Pace (>160 WPM)',
      cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    },
  }[paceRating];

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 200 112"
        className="w-full max-w-[205px] h-auto select-none"
        role="img"
        aria-label="Speaking Speed WPM Gauge"
      >
        <path d="M 32 92 A 68 68 0 0 1 168 92" fill="none" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
        <path d="M 32 92 A 68 68 0 0 1 78 28" fill="none" stroke="#f59e0b" strokeWidth="10" strokeLinecap="round" opacity="0.55" />
        <path d="M 88 25 A 68 68 0 0 1 153 50" fill="none" stroke="#10b981" strokeWidth="10" opacity="0.75" />
        <path d="M 155 53 A 68 68 0 0 1 168 92" fill="none" stroke="#8b5cf6" strokeWidth="10" strokeLinecap="round" opacity="0.6" />

        <text x="20" y="106" className="fill-slate-500 text-[8px] font-mono">0</text>
        <text x="93" y="14" className="fill-slate-400 text-[8px] font-mono">100</text>
        <text x="148" y="38" className="fill-emerald-400 text-[8px] font-mono">140</text>
        <text x="170" y="106" className="fill-slate-500 text-[8px] font-mono">200</text>

        <line x1={cx} y1={cy} x2={needleX} y2={needleY} stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="5" fill="#6366f1" stroke="#f8fafc" strokeWidth="1.5" />

        <text x={cx} y={cy - 16} textAnchor="middle" className="fill-white text-[18px] font-extrabold font-mono">
          {wpm}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="fill-slate-400 text-[8.5px] font-semibold uppercase tracking-wider">
          {isVi ? 'Từ / Phút (WPM)' : 'Words / Min (WPM)'}
        </text>
      </svg>

      <span className={`mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${paceBadge.cls}`}>
        {isVi ? paceBadge.labelVi : paceBadge.labelEn}
      </span>
    </div>
  );
}

interface RetryResult {
  spoken: string;
  eval: ShadowingEvaluation;
}

export const SessionSummaryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  role = 'job_interview',
  stats,
  report,
  reportStatus,
  transcript = [],
  feedbackLogs = [],
  vocabCards = [],
  onSaveFlashcard,
}) => {
  const t = useT();
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [copiedReport, setCopiedReport] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryResults, setRetryResults] = useState<Record<string, RetryResult>>({});
  const srRef = useRef<any>(null);

  const analytics = useMemo(
    () => computeSessionAnalytics(stats, report, transcript, feedbackLogs, vocabCards),
    [stats, report, transcript, feedbackLogs, vocabCards],
  );

  if (!isOpen) return null;

  const minutes = Math.floor(stats.durationSeconds / 60);
  const seconds = stats.durationSeconds % 60;
  const realCorrections = feedbackLogs.filter((f) => f.userSpoke && f.userSpoke.trim().length > 0);
  const interviewEval = report?.interviewEvaluation;

  const roleTag =
    role === 'job_interview' ? 'interview' : role === 'workplace_comm' ? 'workplace' : 'speaking';

  const handleToggleRetry = (item: FeedbackLog) => {
    if (retryingId === item.id) {
      try {
        srRef.current?.stop();
      } catch {
        // ignore
      }
      setRetryingId(null);
      return;
    }

    const SR =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SR) {
      speakText(item.betterAlternative, 0.9);
      return;
    }

    try {
      srRef.current?.stop();
    } catch {
      // ignore
    }

    const sr = new SR();
    sr.lang = 'en-US';
    sr.interimResults = true;
    sr.continuous = false;
    let finalSpoken = '';

    sr.onresult = (ev: any) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0].transcript + ' ';
      }
      finalSpoken = combined.trim();
      if (finalSpoken) {
        setRetryResults((prev) => ({
          ...prev,
          [item.id]: {
            spoken: finalSpoken,
            eval: evaluateShadowing(item.betterAlternative, finalSpoken),
          },
        }));
      }
    };
    sr.onerror = () => setRetryingId(null);
    sr.onend = () => setRetryingId(null);

    srRef.current = sr;
    setRetryingId(item.id);
    sr.start();
  };

  const handleSaveCorrectionCard = (item: FeedbackLog) => {
    if (!onSaveFlashcard) return;
    onSaveFlashcard({
      word: item.betterAlternative,
      definition: item.explanation || (isVi ? 'Cách diễn đạt tự nhiên hơn' : 'Natural phrasing upgrade'),
      contextSentence: `Original: "${item.userSpoke}" → Better: "${item.betterAlternative}"`,
      tags: [roleTag],
      sourceQuestion: item.sourceQuestion,
    });
    setSavedIds((prev) => ({ ...prev, [item.id]: true }));
  };

  const buildMarkdownReport = () => {
    const lines: string[] = [
      `# 📊 Báo cáo sau buổi luyện nói (SpeakAI Coach)`,
      `- **Ước lượng IELTS Band (tham khảo):** ${analytics.overallBand.toFixed(1)} / 9.0 (CEFR ${analytics.cefrLevel})`,
      `- **Thời lượng:** ${minutes}m ${seconds}s`,
      `- **Tốc độ nói (WPM):** ${analytics.wpm} từ/phút`,
      `- **Từ đệm (Fillers):** ${analytics.fillerCount}${analytics.topFillers.length ? ` (${analytics.topFillers.join(', ')})` : ''}`,
      `- **Độ chính xác:** ${analytics.errorBreakdown.accuracyPct}%`,
      '',
      `## 🎯 Điểm 6 kỹ năng chính`,
      ...analytics.radarSkills.map(
        (s) => `- **${s.labelVi}:** ${s.score}/100 (Band ${s.band.toFixed(1)}) — ${isVi ? s.detailVi : s.detailEn}`,
      ),
      '',
    ];

    if (interviewEval) {
      lines.push(`## 💼 Đánh giá Phỏng vấn`);
      lines.push(`- **Bám sát câu hỏi:** ${interviewEval.relevanceScore}% — ${interviewEval.relevanceComment}`);
      lines.push(`- **Cấu trúc STAR:** ${interviewEval.starScore}% — ${interviewEval.starComment}`);
      if (interviewEval.sampleAnswerNatural) {
        lines.push(`- **Mẫu trả lời tự nhiên:** ${interviewEval.sampleAnswerNatural}`);
      }
      if (interviewEval.sampleAnswerAdvanced) {
        lines.push(`- **Mẫu trả lời nâng cao:** ${interviewEval.sampleAnswerAdvanced}`);
      }
      lines.push('');
    }

    if (realCorrections.length > 0) {
      lines.push(`## 🛠️ So sánh câu gốc vs câu tự nhiên (${realCorrections.length})`);
      for (const c of realCorrections) {
        lines.push(`- ❌ "${c.userSpoke}" → ✅ "${c.betterAlternative}" (${c.explanation})`);
      }
      lines.push('');
    }

    return lines.join('\n');
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownReport());
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadReport = () => {
    const md = buildMarkdownReport();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SpeakAI-Report-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const weakestSkills = [...analytics.radarSkills].sort((a, b) => a.score - b.score).slice(0, 2);
  const strongestSkills = [...analytics.radarSkills].sort((a, b) => b.score - a.score).slice(0, 2);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4">
      <div className="bg-surface border border-slate-800 rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-4xl shadow-2xl relative max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-br from-indigo-500/25 to-emerald-500/20 border border-indigo-500/30 text-indigo-300 rounded-2xl flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-extrabold text-white">{t('summary.title')}</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-indigo-500/20 to-emerald-500/20 border border-indigo-500/40 text-emerald-300">
                  CEFR {analytics.cefrLevel}
                </span>
                {reportStatus === 'loading' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {t('summary.analyzing')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{t('summary.subtitle')}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-white transition shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 py-4 pr-1 space-y-4">
          {/* Disclaimer Banner */}
          <div className="bg-indigo-950/35 border border-indigo-500/25 rounded-xl px-3 py-2 text-xs text-indigo-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{t('summary.disclaimer')}</span>
          </div>

          {/* Top KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div className="col-span-2 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 border border-indigo-500/30 rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 font-semibold block">{t('summary.band')}</span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-emerald-400">
                    {analytics.overallBand.toFixed(1)}
                  </span>
                  <span className="text-xs text-slate-500 font-mono">/ 9.0</span>
                </div>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  {reportStatus === 'ready' ? t('summary.aiEvaluated') : t('summary.heuristic')}
                </span>
              </div>
              <div className="text-center bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2">
                <div className="text-[10px] text-slate-400">{isVi ? 'Điểm tổng' : 'Score'}</div>
                <div className="text-lg font-extrabold text-emerald-400 font-mono">
                  {analytics.overallScore100}
                  <span className="text-[10px] text-slate-500">/100</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/70 p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs">{t('summary.duration')}</span>
                <Clock className="w-3.5 h-3.5 text-indigo-400" />
              </div>
              <div className="text-base font-bold text-slate-100 font-mono mt-1">
                {minutes}m {seconds}s
              </div>
              <div className="text-[11px] text-slate-500">
                {isVi ? `${analytics.userTurns} lượt nói` : `${analytics.userTurns} turns`}
              </div>
            </div>

            <div className="bg-slate-900/70 p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs">{isVi ? 'Tốc độ WPM' : 'WPM Pace'}</span>
                <Gauge className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <div className="text-base font-bold text-cyan-300 font-mono mt-1">
                {analytics.wpm} <span className="text-[10px] font-normal text-slate-400">WPM</span>
              </div>
              <div className="text-[11px] text-slate-500">{isVi ? 'Chuẩn: 110–150' : 'Target: 110–150'}</div>
            </div>

            <div className="bg-slate-900/70 p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs">{isVi ? 'Bộ đếm từ đệm' : 'Filler Counter'}</span>
                <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="text-base font-bold text-amber-300 font-mono mt-1">
                {analytics.fillerCount}
              </div>
              <div className="text-[11px] text-slate-500 truncate" title={analytics.topFillers.join(', ')}>
                {analytics.topFillers.length > 0
                  ? analytics.topFillers.slice(0, 2).join(', ')
                  : isVi
                  ? 'Rất tốt! Không lặp từ đệm'
                  : 'Clean — no fillers'}
              </div>
            </div>

            <div className="bg-slate-900/70 p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs">{isVi ? 'Độ chính xác' : 'Accuracy'}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-base font-bold text-emerald-300 font-mono mt-1">
                {analytics.errorBreakdown.accuracyPct}%
              </div>
              <div className="text-[11px] text-slate-500">
                {isVi ? `${stats.correctionsCount} câu cần chỉnh` : `${stats.correctionsCount} notes`}
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-slate-800/70">
            {(
              [
                { id: 'all', labelVi: '📊 Toàn bộ', labelEn: '📊 Full Report' },
                { id: 'charts', labelVi: '🕸️ Radar & WPM', labelEn: '🕸️ Radar & WPM' },
                { id: 'skills', labelVi: '🎯 6 Kỹ năng', labelEn: '🎯 Skills' },
                {
                  id: 'details',
                  labelVi: `🛠️ Sửa lỗi & Luyện lại (${realCorrections.length})`,
                  labelEn: `🛠️ Corrections & Retry (${realCorrections.length})`,
                },
              ] as { id: ViewTab; labelVi: string; labelEn: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition border ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                    : 'bg-slate-900/70 text-slate-400 hover:text-slate-200 border-slate-800'
                }`}
              >
                {isVi ? tab.labelVi : tab.labelEn}
              </button>
            ))}
          </div>

          {/* INTERVIEW EVALUATION SECTION (when in Job Interview mode) */}
          {interviewEval && (activeTab === 'all' || activeTab === 'details') && (
            <div className="bg-gradient-to-br from-indigo-950/45 via-slate-900/90 to-emerald-950/25 border border-indigo-500/40 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {isVi ? 'Đánh giá Phỏng vấn (STAR & Chuyên môn)' : 'Interview Evaluation (STAR & Domain Fit)'}
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-300">
                      {isVi ? 'Mức độ bám sát câu hỏi' : 'Question Relevance'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-emerald-300">
                      {interviewEval.relevanceScore}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{interviewEval.relevanceComment}</p>
                </div>

                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-cyan-300">
                      {isVi ? 'Độ đủ cấu trúc STAR' : 'STAR Structure Completeness'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-cyan-300">
                      {interviewEval.starScore}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{interviewEval.starComment}</p>
                </div>
              </div>

              {/* Domain vocab good vs missing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-emerald-950/25 border border-emerald-500/25 rounded-xl p-3">
                  <div className="font-bold text-emerald-300 mb-1.5">
                    {isVi ? '✓ Từ vựng chuyên ngành dùng tốt:' : '✓ Strong Domain Terms Used:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(interviewEval.domainVocabGood.length > 0
                      ? interviewEval.domainVocabGood
                      : ['collaborate', 'deliverable']
                    ).map((w, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 font-mono"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-amber-950/25 border border-amber-500/25 rounded-xl p-3">
                  <div className="font-bold text-amber-300 mb-1.5">
                    {isVi ? '+ Từ vựng nên bổ sung lần sau:' : '+ Domain Terms to Add Next Time:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(interviewEval.domainVocabMissing.length > 0
                      ? interviewEval.domainVocabMissing
                      : ['measurable impact', 'take ownership']
                    ).map((w, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => speakText(w, 0.9)}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 font-mono transition"
                      >
                        🔊 {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2 Sample Answers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {interviewEval.sampleAnswerNatural && (
                  <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-300">
                        {isVi ? '💬 Bản mẫu 1 — Dễ nói tự nhiên' : '💬 Sample 1 — Natural & Easy to Speak'}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(interviewEval.sampleAnswerNatural, 0.92)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {isVi ? 'Nghe' : 'Listen'}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed" dir="ltr">
                      {interviewEval.sampleAnswerNatural}
                    </p>
                  </div>
                )}

                {interviewEval.sampleAnswerAdvanced && (
                  <div className="bg-slate-950/85 border border-indigo-500/30 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-300">
                        {isVi ? '🚀 Bản mẫu 2 — Chuyên nghiệp nâng cao' : '🚀 Sample 2 — Executive / Advanced'}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(interviewEval.sampleAnswerAdvanced, 0.95)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {isVi ? 'Nghe' : 'Listen'}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed" dir="ltr">
                      {interviewEval.sampleAnswerAdvanced}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CHARTS SECTION */}
          {(activeTab === 'all' || activeTab === 'charts') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    {isVi ? 'Biểu đồ Radar 6 kỹ năng' : '6-Skill Speaking Radar'}
                  </h3>
                  <span className="text-[11px] text-slate-400">0–100%</span>
                </div>
                <RadarChartSvg axes={analytics.radarSkills} isVi={isVi} />
              </div>

              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-cyan-400" />
                      {isVi ? 'Đồng hồ tốc độ nói (WPM)' : 'Speaking Speed (WPM)'}
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      {isVi ? `TB ${analytics.avgWordsPerTurn} từ/lượt` : `Avg ${analytics.avgWordsPerTurn} w/turn`}
                    </span>
                  </div>
                  <WpmGaugeSvg wpm={analytics.wpm} paceRating={analytics.paceStatus} isVi={isVi} />
                </div>

                <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-indigo-300 font-semibold flex items-center gap-1">
                      <Mic className="w-3.5 h-3.5" />
                      {isVi ? `Bạn nói: ${analytics.userSharePct}%` : `You: ${analytics.userSharePct}%`}
                    </span>
                    <span className="text-emerald-300 font-semibold flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {isVi ? `Gia sư AI: ${100 - analytics.userSharePct}%` : `AI Coach: ${100 - analytics.userSharePct}%`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-blue-400"
                      style={{ width: `${analytics.userSharePct}%` }}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500/70 to-teal-500/70"
                      style={{ width: `${100 - analytics.userSharePct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6-SKILL BREAKDOWN */}
          {(activeTab === 'all' || activeTab === 'skills') && (
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-indigo-400" />
                {isVi
                  ? 'Chi tiết 6 kỹ năng (Phát âm, Độ trôi chảy, Ngữ pháp, Từ vựng, Tốc độ nói, Mạch lạc)'
                  : '6-Skill Detailed Breakdown'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {analytics.radarSkills.map((skill) => {
                  const style = COLOR_STYLES[skill.color];
                  return (
                    <div
                      key={skill.id}
                      className={`bg-slate-900/65 border ${style.border} rounded-2xl p-3.5`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-100">
                          {isVi ? skill.labelVi : skill.labelEn}
                        </span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-lg border font-mono ${style.badge}`}>
                          {skill.score}/100
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800/80 my-2">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${style.bar}`}
                          style={{ width: `${skill.score}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {isVi ? skill.detailVi : skill.detailEn}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CORRECTIONS WITH RETRY DRILL & SAVE TO FLASHCARD */}
          {(activeTab === 'all' || activeTab === 'details') && (
            <div className="space-y-4">
              {realCorrections.length > 0 && (
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                    {isVi
                      ? `So sánh câu gốc vs câu tự nhiên & Luyện nói lại (${realCorrections.length})`
                      : `Original vs Natural Phrasing & Retry Drill (${realCorrections.length})`}
                  </h4>
                  <div className="space-y-3">
                    {realCorrections.map((item) => {
                      const isRecordingThis = retryingId === item.id;
                      const retry = retryResults[item.id];
                      const isSaved = !!savedIds[item.id];
                      return (
                        <div
                          key={item.id}
                          className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 text-xs sm:text-sm space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {item.type}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => speakText(item.betterAlternative, 0.9)}
                                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-xs transition"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                                {isVi ? 'Nghe mẫu' : 'Listen'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRetry(item)}
                                className={`min-h-[36px] px-2.5 py-1 rounded-lg flex items-center gap-1 text-xs font-semibold transition ${
                                  isRecordingThis
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40'
                                }`}
                              >
                                {isRecordingThis ? (
                                  <>
                                    <Square className="w-3 h-3" />
                                    {t('summary.retryRecording')}
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {t('summary.retrySentence')}
                                  </>
                                )}
                              </button>
                              {onSaveFlashcard && (
                                <button
                                  type="button"
                                  disabled={isSaved}
                                  onClick={() => handleSaveCorrectionCard(item)}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 disabled:opacity-60 text-indigo-200 border border-indigo-500/35 flex items-center gap-1 text-xs font-semibold transition"
                                >
                                  {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                                  <span>{isSaved ? t('summary.savedFlashcard') : `${t('summary.saveFlashcard')} (#${roleTag})`}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="text-rose-300/90 line-through font-mono text-xs" dir="ltr">
                            ❌ {t('feedback.youSaid')}: {item.userSpoke}
                          </div>
                          <div className="text-emerald-300 font-semibold font-mono text-xs sm:text-sm" dir="ltr">
                            ✅ {item.betterAlternative}
                          </div>
                          {item.explanation && (
                            <div className="text-slate-300 text-xs pt-0.5">
                              💡 {item.explanation}
                            </div>
                          )}

                          {retry && (
                            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap text-xs">
                              <span className="text-slate-300" dir="ltr">
                                {isVi ? 'Bạn vừa nói lại:' : 'Your retry:'} <em>&ldquo;{retry.spoken}&rdquo;</em>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold border ${
                                  retry.eval.accuracyPct >= 80
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                }`}
                              >
                                {isVi ? `Độ khớp: ${retry.eval.accuracyPct}%` : `Match: ${retry.eval.accuracyPct}%`}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Strengths & Action Plan */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-emerald-500/5 border border-emerald-500/25 rounded-2xl p-4">
                  <h4 className="text-xs sm:text-sm font-bold text-emerald-300 flex items-center gap-1.5 mb-2">
                    <ThumbsUp className="w-4 h-4" />
                    {t('summary.strengths')}
                  </h4>
                  <ul className="space-y-1.5">
                    {strongestSkills.map((sk) => (
                      <li key={sk.id} className="text-xs text-slate-300 leading-relaxed">
                        • <strong className="text-emerald-300">{isVi ? sk.labelVi : sk.labelEn}</strong> ({sk.score}/100):{' '}
                        {isVi ? sk.detailVi : sk.detailEn}
                      </li>
                    ))}
                    {(isVi ? analytics.strengthsVi : analytics.strengthsEn).map((s, i) => (
                      <li key={i} className="text-xs text-slate-300 leading-relaxed">
                        • {s}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-amber-500/5 border border-amber-500/25 rounded-2xl p-4">
                  <h4 className="text-xs sm:text-sm font-bold text-amber-300 flex items-center gap-1.5 mb-2">
                    <TrendingUp className="w-4 h-4" />
                    {t('summary.focus')}
                  </h4>
                  <ul className="space-y-1.5">
                    {weakestSkills.map((sk) => (
                      <li key={sk.id} className="text-xs text-slate-300 leading-relaxed">
                        • <strong className="text-amber-300">{isVi ? sk.labelVi : sk.labelEn}</strong> ({sk.score}/100):{' '}
                        {isVi ? sk.detailVi : sk.detailEn}
                      </li>
                    ))}
                    {(isVi ? analytics.actionPlanVi : analytics.actionPlanEn).map((s, i) => (
                      <li key={i} className="text-xs text-slate-300 leading-relaxed">
                        • {s}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800 shrink-0 pb-[env(safe-area-inset-bottom)]">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyReport}
              className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              {copiedReport ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  {isVi ? 'Đã chép!' : 'Copied!'}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-indigo-400" />
                  {isVi ? 'Chép báo cáo' : 'Copy'}
                </>
              )}
            </button>
            <button
              onClick={handleDownloadReport}
              className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              {isVi ? 'Tải .md' : 'Download'}
            </button>
          </div>

          <button
            onClick={onClose}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-lg shadow-indigo-600/25 transition"
          >
            {isVi ? 'Đóng & Quay lại' : t('settings.done')}
          </button>
        </div>
      </div>
    </div>
  );
};
