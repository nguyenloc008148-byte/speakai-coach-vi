import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CefrLevel, PlacementReport, Provider } from '../types';
import {
  evaluatePlacementResponses,
  PLACEMENT_PARTS,
  PlacementResponseItem,
} from '../services/placement-service';
import { speakText } from '../utils/exporters';
import { useLang } from '../i18n/store';
import { CountUpNumber } from './FluentlyEffects';
import {
  X,
  Mic,
  Square,
  Volume2,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  CalendarDays,
  Clock,
  Info,
  PhoneCall,
  RotateCcw,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSkipForLater?: () => void;
  provider: Provider | null;
  isReassessment?: boolean;
  existingReport?: PlacementReport | null;
  tutorName?: string;
  onComplete: (report: PlacementReport) => void;
  onOpenRoadmapCreator: (report: PlacementReport) => void;
  onRecordActiveSeconds?: (seconds: number) => void;
}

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

const EVAL_STEPS_VI = [
  'Phát âm & độ rõ âm đuôi',
  'Độ trôi chảy & nhịp nói (WPM)',
  'Ngữ pháp & cấu trúc câu',
  'Phân bổ vốn từ vựng A1 → C2',
  'Mật độ từ đệm (um, uh, like)',
];

const EVAL_STEPS_EN = [
  'Pronunciation & ending sounds',
  'Fluency & speaking pace (WPM)',
  'Grammar & sentence structure',
  'Vocabulary distribution A1 → C2',
  'Filler word density (um, uh, like)',
];

const CEFR_BAR_COLORS: Record<CefrLevel, string> = {
  A1: 'bg-slate-400',
  A2: 'bg-sky-400',
  B1: 'bg-brand',
  B2: 'bg-mint',
  C1: 'bg-sun',
  C2: 'bg-streak',
};

export const PlacementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSkipForLater,
  provider,
  isReassessment = false,
  existingReport,
  tutorName = 'Chloe',
  onComplete,
  onOpenRoadmapCreator,
  onRecordActiveSeconds,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const [step, setStep] = useState<'intro' | 'part' | 'evaluating' | 'report'>('intro');
  const [partIdx, setPartIdx] = useState(0);
  const [transcripts, setTranscripts] = useState<Record<string, string>>({});
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [evalTickIndex, setEvalTickIndex] = useState(0);
  const [resultReport, setResultReport] = useState<PlacementReport | null>(null);
  const [retryingIdx, setRetryingIdx] = useState<number | null>(null);

  const srRef = useRef<SimpleSR | null>(null);
  const timerRef = useRef<number | null>(null);
  const baseTextRef = useRef<string>('');

  useEffect(() => {
    if (isOpen) {
      setStep(existingReport && !isReassessment ? 'report' : 'intro');
      setResultReport(existingReport && !isReassessment ? existingReport : null);
      setPartIdx(0);
      setTranscripts({});
      setDurations({});
      setElapsedSec(0);
      setEvalTickIndex(0);
      setIsRecording(false);
      setRetryingIdx(null);
    }
    return () => {
      srRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen, existingReport, isReassessment]);

  if (!isOpen) return null;

  const currentPart = PLACEMENT_PARTS[partIdx];
  const totalSpokenSeconds = Object.values(durations).reduce((s, d) => s + d, 0) + (isRecording ? elapsedSec : 0);

  const stopRecording = () => {
    srRef.current?.stop();
    srRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (elapsedSec > 0 && onRecordActiveSeconds) {
      onRecordActiveSeconds(elapsedSec);
    }
    setIsRecording(false);
  };

  const startRecording = () => {
    const Ctor = getSRCtor();
    if (!Ctor) return;
    stopRecording();
    const partId = currentPart.id;
    baseTextRef.current = (transcripts[partId] || '').trim();
    const sr = new Ctor();
    sr.lang = 'en-US';
    sr.interimResults = true;
    sr.continuous = true;
    sr.onresult = (ev) => {
      let chunk = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        chunk += `${ev.results[i][0].transcript} `;
      }
      const combined = `${baseTextRef.current} ${chunk.trim()}`.trim();
      setTranscripts((prev) => ({ ...prev, [partId]: combined }));
    };
    sr.onerror = () => stopRecording();
    sr.onend = () => setIsRecording(false);

    try {
      sr.start();
      srRef.current = sr;
      setIsRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
        setDurations((prev) => ({ ...prev, [partId]: (prev[partId] || 0) + 1 }));
      }, 1000);
    } catch {
      setIsRecording(false);
    }
  };

  const handleNextPart = async () => {
    stopRecording();
    if (partIdx < PLACEMENT_PARTS.length - 1) {
      setPartIdx((i) => i + 1);
      setElapsedSec(0);
      return;
    }

    setStep('evaluating');
    setEvalTickIndex(0);

    // Animated step-by-step checkmarks
    const interval = window.setInterval(() => {
      setEvalTickIndex((prev) => Math.min(5, prev + 1));
    }, 380);

    const items: PlacementResponseItem[] = PLACEMENT_PARTS.map((p) => ({
      partId: p.id,
      transcript: (transcripts[p.id] || '').trim(),
      durationSec: Math.max(10, durations[p.id] || 15),
    }));

    const report = await evaluatePlacementResponses(items, provider, isReassessment);
    setTimeout(() => {
      clearInterval(interval);
      setEvalTickIndex(5);
      setResultReport(report);
      onComplete(report);
      setStep('report');
    }, 1600);
  };

  const hasSpeechRec = Boolean(getSRCtor());
  const vocabDist = resultReport?.vocabDistribution || { A1: 8, A2: 12, B1: 10, B2: 6, C1: 3, C2: 1 };
  const maxVocabCount = Math.max(1, ...Object.values(vocabDist));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-2xl bg-card border border-line rounded-3xl shadow-fluently-lg overflow-hidden my-auto max-h-[92dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-ink">
                {isReassessment
                  ? isVi
                    ? 'Đánh giá lại trình độ (Re-assessment)'
                    : 'Progress Re-assessment'
                  : isVi
                  ? `Cuộc gọi Đánh giá đầu vào cùng ${tutorName}`
                  : `Level Assessment Call with ${tutorName}`}
              </h2>
              <p className="text-[11px] text-inkMuted">
                {isVi ? 'Ước lượng CEFR A1–C1 & 5 chỉ số nói thực tế (~4 phút)' : 'CEFR A1–C1 estimate & 5 live speaking metrics (~4 min)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopRecording();
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-cardMuted hover:bg-line/70 flex items-center justify-center text-inkMuted hover:text-ink transition"
            aria-label="Close assessment"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {step === 'intro' && (
            <div className="space-y-5 text-center">
              <div className="fluently-call-bg rounded-3xl p-6 border border-brand/15 space-y-3">
                <div className="w-20 h-20 mx-auto rounded-full flex items-center justify-center text-white font-extrabold text-2xl shadow-brand-soft"
                  style={{ background: 'radial-gradient(circle at 30% 30%, #06B6D4 0%, #0066FF 60%, #818CF8 100%)' }}
                >
                  {tutorName.slice(0, 1)}
                </div>
                <h3 className="text-xl font-extrabold text-ink">
                  {isVi ? `Chào bạn! Mình là ${tutorName} 👋` : `Hi there! I'm ${tutorName} 👋`}
                </h3>
                <p className="text-sm text-inkBody max-w-md mx-auto leading-relaxed">
                  {isVi
                    ? 'Chúng ta sẽ trò chuyện nhanh qua 4 chặng (~4 phút) để đo Phát âm, Từ vựng, Ngữ pháp, Độ trôi chảy và Từ đệm. Yêu cầu nói tối thiểu 30 giây để AI chấm chính xác.'
                    : "Let's have a quick 4-part voice call (~4 min) to measure Pronunciation, Vocabulary, Grammar, Fluency & Fillers."}
                </p>

                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  {(isVi
                    ? ['Phát âm', 'Từ vựng', 'Ngữ pháp', 'Độ trôi chảy', 'Từ đệm']
                    : ['Pronunciation', 'Vocabulary', 'Grammar', 'Fluency', 'Fillers']
                  ).map((metric) => (
                    <span
                      key={metric}
                      className="px-3 py-1 rounded-full bg-card border border-line text-xs font-bold text-inkBody"
                    >
                      ✓ {metric}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-left">
                {PLACEMENT_PARTS.map((p, idx) => (
                  <div key={p.id} className="p-3 rounded-2xl bg-cardMuted border border-line">
                    <div className="text-[11px] font-extrabold text-brand">
                      {isVi ? `Chặng ${idx + 1}` : `Part ${idx + 1}`}
                    </div>
                    <div className="text-xs font-bold text-ink mt-0.5">{isVi ? p.titleVi : p.titleEn}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('part')}
                  className="fluently-btn-primary w-full sm:w-auto px-7 py-3.5 text-sm"
                >
                  <PhoneCall className="w-4 h-4" />
                  {isVi ? 'Bắt đầu cuộc gọi đánh giá' : 'Start Assessment Call'}
                </button>
                {onSkipForLater && (
                  <button
                    type="button"
                    onClick={() => {
                      onSkipForLater();
                      onClose();
                    }}
                    className="fluently-btn-secondary w-full sm:w-auto px-5 py-3 text-xs text-inkMuted"
                  >
                    {isVi ? 'Bỏ qua để làm sau' : 'Skip for later'}
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 'part' && currentPart && (
            <div className="space-y-4">
              {/* Call Top Metrics Bar */}
              <div className="fluently-call-bg rounded-3xl p-4 border border-brand/15 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-brand text-white text-xs font-extrabold">
                    {isVi ? `Chặng ${partIdx + 1} / ${PLACEMENT_PARTS.length}` : `Part ${partIdx + 1} / ${PLACEMENT_PARTS.length}`}
                  </span>
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-line text-xs font-bold text-ink tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-brand" />
                    <span>
                      {isVi ? 'Đã nói:' : 'Spoken:'} {totalSpokenSeconds}s
                    </span>
                    {totalSpokenSeconds < 30 && (
                      <span className="text-[10px] text-streak font-bold">({isVi ? 'tối thiểu 30s' : 'min 30s'})</span>
                    )}
                  </div>
                </div>

                {/* Live 5 metrics indicator */}
                <div className="flex flex-wrap gap-1.5">
                  {(isVi
                    ? ['Phát âm', 'Từ vựng', 'Ngữ pháp', 'Độ trôi chảy', 'Từ đệm']
                    : ['Pronunciation', 'Vocabulary', 'Grammar', 'Fluency', 'Fillers']
                  ).map((m) => (
                    <span
                      key={m}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                        isRecording
                          ? 'bg-mint-soft border-mint/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-card border-line text-inkMuted'
                      }`}
                    >
                      {isRecording ? '● ' : ''}
                      {m}
                    </span>
                  ))}
                </div>

                <div className="bg-card rounded-2xl p-4 border border-line space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-brand">{isVi ? currentPart.titleVi : currentPart.titleEn}</div>
                      <p className="text-sm sm:text-base font-bold text-ink mt-1">{currentPart.promptsEn[0]}</p>
                      <p className="text-xs text-inkMuted mt-1">{isVi ? currentPart.subtitleVi : currentPart.subtitleEn}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(currentPart.promptsEn[0], 0.95)}
                      className="w-10 h-10 rounded-2xl bg-brand-soft text-brand hover:bg-brand/15 flex items-center justify-center shrink-0 transition"
                      title={isVi ? 'Nghe gia sư đọc câu hỏi' : 'Listen to question'}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {currentPart.readAloudSentences && currentPart.readAloudSentences.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-line space-y-1.5">
                      {currentPart.readAloudSentences.map((s, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 bg-cardMuted rounded-xl px-3 py-2 text-xs text-ink font-medium">
                          <span>“{s}”</span>
                          <button
                            type="button"
                            onClick={() => speakText(s, 0.9)}
                            className="text-brand hover:text-brand-hover p-1 shrink-0"
                            aria-label="Listen sentence"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Big Mic Call Action */}
                <div className="flex flex-col items-center gap-2 pt-1">
                  {hasSpeechRec ? (
                    <button
                      type="button"
                      onClick={isRecording ? stopRecording : startRecording}
                      className={`min-h-[54px] px-7 py-3 rounded-full font-extrabold text-sm flex items-center gap-2 transition-all active:scale-[0.97] ${
                        isRecording
                          ? 'bg-coral text-white shadow-lg'
                          : 'bg-brand hover:bg-brand-hover text-white shadow-brand-soft'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-4 h-4 fill-current" />
                          {isVi ? `Đang thu âm (${elapsedSec}s) — Bấm dừng` : `Recording (${elapsedSec}s) — Stop`}
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          {isVi ? 'Nhấn để nói câu trả lời' : 'Tap to Speak Answer'}
                        </>
                      )}
                    </button>
                  ) : (
                    <p className="text-xs text-inkMuted">
                      {isVi
                        ? 'Trình duyệt này chưa hỗ trợ Web Speech API — bạn có thể gõ câu trả lời tiếng Anh vào ô dưới.'
                        : 'Web Speech API unavailable here — type your English response below.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Editable transcript */}
              <div>
                <label className="block text-xs font-bold text-inkMuted mb-1">
                  {isVi ? 'Nội dung bạn vừa nói (có thể chỉnh sửa hoặc gõ thêm):' : 'Your spoken transcript:'}
                </label>
                <textarea
                  rows={3}
                  value={transcripts[currentPart.id] || ''}
                  onChange={(e) => setTranscripts((prev) => ({ ...prev, [currentPart.id]: e.target.value }))}
                  placeholder={isVi ? 'Bấm nút Mic ở trên để nói bằng tiếng Anh...' : 'Tap the Mic button above to speak in English...'}
                  className="w-full rounded-2xl bg-cardMuted border border-line px-3.5 py-2.5 text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-inkMuted">
                  {isVi ? 'Mẹo: Nói tự nhiên như đang gọi điện thật.' : 'Tip: Speak naturally like a real call.'}
                </span>
                <button
                  type="button"
                  onClick={handleNextPart}
                  className="fluently-btn-primary px-6 py-3 text-sm"
                >
                  {partIdx < PLACEMENT_PARTS.length - 1
                    ? isVi
                      ? 'Sang chặng tiếp theo'
                      : 'Next Part'
                    : isVi
                    ? 'Hoàn tất & Phân tích'
                    : 'Finish & Analyze'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'evaluating' && (
            <div className="py-8 max-w-md mx-auto space-y-5">
              <div className="text-center space-y-1.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
                  <Sparkles className="w-7 h-7 animate-pulse" />
                </div>
                <h3 className="text-lg font-extrabold text-ink">
                  {isVi ? 'Đang phân tích giọng nói của bạn...' : 'Analyzing your speech...'}
                </h3>
                <p className="text-xs text-inkMuted">
                  {isVi ? 'AI đang chấm từng tiêu chí và lập Top 3 lỗi ưu tiên sửa' : 'Scoring each skill & finding your Top 3 priority fixes'}
                </p>
              </div>

              <div className="space-y-2.5">
                {(isVi ? EVAL_STEPS_VI : EVAL_STEPS_EN).map((label, idx) => {
                  const done = evalTickIndex > idx;
                  return (
                    <motion.div
                      key={label}
                      initial={{ opacity: 0.4, x: -8 }}
                      animate={{ opacity: done ? 1 : 0.55, x: 0 }}
                      className={`px-4 py-3 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-bold ${
                        done ? 'bg-mint-soft border-mint/30 text-emerald-800 dark:text-emerald-200' : 'bg-cardMuted border-line text-inkMuted'
                      }`}
                    >
                      <span>{label}</span>
                      <CheckCircle2 className={`w-4 h-4 ${done ? 'text-mint' : 'text-line'}`} />
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'report' && resultReport && (
            <div className="space-y-5">
              {/* Hero CEFR + Score */}
              <div className="fluently-call-bg rounded-3xl p-5 border border-brand/20 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-left space-y-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-card border border-line text-[11px] font-bold text-inkMuted">
                    <Info className="w-3 h-3 text-brand" />
                    {isVi ? 'Ước lượng tham khảo từ AI' : 'AI Reference Estimate'}
                  </span>
                  <div className="flex items-baseline justify-center sm:justify-start gap-2.5">
                    <span className="text-4xl font-extrabold text-brand tracking-tight">{resultReport.cefrLevel}</span>
                    <span className="text-lg font-extrabold text-ink tabular-nums">
                      <CountUpNumber value={resultReport.overallScore} suffix="/100" />
                    </span>
                  </div>
                  <p className="text-xs text-inkBody leading-relaxed max-w-md">
                    {isVi ? resultReport.summaryVi : resultReport.summaryEn}
                  </p>
                </div>

                <div className="bg-card border border-line rounded-2xl p-3.5 text-center min-w-[140px] shadow-sm">
                  <div className="text-[11px] font-bold text-inkMuted">
                    {isVi ? 'Cần cải thiện để lên cấp' : 'To reach next level'}
                  </div>
                  <div className="text-2xl font-extrabold text-streak tabular-nums mt-0.5">
                    +{resultReport.nextLevelGapPct ?? 12}%
                  </div>
                  <div className="text-[11px] font-semibold text-inkMuted mt-0.5 tabular-nums">
                    ~{resultReport.estimatedWpm} WPM
                  </div>
                </div>
              </div>

              {/* CEFR Vocabulary Distribution Chart */}
              <div className="fluently-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs sm:text-sm font-extrabold text-ink">
                    {isVi ? 'Phân bổ vốn từ vựng bạn đã dùng (A1 → C2)' : 'Vocabulary Distribution Used (A1 → C2)'}
                  </h4>
                  <span className="text-[11px] font-semibold text-inkMuted">
                    {isVi ? 'Từ đệm:' : 'Fillers:'} {resultReport.fillerWordsCount ?? 0}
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
                          <div className={`w-full rounded-t-xl ${CEFR_BAR_COLORS[lvl]}`} style={{ height: `${hPct}%` }} />
                        </div>
                        <span className="text-[11px] font-extrabold text-inkBody">{lvl}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top 3 Priority Fixes */}
              <div className="space-y-2.5">
                <h4 className="text-xs sm:text-sm font-extrabold text-ink">
                  {isVi ? 'Top 3 lỗi ưu tiên sửa ngay (chạm để nghe & nói lại)' : 'Top 3 Priority Fixes (tap to listen & retry)'}
                </h4>
                {resultReport.topWeaknesses.slice(0, 3).map((w, idx) => (
                  <div key={idx} className="fluently-card p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-coral">{w.title}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakText(w.betterVersion, 0.92)}
                          className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-[11px] font-bold flex items-center gap-1"
                        >
                          <Volume2 className="w-3 h-3" />
                          {isVi ? 'Nghe mẫu' : 'Listen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRetryingIdx(retryingIdx === idx ? null : idx)}
                          className="px-2.5 py-1 rounded-full bg-mint-soft text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {isVi ? 'Nói lại' : 'Retry'}
                        </button>
                      </div>
                    </div>
                    {w.userQuote && (
                      <p className="text-xs text-inkMuted line-through">“{w.userQuote}”</p>
                    )}
                    <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      → “{w.betterVersion}”
                    </p>
                    <p className="text-xs text-inkBody">{w.explanationVi}</p>
                    {retryingIdx === idx && (
                      <div className="mt-2 p-2.5 rounded-xl bg-mint-soft border border-mint/30 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
                        🎙️ {isVi ? 'Hãy đọc to câu xanh ở trên 2 lần để luyện cơ miệng, sau đó bấm tiếp tục!' : 'Read the green sentence aloud twice to build muscle memory!'}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* CTA to Roadmap */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenRoadmapCreator(resultReport)}
                  className="fluently-btn-primary flex-1 py-3.5 text-sm"
                >
                  <CalendarDays className="w-4 h-4" />
                  {isVi ? 'Tạo lộ trình 1–3 tháng cá nhân hóa' : 'Build Personalized 1–3 Month Roadmap'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="fluently-btn-secondary px-5 py-3 text-xs"
                >
                  {isVi ? 'Đóng' : 'Close'}
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
