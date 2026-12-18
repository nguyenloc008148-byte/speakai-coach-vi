import React, { useEffect, useRef, useState } from 'react';
import {
  ProviderSettings,
  SessionHistoryEntry,
  SpeechAnalysisEntry,
} from '../types';
import {
  analyzeAudioWithGemini,
  findGeminiCapableProvider,
  MAX_AUDIO_DURATION_SEC,
  validateAudioLimits,
} from '../services/speech-analyzer';
import { speakText } from '../utils/exporters';
import { evaluateShadowing, ShadowingEvaluation } from '../utils/shadowing';
import { useLang, useT } from '../i18n/store';
import {
  Mic,
  Square,
  Upload,
  Loader2,
  AlertTriangle,
  Volume2,
  Clock,
  History,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Gauge,
  FileAudio,
  Settings,
} from 'lucide-react';

interface Props {
  settings: ProviderSettings;
  analyses: SpeechAnalysisEntry[];
  historyEntries: SessionHistoryEntry[];
  onAnalysisComplete: (entry: SpeechAnalysisEntry) => void;
  onSelectHistoryEntry: (entry: SessionHistoryEntry) => void;
  onOpenSettings: () => void;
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

export const AnalyzerTab: React.FC<Props> = ({
  settings,
  analyses,
  historyEntries,
  onAnalysisComplete,
  onSelectHistoryEntry,
  onOpenSettings,
}) => {
  const t = useT();
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const [subTab, setSubTab] = useState<'analyzer' | 'history'>('analyzer');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<SpeechAnalysisEntry | null>(analyses[0] || null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryScores, setRetryScores] = useState<Record<string, ShadowingEvaluation>>({});

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const srRef = useRef<SimpleSR | null>(null);

  useEffect(() => {
    if (!activeResult && analyses.length > 0) {
      setActiveResult(analyses[0]);
    }
  }, [analyses, activeResult]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      srRef.current?.stop();
    };
  }, []);

  const geminiProvider = findGeminiCapableProvider(
    settings.providers,
    settings.reportProviderId || settings.voiceProviderId,
  );

  const runAnalysis = async (
    blob: Blob,
    mimeType: string,
    durationSec: number,
    source: 'recording' | 'upload',
    fileName?: string,
  ) => {
    setErrorMsg(null);
    if (!geminiProvider) {
      setErrorMsg(
        isVi
          ? 'Cần gắn ít nhất 1 Google Gemini API key (miễn phí) trong Cài đặt để phân tích file âm thanh trực tiếp.'
          : 'Add a free Google Gemini API key in Settings to analyze speech audio.',
      );
      return;
    }

    const check = validateAudioLimits(blob.size, durationSec);
    if (!check.ok) {
      setErrorMsg(check.errorVi);
      return;
    }

    setIsAnalyzing(true);
    try {
      const result = await analyzeAudioWithGemini({
        blob,
        mimeType,
        durationSeconds: durationSec,
        source,
        fileName,
        provider: geminiProvider,
      });
      setActiveResult(result);
      onAnalysisComplete(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Phân tích thất bại.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!geminiProvider) {
      setErrorMsg(
        isVi
          ? 'Vui lòng gắn Google Gemini API key miễn phí trong Cài đặt trước khi thu âm phân tích.'
          : 'Please add a free Google Gemini API key in Settings first.',
      );
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        isVi
          ? 'Trình duyệt không hỗ trợ ghi âm micro. Bạn có thể chọn file audio sẵn từ điện thoại.'
          : 'Microphone recording is not supported here. Try uploading a short audio file instead.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      secondsRef.current = 0;
      setRecordSeconds(0);

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const mr = new MediaRecorder(stream, { mimeType: preferredMime });
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const duration = Math.max(5, secondsRef.current);
        const blob = new Blob(chunksRef.current, { type: preferredMime });
        if (blob.size > 0) {
          runAnalysis(blob, preferredMime, duration, 'recording');
        }
      };

      mr.start(1000);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setRecordSeconds(secondsRef.current);
        if (secondsRef.current >= MAX_AUDIO_DURATION_SEC) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setErrorMsg(
        isVi
          ? 'Không truy cập được micro. Vui lòng cấp quyền micro cho trình duyệt.'
          : 'Could not access microphone. Please grant microphone permission.',
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    const sizeCheck = validateAudioLimits(file.size);
    if (!sizeCheck.ok) {
      setErrorMsg(sizeCheck.errorVi);
      return;
    }

    // Measure audio duration safely via Audio element when possible
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 60;
      URL.revokeObjectURL(url);
      runAnalysis(file, file.type || 'audio/mpeg', dur, 'upload', file.name);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      runAnalysis(file, file.type || 'audio/mpeg', 60, 'upload', file.name);
    };
  };

  const handleRetryRewrite = (id: string, target: string) => {
    if (retryingId === id) {
      srRef.current?.stop();
      setRetryingId(null);
      return;
    }
    const Ctor = getSRCtor();
    if (!Ctor) {
      speakText(target, 0.9);
      return;
    }
    srRef.current?.stop();
    const sr = new Ctor();
    sr.lang = 'en-US';
    sr.interimResults = true;
    sr.continuous = false;
    sr.onresult = (ev) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) combined += ev.results[i][0].transcript + ' ';
      if (combined.trim()) {
        setRetryScores((prev) => ({ ...prev, [id]: evaluateShadowing(target, combined.trim()) }));
      }
    };
    sr.onerror = () => setRetryingId(null);
    sr.onend = () => setRetryingId(null);
    srRef.current = sr;
    setRetryingId(id);
    try {
      sr.start();
    } catch {
      setRetryingId(null);
    }
  };

  const mm = String(Math.floor(recordSeconds / 60)).padStart(2, '0');
  const ss = String(recordSeconds % 60).padStart(2, '0');

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* Sub-navigation switcher */}
      <div className="grid grid-cols-2 gap-1.5 bg-surface border border-slate-800 p-1 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('analyzer')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
            subTab === 'analyzer' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{isVi ? 'Tự phân tích bài nói' : 'Speech Analyzer'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
            subTab === 'history' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          <History className="w-4 h-4" />
          <span>
            {isVi ? 'Lịch sử buổi nói' : 'Session History'} ({historyEntries.length})
          </span>
        </button>
      </div>

      {subTab === 'analyzer' ? (
        <div className="space-y-4">
          {/* Recorder & File Upload Card */}
          <section className="bg-surface/90 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-bold text-white">
                {isVi ? 'Phân tích bài nói tự do (1–5 phút)' : 'Free Speech Analyzer (1–5 min)'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isVi
                  ? 'Thu âm trực tiếp hoặc tải file ghi âm ngắn (≤ 8 MB, ≤ 5 phút) để AI đo WPM, mật độ từ đệm, điểm yếu lặp lại và viết lại câu tự nhiên hơn.'
                  : 'Record live or upload a short audio clip (≤ 8 MB, ≤ 5 min) for WPM, filler density, recurring weaknesses, and natural rewrites.'}
              </p>
            </div>

            {!geminiProvider && (
              <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs text-amber-200">
                <span>
                  {isVi
                    ? 'Cần 1 Google Gemini API key miễn phí để phân tích audio.'
                    : 'Requires a free Google Gemini API key for audio analysis.'}
                </span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold shrink-0 flex items-center gap-1"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {isVi ? 'Cài đặt' : 'Settings'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={startRecording}
                  className="min-h-[54px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition"
                >
                  <Mic className="w-5 h-5" />
                  <span>{isVi ? 'Bắt đầu thu âm' : 'Start Recording'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="min-h-[54px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm shadow-lg shadow-rose-600/30 animate-pulse transition"
                >
                  <Square className="w-4 h-4 fill-white" />
                  <span>
                    {isVi ? 'Dừng & Phân tích' : 'Stop & Analyze'} ({mm}:{ss})
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isRecording || isAnalyzing}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[54px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-700 text-slate-200 font-semibold text-sm transition"
              >
                <Upload className="w-4 h-4 text-indigo-400" />
                <span>{isVi ? 'Chọn file audio ngắn' : 'Upload Audio File'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {isAnalyzing && (
              <div className="flex items-center justify-center gap-2.5 py-4 text-xs sm:text-sm text-indigo-200 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                <span>
                  {isVi
                    ? 'Gemini đang nghe, chép lời và phân tích bài nói của bạn...'
                    : 'Gemini is transcribing and analyzing your speech...'}
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/15 border border-rose-500/40 p-3 rounded-2xl leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
          </section>

          {/* Active Speech Analysis Report */}
          {activeResult && (
            <section className="bg-surface/90 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4 shadow-lg">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <FileAudio className="w-3.5 h-3.5 text-indigo-400" />
                    {activeResult.fileName || (isVi ? 'Bản thu âm trực tiếp' : 'Live Recording')} •{' '}
                    {new Date(activeResult.dateIso).toLocaleDateString()}
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">
                    {isVi ? 'Kết quả phân tích bài nói' : 'Speech Analysis Report'}
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold">
                  CEFR {activeResult.cefrLevel} • {activeResult.overallScore}/100
                </span>
              </div>

              {/* Metrics strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
                  <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
                    <Gauge className="w-3 h-3 text-cyan-400" /> WPM
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">{activeResult.wpm}</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
                  <div className="text-[11px] text-slate-400">{isVi ? 'Từ đệm' : 'Fillers'}</div>
                  <div className="text-lg font-bold text-amber-300 mt-0.5">
                    {activeResult.fillerCount}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      ({activeResult.fillerDensityPct}%)
                    </span>
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
                  <div className="text-[11px] text-slate-400">{isVi ? 'Thời lượng' : 'Duration'}</div>
                  <div className="text-lg font-bold text-emerald-300 mt-0.5">
                    {Math.floor(activeResult.durationSeconds / 60)}:
                    {String(activeResult.durationSeconds % 60).padStart(2, '0')}
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-slate-900/70 border border-slate-800 rounded-2xl p-3">
                {activeResult.summaryVi}
              </p>

              {/* Recurring Weaknesses */}
              {activeResult.recurringWeaknesses.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {isVi ? 'Điểm yếu lặp lại' : 'Recurring Weaknesses'}
                  </h4>
                  <ul className="space-y-1.5">
                    {activeResult.recurringWeaknesses.map((w, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-slate-200 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2"
                      >
                        • {w}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Natural Rewrites with Listen + Retry Drill */}
              {activeResult.rewrites.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                    {isVi ? 'Viết lại câu tự nhiên hơn' : 'Natural Rewrites'}
                  </h4>
                  {activeResult.rewrites.map((rw) => {
                    const isRetrying = retryingId === rw.id;
                    const score = retryScores[rw.id];
                    return (
                      <div
                        key={rw.id}
                        className="bg-slate-900/95 border border-slate-800 rounded-2xl p-3 space-y-2"
                      >
                        <div className="flex items-start gap-2 text-rose-300 text-xs">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                          <span className="line-through opacity-90">{rw.userSpoke}</span>
                        </div>
                        <div className="flex items-start justify-between gap-2 bg-emerald-950/30 border border-emerald-500/25 rounded-xl p-2.5">
                          <div className="flex items-start gap-2 text-emerald-100 text-xs sm:text-sm font-medium">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                            <span>{rw.betterNatural}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => speakText(rw.betterNatural, 0.92)}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-emerald-300 hover:bg-slate-800"
                              aria-label="Listen"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRetryRewrite(rw.id, rw.betterNatural)}
                              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 ${
                                isRetrying
                                  ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                                  : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-200'
                              }`}
                            >
                              {isRetrying ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                              <span>{isRetrying ? (isVi ? 'Dừng' : 'Stop') : isVi ? 'Nói lại' : 'Retry'}</span>
                            </button>
                          </div>
                        </div>
                        {score && (
                          <div className="text-[11px] text-indigo-200 px-1">
                            {isVi ? 'Độ khớp:' : 'Match:'}{' '}
                            <strong className="text-emerald-300">{score.accuracyPct}%</strong>
                          </div>
                        )}
                        {rw.explanationVi && (
                          <p className="text-xs text-slate-400 px-1">{rw.explanationVi}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Full Transcript */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Transcript
                </h4>
                <p className="text-xs sm:text-sm text-slate-200 bg-slate-950/70 border border-slate-800 rounded-2xl p-3 leading-relaxed">
                  {activeResult.transcript || '—'}
                </p>
              </div>
            </section>
          )}

          {/* Previous Speech Analyses List */}
          {analyses.length > 1 && (
            <section className="bg-surface/80 border border-slate-800 rounded-3xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                {isVi ? 'Các bài phân tích trước đó' : 'Previous Speech Analyses'}
              </h4>
              <div className="space-y-2">
                {analyses.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveResult(item)}
                    className={`w-full text-left px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-xs transition ${
                      activeResult?.id === item.id
                        ? 'bg-indigo-500/15 border-indigo-500/40 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="truncate">
                      {item.fileName || (isVi ? 'Thu âm trực tiếp' : 'Live Recording')} •{' '}
                      {new Date(item.dateIso).toLocaleDateString()}
                    </span>
                    <span className="font-bold text-indigo-300 shrink-0">
                      {item.cefrLevel} • {item.wpm} WPM
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* SESSION HISTORY LIST */
        <section className="bg-surface/90 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3 shadow-lg">
          <h2 className="text-base font-bold text-white">
            {isVi ? 'Lịch sử các buổi luyện nói' : 'Past Speaking Sessions'}
          </h2>
          {historyEntries.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              {isVi
                ? 'Chưa có buổi luyện nói nào được lưu. Hoàn thành 1 buổi trong tab Luyện nói để xem báo cáo tại đây.'
                : 'No sessions saved yet. Complete a session in the Practice tab to view reports here.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {historyEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectHistoryEntry(entry)}
                  className="w-full text-left bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-white truncate">
                      {entry.topicTitle || t(`roles.${entry.role}`)}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
                      <span>{new Date(entry.dateIso).toLocaleString()}</span>
                      <span className="flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        {Math.max(1, Math.round(entry.durationSeconds / 60))}m
                      </span>
                      <span>
                        {entry.correctionsCount} {isVi ? 'lỗi sửa' : 'fixes'}
                      </span>
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-bold text-xs shrink-0">
                    Band {entry.overallBand.toFixed(1)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
