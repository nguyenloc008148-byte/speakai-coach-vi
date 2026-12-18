import React, { useEffect, useMemo, useState } from 'react';
import { Provider, SupportLevel, VocabCard } from '../types';
import {
  GeminiProTranscriptAnalysis,
  ListeningLesson,
  ReadingLesson,
  SkillPhraseItem,
  SkillStudioTab,
  WritingEvaluation,
  WritingTaskKind,
  analyzeGeminiProTranscript,
  evaluateWritingSubmission,
  generateListeningLesson,
  generateReadingLesson,
} from '../services/skills-studio';
import { speakEnglishTTS, stopEnglishTTS, unlockAudioSync } from '../utils/audio-unlock';
import {
  X,
  Headphones,
  BookOpen,
  PenTool,
  Sparkles,
  Volume2,
  Loader2,
  Check,
  CheckCircle2,
  Star,
  Copy,
  Languages,
  RefreshCw,
  AlertCircle,
  ClipboardCheck,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  initialTab: SkillStudioTab;
  supportLevel: SupportLevel;
  provider: Provider | null;
  fallbackProviders: Provider[];
  vocabCards: VocabCard[];
  onSaveVocabCard: (card: Omit<VocabCard, 'id' | 'timestamp'>) => void;
  onActivityComplete: (minutesAwarded: number) => void;
  onOpenApiKeyWizard: () => void;
  onClose: () => void;
}

const LISTENING_TOPICS = [
  'Daily Stand-up & Work Updates',
  'Job Interview Follow-up',
  'Ordering Coffee & Small Talk',
  'Handling a Difficult Client',
];

const READING_TOPICS = [
  'AI & Future of Work',
  'High-Impact Communication at Work',
  'Smart Habits for Productivity',
  'Acing Behavioral Interviews',
];

const WRITING_MODES: Array<{
  id: WritingTaskKind;
  label: string;
  samplePrompt: string;
  placeholder: string;
}> = [
  {
    id: 'email',
    label: 'Email công việc',
    samplePrompt: 'Viết email ngắn xin dời lịch họp sang chiều thứ Năm vì đang hoàn thiện số liệu báo cáo.',
    placeholder: 'Hi team, I am writing to...',
  },
  {
    id: 'slack',
    label: 'Tin nhắn Slack',
    samplePrompt: 'Nhắn nhanh cho đồng nghiệp báo bạn đã hoàn thành phần việc và nhờ họ review trước 5h chiều.',
    placeholder: 'Hey Alex, quick update on...',
  },
  {
    id: 'interview',
    label: 'Phỏng vấn STAR',
    samplePrompt: 'Viết 4-5 câu kể một lần bạn xử lý deadline gấp và kết quả đạt được.',
    placeholder: 'In my previous project, we faced a tight deadline...',
  },
  {
    id: 'journal',
    label: 'Nhật ký 5 câu',
    samplePrompt: 'Kể lại 1 điều thú vị hoặc thử thách bạn gặp hôm nay bằng 4-5 câu tiếng Anh.',
    placeholder: 'Today was quite busy because...',
  },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const SkillsStudioModal: React.FC<Props> = ({
  isOpen,
  initialTab,
  supportLevel,
  provider,
  fallbackProviders,
  vocabCards,
  onSaveVocabCard,
  onActivityComplete,
  onOpenApiKeyWizard,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SkillStudioTab>(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Listening state
  const [listenTopic, setListenTopic] = useState(LISTENING_TOPICS[0]);
  const [listenSpeed, setListenSpeed] = useState<number>(0.95);
  const [listenLesson, setListenLesson] = useState<ListeningLesson | null>(null);
  const [listenLoading, setListenLoading] = useState(false);
  const [listenError, setListenError] = useState<string | null>(null);
  const [listenAnswers, setListenAnswers] = useState<Record<number, string>>({});
  const [listenChecked, setListenChecked] = useState(false);
  const [listenShowVi, setListenShowVi] = useState(false);

  // Reading state
  const [readTopic, setReadTopic] = useState(READING_TOPICS[0]);
  const [readLesson, setReadLesson] = useState<ReadingLesson | null>(null);
  const [readLoading, setReadLoading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [readShowVi, setReadShowVi] = useState(false);
  const [quizSelections, setQuizSelections] = useState<Record<number, number>>({});

  // Writing state
  const [writeKind, setWriteKind] = useState<WritingTaskKind>('email');
  const [writeText, setWriteText] = useState('');
  const [writeEval, setWriteEval] = useState<WritingEvaluation | null>(null);
  const [writeLoading, setWriteLoading] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);

  // Gemini Pro Analyzer state
  const [proTranscript, setProTranscript] = useState('');
  const [proResult, setProResult] = useState<GeminiProTranscriptAnalysis | null>(null);
  const [proLoading, setProLoading] = useState(false);
  const [proError, setProError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    } else {
      stopEnglishTTS();
    }
  }, [isOpen, initialTab]);

  const savedWordSet = useMemo(
    () => new Set(vocabCards.map((c) => c.word.trim().toLowerCase())),
    [vocabCards],
  );

  if (!isOpen) return null;

  const hasProvider = Boolean(
    (provider && provider.keys.length > 0) || fallbackProviders.some((p) => p.keys.length > 0),
  );

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleSavePhrase = (p: SkillPhraseItem, tag: string) => {
    onSaveVocabCard({
      word: p.word,
      phonetic: p.phonetic,
      definition: p.viMeaning,
      contextSentence: p.example || p.word,
      tags: [tag],
    });
  };

  const handleGenerateListening = async () => {
    if (!hasProvider) {
      onOpenApiKeyWizard();
      return;
    }
    setListenLoading(true);
    setListenError(null);
    setListenAnswers({});
    setListenChecked(false);
    try {
      const lesson = await generateListeningLesson({
        topic: listenTopic,
        supportLevel,
        provider,
        fallbackProviders,
      });
      setListenLesson(lesson);
    } catch (err) {
      setListenError(err instanceof Error ? err.message : 'Không tạo được bài nghe lúc này.');
    } finally {
      setListenLoading(false);
    }
  };

  const handlePlayAllListening = () => {
    if (!listenLesson) return;
    unlockAudioSync();
    const combined = listenLesson.lines.map((l) => l.en).join('. ');
    speakEnglishTTS(combined, { rate: listenSpeed });
  };

  const handleGenerateReading = async () => {
    if (!hasProvider) {
      onOpenApiKeyWizard();
      return;
    }
    setReadLoading(true);
    setReadError(null);
    setQuizSelections({});
    try {
      const lesson = await generateReadingLesson({
        topic: readTopic,
        supportLevel,
        vocabCards,
        provider,
        fallbackProviders,
      });
      setReadLesson(lesson);
      onActivityComplete(2);
    } catch (err) {
      setReadError(err instanceof Error ? err.message : 'Không tạo được bài đọc lúc này.');
    } finally {
      setReadLoading(false);
    }
  };

  const handleEvaluateWriting = async () => {
    if (!hasProvider) {
      onOpenApiKeyWizard();
      return;
    }
    if (writeText.trim().length < 10) {
      setWriteError('Hãy viết ít nhất 1 câu tiếng Anh trước khi chấm.');
      return;
    }
    setWriteLoading(true);
    setWriteError(null);
    try {
      const modeObj = WRITING_MODES.find((m) => m.id === writeKind);
      const res = await evaluateWritingSubmission({
        text: writeText,
        taskKind: writeKind,
        taskPrompt: modeObj?.samplePrompt,
        supportLevel,
        provider,
        fallbackProviders,
      });
      setWriteEval(res);
      onActivityComplete(3);
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : 'Không chấm bài được lúc này.');
    } finally {
      setWriteLoading(false);
    }
  };

  const handleAnalyzeProTranscript = async () => {
    if (!hasProvider) {
      onOpenApiKeyWizard();
      return;
    }
    setProLoading(true);
    setProError(null);
    try {
      const res = await analyzeGeminiProTranscript({
        rawTranscript: proTranscript,
        supportLevel,
        provider,
        fallbackProviders,
      });
      setProResult(res);
      onActivityComplete(4);
    } catch (err) {
      setProError(err instanceof Error ? err.message : 'Không phân tích được bản ghi lúc này.');
    } finally {
      setProLoading(false);
    }
  };

  const renderPhraseCards = (phrases: SkillPhraseItem[], tag: string) => {
    if (!phrases.length) return null;
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-inkMuted">
          Cụm từ đắt nên lưu (mang sang nói với Gemini Pro)
        </p>
        {phrases.map((p) => {
          const isSaved = savedWordSet.has(p.word.toLowerCase());
          return (
            <div
              key={p.word}
              className="rounded-2xl bg-card border border-line p-3 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-extrabold text-ink">{p.word}</span>
                  {p.phonetic && (
                    <span className="text-[11px] text-inkMuted font-medium">{p.phonetic}</span>
                  )}
                </div>
                <p className="text-xs font-semibold text-brand">{p.viMeaning}</p>
                {p.example && <p className="text-[11px] text-inkMuted italic">“{p.example}”</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioSync();
                    speakEnglishTTS(p.word, { rate: 0.92 });
                  }}
                  aria-label="Nghe phát âm"
                  className="w-8 h-8 rounded-full bg-brand-soft text-brand flex items-center justify-center active:scale-95"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePhrase(p, tag)}
                  aria-label="Lưu vào sổ từ"
                  className={`h-8 px-2.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 border active:scale-95 ${
                    isSaved
                      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                      : 'bg-surface border-line text-inkBody'
                  }`}
                >
                  <Star className={`w-3 h-3 ${isSaved ? 'fill-amber-500 text-amber-500' : ''}`} />
                  <span>{isSaved ? 'Đã lưu' : 'Lưu'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const currentWritingMode = WRITING_MODES.find((m) => m.id === writeKind) || WRITING_MODES[0];

  return (
    <div className="fixed inset-0 z-50 bg-canvas text-ink flex justify-center overflow-hidden">
      <div className="w-full max-w-md h-[100dvh] flex flex-col">
        {/* TOP HEADER */}
        <header
          className="px-4 pb-3 bg-card border-b border-line shrink-0 space-y-3"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink">Phòng luyện 3 Kỹ năng & Phân tích</h2>
              <p className="text-[11px] text-inkMuted">
                Bổ trợ trực tiếp cho buổi nói trên Gemini Live Pro
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-9 h-9 rounded-full bg-surface border border-line flex items-center justify-center text-inkBody active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 4-TAB SWITCHER */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-surface border border-line">
            {(
              [
                { id: 'listening', label: 'Nghe', icon: Headphones },
                { id: 'reading', label: 'Đọc', icon: BookOpen },
                { id: 'writing', label: 'Viết', icon: PenTool },
                { id: 'gemini_analyze', label: 'Chấm Pro', icon: Sparkles },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    stopEnglishTTS();
                    setActiveTab(tab.id);
                  }}
                  className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                    active ? 'bg-brand text-white shadow-sm' : 'text-inkBody hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* BODY */}
        <main
          className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          {!hasProvider && (
            <button
              type="button"
              onClick={onOpenApiKeyWizard}
              className="w-full rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 p-3 text-left flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Cần gắn API Key miễn phí (Gemini hoặc Groq) để AI tạo bài và chấm điểm. Bấm để cài ngay →</span>
            </button>
          )}

          {/* ==================== TAB 1: LISTENING ==================== */}
          {activeTab === 'listening' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-card border border-line p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink">Chủ đề nghe & chép chính tả</span>
                  <div className="inline-flex rounded-full bg-surface p-0.5 border border-line text-[11px] font-extrabold">
                    {[0.8, 0.95, 1.15].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setListenSpeed(spd)}
                        className={`px-2 py-0.5 rounded-full ${
                          listenSpeed === spd ? 'bg-brand text-white' : 'text-inkMuted'
                        }`}
                      >
                        {spd === 0.95 ? '1.0x' : `${spd}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {LISTENING_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setListenTopic(t)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border ${
                        listenTopic === t
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-surface border-line text-inkBody'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={listenLoading}
                  onClick={handleGenerateListening}
                  className="w-full min-h-[44px] rounded-xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
                >
                  {listenLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo bài nghe...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>{listenLesson ? 'Tạo bài nghe mới' : 'Bắt đầu bài nghe 2 phút'}</span>
                    </>
                  )}
                </button>

                {listenError && <p className="text-xs font-semibold text-rose-500">{listenError}</p>}
              </div>

              {listenLesson && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-brand">
                        CEFR {listenLesson.level}
                      </span>
                      <h3 className="text-sm font-extrabold text-ink">{listenLesson.title}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePlayAllListening}
                        className="h-9 px-3 rounded-full bg-brand text-white text-xs font-extrabold flex items-center gap-1.5 active:scale-95"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe cả bài</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setListenShowVi((v) => !v)}
                        aria-label="Hiện/ẩn bản dịch"
                        className={`w-9 h-9 rounded-full border flex items-center justify-center active:scale-95 ${
                          listenShowVi
                            ? 'bg-brand-soft border-brand text-brand'
                            : 'bg-card border-line text-inkBody'
                        }`}
                      >
                        <Languages className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {listenLesson.lines.map((line, idx) => {
                    const userAns = (listenAnswers[idx] || '').trim();
                    const isCorrect =
                      userAns.toLowerCase() === line.blankWord.trim().toLowerCase();
                    const parts = line.en.split(new RegExp(`(${escapeRegex(line.blankWord)})`, 'i'));

                    return (
                      <div
                        key={idx}
                        className="rounded-2xl bg-card border border-line p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-brand">
                            {line.speaker}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              unlockAudioSync();
                              speakEnglishTTS(line.en, { rate: listenSpeed });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line text-[11px] font-bold text-inkBody active:scale-95"
                          >
                            <Volume2 className="w-3 h-3 text-brand" />
                            <span>Nghe câu {idx + 1}</span>
                          </button>
                        </div>

                        <p className="text-sm font-medium text-ink leading-relaxed">
                          {parts.map((part, pIdx) =>
                            part.toLowerCase() === line.blankWord.toLowerCase() ? (
                              <span
                                key={pIdx}
                                className="inline-block mx-1 px-2 py-0.5 rounded-lg bg-brand-soft text-brand font-extrabold text-xs"
                              >
                                {listenChecked ? line.blankWord : '______'}
                              </span>
                            ) : (
                              <React.Fragment key={pIdx}>{part}</React.Fragment>
                            ),
                          )}
                        </p>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={listenAnswers[idx] || ''}
                            onChange={(e) =>
                              setListenAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            placeholder={`Điền từ còn thiếu (${line.hintVi || 'nghe kỹ'})...`}
                            className={`flex-1 h-9 px-3 rounded-xl border text-xs font-semibold bg-surface focus:outline-none ${
                              listenChecked
                                ? isCorrect
                                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                  : 'border-rose-400 text-rose-600 dark:text-rose-300'
                                : 'border-line text-ink'
                            }`}
                          />
                          {listenChecked && (
                            <span
                              className={`text-xs font-extrabold ${
                                isCorrect ? 'text-emerald-600' : 'text-rose-500'
                              }`}
                            >
                              {isCorrect ? '✓ Đúng' : `→ ${line.blankWord}`}
                            </span>
                          )}
                        </div>

                        {(listenShowVi || listenChecked) && line.vi && (
                          <p className="text-[11.5px] text-inkMuted">{line.vi}</p>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      if (!listenChecked) onActivityComplete(3);
                      setListenChecked(true);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{listenChecked ? 'Đã kiểm tra đáp án' : 'Kiểm tra đáp án'}</span>
                  </button>

                  {renderPhraseCards(listenLesson.keyPhrases, 'listening')}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 2: READING ==================== */}
          {activeTab === 'reading' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-card border border-line p-3.5 space-y-3">
                <p className="text-xs font-extrabold text-ink">
                  Bài đọc ngắn i+1 (tự động lồng từ vựng bạn đang ôn)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {READING_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setReadTopic(t)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border ${
                        readTopic === t
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-surface border-line text-inkBody'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={readLoading}
                  onClick={handleGenerateReading}
                  className="w-full min-h-[44px] rounded-xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
                >
                  {readLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang soạn bài đọc...</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="w-4 h-4" />
                      <span>{readLesson ? 'Đổi bài đọc mới' : 'Tạo bài đọc hôm nay'}</span>
                    </>
                  )}
                </button>
                {readError && <p className="text-xs font-semibold text-rose-500">{readError}</p>}
              </div>

              {readLesson && (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-brand">
                        CEFR {readLesson.level}
                      </span>
                      <h3 className="text-base font-extrabold text-ink leading-snug">
                        {readLesson.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReadShowVi((v) => !v)}
                      className={`shrink-0 h-8 px-2.5 rounded-full border text-[11px] font-extrabold flex items-center gap-1 ${
                        readShowVi
                          ? 'bg-brand text-white border-brand'
                          : 'bg-card border-line text-inkBody'
                      }`}
                    >
                      <Languages className="w-3.5 h-3.5" />
                      <span>Song ngữ</span>
                    </button>
                  </div>

                  {readLesson.wovenWords.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold text-inkMuted">Từ đang ôn trong bài:</span>
                      {readLesson.wovenWords.map((w) => (
                        <span
                          key={w}
                          className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300"
                        >
                          {w}
                        </span>
                      ))}
                    </div>
                  )}

                  {readLesson.paragraphs.map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-card border border-line p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[14px] text-ink leading-relaxed flex-1">{p.en}</p>
                        <button
                          type="button"
                          onClick={() => {
                            unlockAudioSync();
                            speakEnglishTTS(p.en, { rate: 0.95 });
                          }}
                          aria-label="Đọc đoạn văn"
                          className="w-8 h-8 rounded-full bg-surface border border-line text-brand flex items-center justify-center shrink-0 active:scale-95"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {readShowVi && p.vi && (
                        <p className="text-xs text-inkMuted border-t border-line pt-2 leading-relaxed">
                          {p.vi}
                        </p>
                      )}
                    </div>
                  ))}

                  {readLesson.questions.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-inkMuted">
                        Kiểm tra đọc hiểu nhanh
                      </p>
                      {readLesson.questions.map((q, qIdx) => {
                        const chosen = quizSelections[qIdx];
                        const answered = chosen !== undefined;
                        return (
                          <div
                            key={qIdx}
                            className="rounded-2xl bg-card border border-line p-3.5 space-y-2"
                          >
                            <p className="text-xs font-extrabold text-ink">
                              {qIdx + 1}. {q.question}
                            </p>
                            <div className="space-y-1.5">
                              {q.options.map((opt, oIdx) => {
                                const isRight = oIdx === q.answerIndex;
                                const isChosen = oIdx === chosen;
                                let cls = 'bg-surface border-line text-inkBody';
                                if (answered) {
                                  if (isRight) {
                                    cls =
                                      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-800 dark:text-emerald-200';
                                  } else if (isChosen) {
                                    cls =
                                      'bg-rose-50 dark:bg-rose-950/60 border-rose-400 text-rose-700 dark:text-rose-200';
                                  }
                                }
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() =>
                                      setQuizSelections((prev) => ({ ...prev, [qIdx]: oIdx }))
                                    }
                                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-semibold transition ${cls}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {answered && q.explainVi && (
                              <p className="text-[11px] text-inkMuted pt-1">{q.explainVi}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {renderPhraseCards(readLesson.goldenPhrases, 'reading')}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: WRITING ==================== */}
          {activeTab === 'writing' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-card border border-line p-3.5 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {WRITING_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWriteKind(m.id)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-extrabold border ${
                        writeKind === m.id
                          ? 'bg-brand text-white border-brand'
                          : 'bg-surface border-line text-inkBody'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl bg-brand-soft/60 border border-brand/20 p-2.5">
                  <p className="text-[11px] font-extrabold text-brand mb-0.5">Đề bài gợi ý:</p>
                  <p className="text-xs text-ink leading-snug">{currentWritingMode.samplePrompt}</p>
                </div>

                <textarea
                  rows={5}
                  value={writeText}
                  onChange={(e) => setWriteText(e.target.value)}
                  placeholder={currentWritingMode.placeholder}
                  className="w-full rounded-xl bg-surface border border-line p-3 text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand resize-none"
                />

                <button
                  type="button"
                  disabled={writeLoading || !writeText.trim()}
                  onClick={handleEvaluateWriting}
                  className="w-full min-h-[44px] rounded-xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
                >
                  {writeLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang chấm & nâng cấp câu...</span>
                    </>
                  ) : (
                    <>
                      <PenTool className="w-4 h-4" />
                      <span>Chấm điểm & Nâng cấp chuẩn Native</span>
                    </>
                  )}
                </button>
                {writeError && <p className="text-xs font-semibold text-rose-500">{writeError}</p>}
              </div>

              {writeEval && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-card border border-line p-3.5 flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-extrabold">
                        Ước lượng {writeEval.cefrEstimate}
                      </span>
                      <p className="text-xs text-inkBody leading-snug">{writeEval.summaryVi}</p>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex flex-col items-center justify-center shrink-0">
                      <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 leading-none">
                        {writeEval.overallScore}
                      </span>
                      <span className="text-[9px] font-bold text-emerald-600">/100</span>
                    </div>
                  </div>

                  {[
                    { id: 'nat', label: 'Bản tự nhiên dễ dùng (B2)', text: writeEval.naturalVersion },
                    { id: 'pro', label: 'Bản chuyên nghiệp / Native (C1)', text: writeEval.nativeVersion },
                  ]
                    .filter((v) => v.text)
                    .map((v) => (
                      <div key={v.id} className="rounded-2xl bg-card border border-line p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-brand">{v.label}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                unlockAudioSync();
                                speakEnglishTTS(v.text, { rate: 0.94 });
                              }}
                              className="w-7 h-7 rounded-full bg-surface border border-line text-brand flex items-center justify-center"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(v.id, v.text)}
                              className="h-7 px-2 rounded-full bg-surface border border-line text-[10px] font-extrabold text-inkBody flex items-center gap-1"
                            >
                              {copiedId === v.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedId === v.id ? 'Đã copy' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                        <p className="text-sm font-medium text-ink leading-relaxed">{v.text}</p>
                      </div>
                    ))}

                  {writeEval.corrections.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-inkMuted">
                        Chi tiết sửa lỗi (đã lưu vào Trí nhớ Gia sư)
                      </p>
                      {writeEval.corrections.map((c, i) => (
                        <div key={i} className="rounded-2xl bg-card border border-line p-3 space-y-1">
                          <p className="text-xs line-through text-rose-500 font-semibold">
                            {c.original}
                          </p>
                          <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                            → {c.improved}
                          </p>
                          <p className="text-[11.5px] text-inkMuted">{c.explainVi}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {renderPhraseCards(writeEval.keyPhrases, 'writing')}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 4: GEMINI PRO ANALYZER ==================== */}
          {activeTab === 'gemini_analyze' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-card border border-line p-3.5 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-ink">
                    Phân tích buổi nói từ Gemini Live (Pro)
                  </h3>
                  <p className="text-xs text-inkMuted leading-relaxed">
                    Sau khi nói xong trên app Gemini Pro, copy đoạn lịch sử chat dán vào đây để đếm từ đệm, chấm lỗi, lưu Flashcard & tạo ghi chú cho buổi nói sau.
                  </p>
                </div>

                <textarea
                  rows={6}
                  value={proTranscript}
                  onChange={(e) => setProTranscript(e.target.value)}
                  placeholder="Dán đoạn hội thoại từ Gemini Live Pro vào đây..."
                  className="w-full rounded-xl bg-surface border border-line p-3 text-xs text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand resize-none"
                />

                <button
                  type="button"
                  disabled={proLoading || !proTranscript.trim()}
                  onClick={handleAnalyzeProTranscript}
                  className="w-full min-h-[44px] rounded-xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
                >
                  {proLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang phân tích bài nói...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Phân tích & Lưu tiến độ</span>
                    </>
                  )}
                </button>
                {proError && <p className="text-xs font-semibold text-rose-500">{proError}</p>}
              </div>

              {proResult && (
                <div className="space-y-3">
                  {/* METRICS ROW */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-2xl bg-card border border-line p-3 text-center">
                      <p className="text-[10px] font-bold text-inkMuted uppercase">Điểm nói</p>
                      <p className="text-lg font-extrabold text-brand mt-0.5">
                        {proResult.overallScore}
                      </p>
                      <p className="text-[10px] font-extrabold text-inkBody">
                        {proResult.cefrEstimate}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-card border border-line p-3 text-center">
                      <p className="text-[10px] font-bold text-inkMuted uppercase">Từ đệm</p>
                      <p className="text-lg font-extrabold text-amber-600 mt-0.5">
                        {proResult.totalFillers}
                      </p>
                      <p className="text-[10px] text-inkMuted">um/uh/like</p>
                    </div>
                    <div className="rounded-2xl bg-card border border-line p-3 text-center">
                      <p className="text-[10px] font-bold text-inkMuted uppercase">Tổng từ</p>
                      <p className="text-lg font-extrabold text-emerald-600 mt-0.5">
                        {proResult.userWordCount}
                      </p>
                      <p className="text-[10px] text-inkMuted">+4 phút goal</p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-card border border-line p-3.5 space-y-2">
                    <p className="text-xs font-medium text-ink leading-relaxed">
                      {proResult.summaryVi}
                    </p>
                    {proResult.strengthsVi.length > 0 && (
                      <ul className="space-y-1 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                        {proResult.strengthsVi.map((s, i) => (
                          <li key={i}>✓ {s}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {proResult.nextSessionNote && (
                    <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300">
                          Ghi chú cho buổi Gemini Pro tiếp theo
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('next-note', proResult.nextSessionNote)}
                          className="h-7 px-2.5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold flex items-center gap-1 active:scale-95"
                        >
                          {copiedId === 'next-note' ? (
                            <ClipboardCheck className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === 'next-note' ? 'Đã copy' : 'Copy'}</span>
                        </button>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-indigo-100 leading-relaxed">
                        {proResult.nextSessionNote}
                      </p>
                    </div>
                  )}

                  {proResult.corrections.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-inkMuted">
                        Câu cần nâng cấp chuẩn Native
                      </p>
                      {proResult.corrections.map((c, i) => (
                        <div key={i} className="rounded-2xl bg-card border border-line p-3 space-y-1">
                          <p className="text-xs line-through text-rose-500 font-semibold">
                            {c.original}
                          </p>
                          <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                            → {c.improved}
                          </p>
                          <p className="text-[11.5px] text-inkMuted">{c.explainVi}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {renderPhraseCards(proResult.extractedVocab, 'gemini-pro')}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
