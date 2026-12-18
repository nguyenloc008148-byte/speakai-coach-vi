import React, { useMemo, useState } from 'react';
import { CoachRole, SessionHistoryEntry } from '../types';
import { computeSessionAnalytics } from '../utils/session-analytics';
import { estimateVocabDistribution } from '../services/level-support';
import { speakText } from '../utils/exporters';
import {
  ChevronRight,
  ChevronLeft,
  MessageSquare,
  Mic,
  BookOpen,
  CheckCircle2,
  Activity,
  Volume2,
  Clock,
} from 'lucide-react';

interface Props {
  entries: SessionHistoryEntry[];
  onStartFirstCall: () => void;
}

type ReviewTab = 'transcript' | 'pronunciation' | 'vocab' | 'grammar' | 'fluency';

const ROLE_LABELS_VI: Record<CoachRole, string> = {
  friendly_chat: 'Gia sư AI',
  job_interview: 'Phỏng vấn xin việc',
  workplace_comm: 'Giao tiếp công sở',
  ielts_examiner: 'Luyện thi IELTS',
  vocabulary_builder: 'Luyện Từ vựng',
  debate_partner: 'Tranh luận AI',
  shadowing_coach: 'Shadowing',
  pronunciation_drill: 'Luyện phát âm',
  roleplay_scenario: 'Nhập vai tình huống',
  storytelling: 'Kể chuyện',
};

function getDateGroupLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const todayStr = now.toDateString();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (d.toDateString() === todayStr) return 'Hôm nay';
  if (diffDays <= 7) return 'Tuần này';
  return 'Trước đó';
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const HistoryMeetingsTab: React.FC<Props> = ({ entries, onStartFirstCall }) => {
  const [selectedEntry, setSelectedEntry] = useState<SessionHistoryEntry | null>(null);
  const [reviewTab, setReviewTab] = useState<ReviewTab>('transcript');

  const grouped = useMemo(() => {
    const map = new Map<string, SessionHistoryEntry[]>();
    for (const item of entries) {
      const label = getDateGroupLabel(item.dateIso);
      const list = map.get(label) || [];
      list.push(item);
      map.set(label, list);
    }
    return Array.from(map.entries());
  }, [entries]);

  // DETAIL VIEW WHEN A MEETING IS SELECTED
  if (selectedEntry) {
    const analytics = computeSessionAnalytics(
      {
        durationSeconds: selectedEntry.durationSeconds,
        activeSpeakingSeconds: selectedEntry.activeSpeakingSeconds,
        wordsRecordedCount: selectedEntry.wordsRecordedCount,
        correctionsCount: selectedEntry.correctionsCount,
        estimatedBandScore: selectedEntry.overallBand,
      },
      selectedEntry.report,
      selectedEntry.transcript || [],
      selectedEntry.feedbackLogs || [],
      selectedEntry.vocabCards || [],
    );

    const userText = (selectedEntry.transcript || [])
      .filter((t) => t.role === 'user')
      .map((t) => t.text)
      .join(' ');
    const vocabDist = estimateVocabDistribution(userText);
    const maxVocabCount = Math.max(1, ...Object.values(vocabDist));

    const grammarLogs = (selectedEntry.feedbackLogs || []).filter((f) => f.type === 'grammar');
    const pronLogs = (selectedEntry.feedbackLogs || []).filter((f) => f.type === 'pronunciation');
    const vocabLogs = (selectedEntry.feedbackLogs || []).filter((f) => f.type === 'vocabulary');

    const wpmPos = Math.max(5, Math.min(95, ((analytics.wpm - 80) / (190 - 80)) * 100));

    return (
      <div className="fixed inset-0 z-50 bg-canvas flex justify-center">
        <div className="w-full max-w-md flex flex-col h-[100dvh]">
          {/* Detail Header */}
          <header className="px-4 pt-4 pb-3 border-b border-line bg-card flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedEntry(null)}
              aria-label="Quay lại"
              className="w-9 h-9 rounded-full bg-cardMuted text-ink flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-extrabold text-ink truncate">
                {selectedEntry.topicTitle || ROLE_LABELS_VI[selectedEntry.role] || 'Buổi luyện nói'}
              </h2>
              <p className="text-[11px] text-inkMuted">
                {Math.max(1, Math.round(selectedEntry.durationSeconds / 60))} phút • {analytics.cefrLevel} ({analytics.overallScore100}/100)
              </p>
            </div>
          </header>

          {/* Detail Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {reviewTab === 'transcript' && (
              <div className="space-y-3">
                {(selectedEntry.transcript || []).length === 0 ? (
                  <div className="fluently-card p-6 text-center text-xs text-inkMuted">
                    Không có bản chép hội thoại cho buổi này.
                  </div>
                ) : (
                  (selectedEntry.transcript || []).map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          entry.role === 'user'
                            ? 'bg-brand text-white rounded-br-md'
                            : 'bg-card border border-line text-ink rounded-bl-md'
                        }`}
                      >
                        <p>{entry.text}</p>
                        {entry.role === 'model' && (
                          <button
                            type="button"
                            onClick={() => speakText(entry.text, 0.95)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-brand"
                          >
                            <Volume2 className="w-3 h-3" /> Nghe lại
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {reviewTab === 'pronunciation' && (
              <div className="space-y-3">
                <div className="fluently-card p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-inkMuted">Điểm phát âm</p>
                    <p className="text-2xl font-extrabold text-ink mt-0.5">
                      {analytics.skills.find((s) => s.id === 'pronunciation')?.score ?? 75}/100
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-extrabold">
                    {analytics.cefrLevel}
                  </span>
                </div>
                {pronLogs.length === 0 ? (
                  <div className="fluently-card p-5 text-center text-xs text-inkMuted">
                    Phát âm trong buổi này khá rõ ràng, chưa ghi nhận lỗi phát âm nghiêm trọng!
                  </div>
                ) : (
                  pronLogs.map((item) => (
                    <div key={item.id} className="fluently-card p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-ink">{item.betterAlternative}</span>
                        <button
                          type="button"
                          onClick={() => speakText(item.betterAlternative, 0.85)}
                          className="w-8 h-8 rounded-full bg-brand-soft text-brand flex items-center justify-center"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-inkMuted">{item.explanation}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {reviewTab === 'vocab' && (
              <div className="space-y-3">
                <div className="fluently-card p-4 space-y-3">
                  <p className="text-xs font-extrabold text-ink">Phân bổ vốn từ A1 → C2</p>
                  <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
                    {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((lvl) => {
                      const val = vocabDist[lvl] || 0;
                      const hPct = Math.max(10, Math.round((val / maxVocabCount) * 100));
                      return (
                        <div key={lvl} className="flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[10px] font-bold text-inkMuted">{val}</span>
                          <div className="w-full rounded-t-lg bg-brand/85" style={{ height: `${hPct}%` }} />
                          <span className="text-[10px] font-extrabold text-ink">{lvl}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {vocabLogs.map((v) => (
                  <div key={v.id} className="fluently-card p-4 space-y-1.5">
                    <p className="text-xs text-inkMuted">
                      Bạn nói: <span className="line-through text-coral font-bold">{v.userSpoke}</span>
                    </p>
                    <p className="text-xs text-ink">
                      Nâng cấp hay hơn: <span className="text-mint font-extrabold">{v.betterAlternative}</span>
                    </p>
                    <p className="text-[11px] text-inkMuted">{v.explanation}</p>
                  </div>
                ))}
              </div>
            )}

            {reviewTab === 'grammar' && (
              <div className="space-y-3">
                {grammarLogs.length === 0 ? (
                  <div className="fluently-card p-5 text-center text-xs text-inkMuted">
                    Tuyệt vời! Không phát hiện lỗi ngữ pháp đáng kể nào trong buổi này.
                  </div>
                ) : (
                  grammarLogs.map((g) => (
                    <div key={g.id} className="fluently-card p-4 space-y-2">
                      <p className="text-xs line-through text-coral font-semibold">{g.userSpoke}</p>
                      <p className="text-sm font-extrabold text-mint">{g.betterAlternative}</p>
                      <p className="text-xs text-inkBody leading-relaxed">{g.explanation}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {reviewTab === 'fluency' && (
              <div className="space-y-3">
                <div className="fluently-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-ink">Tốc độ nói (WPM)</p>
                    <span className="text-sm font-extrabold text-brand tabular-nums">
                      {analytics.wpm} từ/phút
                    </span>
                  </div>
                  <div className="relative pt-2 pb-1">
                    <div className="h-2.5 rounded-full bg-gradient-to-r from-amber-400 via-emerald-500 to-rose-400" />
                    <div
                      className="absolute top-0.5 -translate-x-1/2 w-5 h-5 rounded-full bg-card border-2 border-brand shadow"
                      style={{ left: `${wpmPos}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-inkMuted">
                    <span>Chậm (110)</span>
                    <span className="text-mint">Vừa đẹp</span>
                    <span>Nhanh (160)</span>
                  </div>
                </div>

                <div className="fluently-card p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-ink">Từ đệm (um, uh, like...)</p>
                    <p className="text-[11px] text-inkMuted mt-0.5">
                      {analytics.topFillers.length > 0
                        ? `Hay dùng: ${analytics.topFillers.join(', ')}`
                        : 'Rất sạch, hầu như không ngập ngừng'}
                    </p>
                  </div>
                  <span className="text-lg font-extrabold text-ink tabular-nums">
                    {analytics.fillerCount}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 5 QUICK REVIEW TABS PINNED AT BOTTOM */}
          <nav
            className="border-t border-line bg-card px-1.5 pt-1.5 shrink-0"
            style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            <div className="grid grid-cols-5 gap-0.5">
              {(
                [
                  { id: 'transcript', label: 'Hội thoại', icon: MessageSquare },
                  { id: 'pronunciation', label: 'Phát âm', icon: Mic },
                  { id: 'vocab', label: 'Từ vựng', icon: BookOpen },
                  { id: 'grammar', label: 'Ngữ pháp', icon: CheckCircle2 },
                  { id: 'fluency', label: 'Trôi chảy', icon: Activity },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = reviewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewTab(tab.id)}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
                      active ? 'text-brand bg-brand-soft/60' : 'text-inkMuted'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[10px] font-extrabold leading-none">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="pt-1 flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-ink tracking-tight">Lịch sử</h1>
        <span className="text-xs font-bold text-inkMuted">{entries.length} buổi gọi</span>
      </header>

      {entries.length === 0 ? (
        <div className="fluently-card p-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-3xl bg-brand-soft text-brand flex items-center justify-center">
            <Clock className="w-7 h-7" />
          </div>
          <h2 className="text-base font-extrabold text-ink">Chưa có buổi nói nào</h2>
          <p className="text-xs text-inkMuted leading-relaxed max-w-[260px] mx-auto">
            Sau mỗi cuộc gọi, bản phân tích phát âm, ngữ pháp và từ vựng sẽ tự động lưu tại đây.
          </p>
          <button
            type="button"
            onClick={onStartFirstCall}
            className="mt-2 min-h-[46px] px-6 rounded-2xl bg-brand text-white text-xs font-extrabold shadow-brand-soft"
          >
            Bắt đầu buổi nói đầu tiên
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([groupLabel, items]) => (
            <section key={groupLabel} className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-inkMuted px-1">
                {groupLabel}
              </h2>
              <div className="space-y-2">
                {items.map((item) => {
                  const mins = Math.max(1, Math.round(item.durationSeconds / 60));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setReviewTab('transcript');
                        setSelectedEntry(item);
                      }}
                      className="w-full fluently-card p-4 flex items-center justify-between gap-3 text-left hover:border-brand/40 transition active:scale-[0.99]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-ink truncate">
                          {item.topicTitle || ROLE_LABELS_VI[item.role] || 'Buổi luyện nói AI'}
                        </p>
                        <p className="text-xs text-inkMuted mt-1">
                          {formatTime(item.dateIso)} • {mins} phút • {ROLE_LABELS_VI[item.role] || 'Gia sư AI'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-extrabold tabular-nums">
                          {item.overallBand.toFixed(1)}
                        </span>
                        <ChevronRight className="w-4 h-4 text-inkMuted" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
