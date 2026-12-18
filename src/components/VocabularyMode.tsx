import React, { useMemo, useRef, useState } from 'react';
import { VocabCard } from '../types';
import {
  TargetWordItem,
  VOCAB_TOPIC_PACKS,
  VocabTopicPack,
  vocabCardsToTargetWords,
} from '../utils/target-words';
import { speakEnglishTTS, unlockAudioSync } from '../utils/audio-unlock';
import {
  X,
  Volume2,
  Play,
  ChevronLeft,
  ChevronRight,
  Star,
  BookOpen,
  Sparkles,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  savedVocabCards: VocabCard[];
  onClose: () => void;
  onStartVocabCall: (topicTitle: string, words: TargetWordItem[]) => void;
  onOpenVocabNotebook?: () => void;
}

export const VocabularyMode: React.FC<Props> = ({
  isOpen,
  savedVocabCards,
  onClose,
  onStartVocabCall,
  onOpenVocabNotebook,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedPack, setSelectedPack] = useState<{
    id: string;
    titleVi: string;
    emoji: string;
    words: TargetWordItem[];
  } | null>(null);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const savedPack = useMemo(() => {
    const words = vocabCardsToTargetWords(savedVocabCards, 4);
    return {
      id: 'saved_vocab',
      titleVi: 'Ôn từ bạn đã lưu',
      subtitleVi:
        savedVocabCards.length > 0
          ? `${savedVocabCards.length} từ trong Sổ tay — luyện nói để nhớ lâu`
          : 'Chạm vào bất kỳ từ nào trong cuộc gọi để lưu ⭐',
      emoji: '⭐',
      words,
    };
  }, [savedVocabCards]);

  if (!isOpen) return null;

  const handleSelectPack = (pack: VocabTopicPack | typeof savedPack) => {
    if (pack.words.length === 0) return;
    setSelectedPack({
      id: pack.id,
      titleVi: pack.titleVi,
      emoji: pack.emoji,
      words: pack.words,
    });
    setActiveCardIdx(0);
    setStep(2);
  };

  const scrollToCard = (idx: number) => {
    if (!selectedPack) return;
    const clamped = Math.max(0, Math.min(selectedPack.words.length - 1, idx));
    setActiveCardIdx(clamped);
    if (carouselRef.current) {
      const child = carouselRef.current.children[clamped] as HTMLElement | undefined;
      child?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const handleScroll = () => {
    if (!carouselRef.current) return;
    const el = carouselRef.current;
    const width = el.clientWidth || 1;
    const nextIdx = Math.round(el.scrollLeft / width);
    if (nextIdx !== activeCardIdx) {
      setActiveCardIdx(nextIdx);
    }
  };

  const handleClose = () => {
    setStep(1);
    setSelectedPack(null);
    setActiveCardIdx(0);
    onClose();
  };

  const handleStartCall = () => {
    if (!selectedPack || selectedPack.words.length === 0) return;
    unlockAudioSync();
    const { titleVi, words } = selectedPack;
    setStep(1);
    setSelectedPack(null);
    onStartVocabCall(titleVi, words);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFF] dark:bg-[#0B0D14] text-ink flex justify-center overflow-hidden">
      <div className="w-full max-w-md h-[100dvh] flex flex-col justify-between overflow-hidden">
        {/* TOP HEADER */}
        <header
          className="flex items-center justify-between gap-2 px-4 pb-3 border-b border-line bg-card shrink-0"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => setStep(1)}
                aria-label="Quay lại chọn chủ đề"
                className="w-9 h-9 rounded-full bg-cardMuted text-ink flex items-center justify-center shrink-0 active:scale-95 transition"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-2xl bg-mint-soft text-mint flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand">
                Bước {step} / 3 • Luyện Từ vựng
              </p>
              <h2 className="text-sm font-extrabold text-ink truncate">
                {step === 1 ? 'Chọn chủ đề từ vựng' : selectedPack?.titleVi || 'Xem nhanh 4 từ mục tiêu'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng Luyện Từ vựng"
            className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center shrink-0 active:scale-95 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* STEP 1: TOPIC SELECTION */}
        {step === 1 && (
          <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            <div className="rounded-2xl bg-brand-soft/80 border border-brand/20 p-3.5 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <p className="text-xs font-medium text-inkBody leading-relaxed">
                Học từ vựng chuẩn Fluently: xem nhanh <strong>4 từ mục tiêu</strong> rồi{' '}
                <strong>nói thật với Gia sư AI</strong> — ứng dụng tự động tích xanh ✓ khi bạn nói trúng từ!
              </p>
            </div>

            {/* SAVED WORDS PACK */}
            <button
              type="button"
              disabled={savedPack.words.length === 0}
              onClick={() => handleSelectPack(savedPack)}
              className={`w-full fluently-card p-4 text-left flex items-center justify-between gap-3 transition ${
                savedPack.words.length > 0
                  ? 'border-amber-300/80 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 active:scale-[0.99]'
                  : 'opacity-65 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center text-lg shrink-0">
                  <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink flex items-center gap-1.5">
                    <span>Ôn từ bạn đã lưu ⭐</span>
                  </p>
                  <p className="text-[11px] text-inkMuted mt-0.5 leading-snug">
                    {savedPack.subtitleVi}
                  </p>
                </div>
              </div>
              {savedPack.words.length > 0 && (
                <ChevronRight className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
            </button>

            {/* 4 CURATED TOPIC PACKS */}
            <div className="space-y-2.5 pt-1">
              {VOCAB_TOPIC_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => handleSelectPack(pack)}
                  className="w-full fluently-card p-4 text-left flex items-center justify-between gap-3 hover:border-brand/50 transition active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-cardMuted flex items-center justify-center text-xl shrink-0">
                      {pack.emoji}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-ink">{pack.titleVi}</p>
                      <p className="text-[11px] text-inkMuted mt-0.5">{pack.subtitleVi}</p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {pack.words.map((w) => (
                          <span
                            key={w.id}
                            className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold"
                          >
                            {w.word}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
                </button>
              ))}
            </div>

            {onOpenVocabNotebook && savedVocabCards.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenVocabNotebook();
                }}
                className="w-full py-2.5 text-center text-xs font-extrabold text-brand"
              >
                Mở Sổ tay từ vựng ({savedVocabCards.length} từ) →
              </button>
            )}
          </main>
        )}

        {/* STEP 2: SWIPEABLE 4 TARGET WORD CARDS */}
        {step === 2 && selectedPack && (
          <>
            <main className="flex-1 flex flex-col justify-center overflow-hidden px-4 py-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-inkMuted">
                  Trượt ngang để xem {selectedPack.words.length} từ mục tiêu
                </span>
                <span className="text-xs font-extrabold text-brand tabular-nums">
                  {activeCardIdx + 1} / {selectedPack.words.length}
                </span>
              </div>

              {/* HORIZONTAL SNAP CAROUSEL */}
              <div
                ref={carouselRef}
                onScroll={handleScroll}
                className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-1 px-1"
                style={{ scrollbarWidth: 'none' }}
              >
                {selectedPack.words.map((item) => (
                  <div
                    key={item.id}
                    className="w-full shrink-0 snap-center rounded-[26px] bg-card border border-line p-5 shadow-fluently space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-extrabold">
                        CEFR {item.level}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudioSync();
                          speakEnglishTTS(item.word, { rate: 0.9 });
                        }}
                        aria-label={`Nghe mẫu từ ${item.word}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand text-white text-xs font-extrabold shadow-sm active:scale-95 transition"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe mẫu</span>
                      </button>
                    </div>

                    <div className="space-y-1 pt-1">
                      <h3 className="text-[28px] font-extrabold text-ink tracking-tight leading-tight">
                        {item.word}
                      </h3>
                      {item.phonetic && (
                        <p className="text-sm font-semibold text-brand">{item.phonetic}</p>
                      )}
                    </div>

                    <div className="rounded-2xl bg-cardMuted p-3.5 space-y-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-inkMuted">
                        Nghĩa tiếng Việt
                      </p>
                      <p className="text-base font-bold text-ink leading-snug">{item.viMeaning}</p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-inkMuted">
                          Câu ví dụ thực tế
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            unlockAudioSync();
                            speakEnglishTTS(item.example, { rate: 0.92 });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Đọc câu</span>
                        </button>
                      </div>
                      <p className="text-sm font-medium text-inkBody leading-relaxed">
                        “{item.example}”
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* PAGINATION DOTS + ARROWS */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={activeCardIdx === 0}
                  onClick={() => scrollToCard(activeCardIdx - 1)}
                  aria-label="Từ trước"
                  className="w-8 h-8 rounded-full bg-card border border-line text-ink flex items-center justify-center disabled:opacity-35"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {selectedPack.words.map((w, idx) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => scrollToCard(idx)}
                      aria-label={`Xem từ ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeCardIdx ? 'w-6 bg-brand' : 'w-2 bg-slate-300 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  disabled={activeCardIdx >= selectedPack.words.length - 1}
                  onClick={() => scrollToCard(activeCardIdx + 1)}
                  aria-label="Từ tiếp theo"
                  className="w-8 h-8 rounded-full bg-card border border-line text-ink flex items-center justify-center disabled:opacity-35"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </main>

            <footer
              className="px-4 pt-3 bg-card border-t border-line shrink-0"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={handleStartCall}
                className="w-full min-h-[52px] rounded-2xl bg-brand hover:bg-brand-hover text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft active:scale-[0.98] transition"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Bắt đầu nói dùng {selectedPack.words.length} từ này</span>
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
