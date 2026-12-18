import React, { useMemo, useState } from 'react';
import {
  CefrLevel,
  CoreSkillKey,
  LearningRoadmap,
  PlacementReport,
  ProgressTimelinePoint,
  RecurringMistakeSummary,
  SessionHistoryEntry,
  SkillScoreMap,
  SpeechAnalysisEntry,
  VocabCard,
} from '../types';
import { StudyActivityMetrics } from '../services/learning-store';
import { estimateVocabDistribution } from '../services/level-support';
import { VocabCardList } from './VocabCardList';
import { AnalyzerTab } from './AnalyzerTab';
import { speakText } from '../utils/exporters';
import { useLang } from '../i18n/store';
import {
  Flame,
  Clock,
  Award,
  ClipboardCheck,
  Volume2,
  AlertCircle,
  TrendingUp,
  AudioWaveform,
  History,
  BookOpen,
} from 'lucide-react';

interface Props {
  cefr: CefrLevel;
  overallScore: number;
  skills: SkillScoreMap;
  hasData: boolean;
  timeline: ProgressTimelinePoint[];
  recurringMistakes: RecurringMistakeSummary[];
  metrics: StudyActivityMetrics;
  totalActiveMinutes: number;
  placements: PlacementReport[];
  roadmap: LearningRoadmap | null;
  history: SessionHistoryEntry[];
  vocabCards: VocabCard[];
  onClearVocab: () => void;
  onDeleteVocabCard: (id: string) => void;
  // Embedded Speech Analyzer props
  providerSettings: import('../types').ProviderSettings;
  speechAnalyses: SpeechAnalysisEntry[];
  onAnalysisComplete: (entry: SpeechAnalysisEntry) => void;
  onSelectHistoryEntry: (entry: SessionHistoryEntry) => void;
  onOpenSettings: () => void;
  onOpenPlacement: () => void;
  onOpenHistory: () => void;
}

const SKILL_META: { key: CoreSkillKey; labelVi: string; labelEn: string; color: string }[] = [
  { key: 'pronunciation', labelVi: 'Phát âm', labelEn: 'Pronunciation', color: 'bg-mint' },
  { key: 'fluency', labelVi: 'Độ trôi chảy', labelEn: 'Fluency', color: 'bg-brand' },
  { key: 'grammar', labelVi: 'Ngữ pháp', labelEn: 'Grammar', color: 'bg-sky-500' },
  { key: 'vocabulary', labelVi: 'Từ vựng', labelEn: 'Vocabulary', color: 'bg-sun' },
  { key: 'speed', labelVi: 'Tốc độ nói', labelEn: 'Speaking Pace', color: 'bg-streak' },
  { key: 'coherence', labelVi: 'Mạch lạc', labelEn: 'Coherence', color: 'bg-coral' },
];

type SubView = 'overview' | 'analyzer' | 'vocab';

function TrendChartSvg({ timeline }: { timeline: ProgressTimelinePoint[] }) {
  if (timeline.length < 2) return null;
  const width = 320;
  const height = 112;
  const padX = 16;
  const padY = 14;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const pts = timeline.map((pt, idx) => {
    const x = padX + (idx / Math.max(1, timeline.length - 1)) * usableW;
    const y = padY + (1 - Math.min(100, Math.max(0, pt.overallScore)) / 100) * usableH;
    return { x, y, pt };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28 overflow-visible">
      {[25, 50, 75, 100].map((lvl) => {
        const y = padY + (1 - lvl / 100) * usableH;
        return (
          <line
            key={lvl}
            x1={padX}
            y1={y}
            x2={width - padX}
            y2={y}
            stroke="currentColor"
            className="text-line"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        );
      })}
      <polyline
        fill="none"
        stroke="#0066FF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      {pts.map((p, idx) => (
        <g key={p.pt.id}>
          <circle
            cx={p.x}
            cy={p.y}
            r="4.2"
            fill={p.pt.source === 'placement' ? '#FF6B35' : '#10B981'}
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          {(idx === 0 || idx === pts.length - 1 || idx === Math.floor(pts.length / 2)) && (
            <text x={p.x} y={height - 1} textAnchor="middle" className="fill-inkMuted text-[9px] font-semibold">
              {p.pt.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export const ProgressTab: React.FC<Props> = ({
  cefr,
  overallScore,
  skills,
  hasData,
  timeline,
  recurringMistakes,
  metrics,
  totalActiveMinutes,
  placements,
  history,
  vocabCards,
  onClearVocab,
  onDeleteVocabCard,
  providerSettings,
  speechAnalyses,
  onAnalysisComplete,
  onSelectHistoryEntry,
  onOpenSettings,
  onOpenPlacement,
  onOpenHistory,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [subView, setSubView] = useState<SubView>('overview');

  const vocabDist = useMemo(() => {
    const allVocabText = [
      ...vocabCards.map((c) => `${c.word} ${c.contextSentence}`),
      ...history.flatMap((h) => (h.transcript || []).filter((e) => e.role === 'user').map((e) => e.text)),
    ].join(' ');
    return estimateVocabDistribution(allVocabText);
  }, [vocabCards, history]);

  const maxDist = Math.max(1, ...Object.values(vocabDist));

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* Segmented Sub-Tab Switcher */}
      <div className="fluently-card p-1.5 grid grid-cols-3 gap-1">
        {[
          { id: 'overview' as SubView, icon: TrendingUp, vi: 'Tổng quan 6 kỹ năng', en: '6-Skill Overview' },
          { id: 'analyzer' as SubView, icon: AudioWaveform, vi: 'Tự phân tích nói', en: 'Speech Analyzer' },
          { id: 'vocab' as SubView, icon: BookOpen, vi: `Từ vựng (${vocabCards.length})`, en: `Vocab (${vocabCards.length})` },
        ].map((item) => {
          const Icon = item.icon;
          const active = subView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={`min-h-[42px] px-2 py-2 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                active ? 'bg-brand text-white shadow-sm' : 'text-inkMuted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isVi ? item.vi : item.en}</span>
            </button>
          );
        })}
      </div>

      {subView === 'overview' && (
        <>
          {/* KPI Summary Row */}
          <section className="grid grid-cols-3 gap-2.5">
            <div className="fluently-card p-3.5 text-center space-y-1">
              <div className="w-8 h-8 mx-auto rounded-xl bg-brand-soft text-brand flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <div className="text-xl font-extrabold text-brand tabular-nums">{hasData ? cefr : '—'}</div>
              <div className="text-[11px] font-semibold text-inkMuted">
                {hasData ? `${overallScore}/100` : isVi ? 'Chưa đo' : 'Unrated'}
              </div>
            </div>
            <div className="fluently-card p-3.5 text-center space-y-1">
              <div className="w-8 h-8 mx-auto rounded-xl bg-mint-soft text-mint flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div className="text-xl font-extrabold text-ink tabular-nums">
                {Math.max(totalActiveMinutes, metrics.totalMinutes)}m
              </div>
              <div className="text-[11px] font-semibold text-inkMuted">{isVi ? 'Tổng phút nói' : 'Active Mins'}</div>
            </div>
            <div className="fluently-card p-3.5 text-center space-y-1">
              <div className="w-8 h-8 mx-auto rounded-xl bg-streak-soft text-streak flex items-center justify-center">
                <Flame className="w-4 h-4" />
              </div>
              <div className="text-xl font-extrabold text-streak tabular-nums">{metrics.totalSessions}</div>
              <div className="text-[11px] font-semibold text-inkMuted">{isVi ? 'Buổi đã luyện' : 'Sessions'}</div>
            </div>
          </section>

          {/* 6-Skill Breakdown Card */}
          <section className="fluently-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-ink">
                {isVi ? 'Biểu đồ tiến bộ 6 kỹ năng nói' : '6 Core Speaking Skills'}
              </h3>
              <button
                type="button"
                onClick={onOpenPlacement}
                className="px-3 py-1.5 rounded-full bg-brand-soft text-brand text-xs font-extrabold flex items-center gap-1"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                {placements.length > 0 ? (isVi ? 'Đánh giá lại' : 'Re-test') : (isVi ? 'Đánh giá đầu vào' : 'Level Test')}
              </button>
            </div>

            <div className="space-y-3">
              {SKILL_META.map((s) => {
                const val = hasData ? skills[s.key] : 0;
                return (
                  <div key={s.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-inkBody">{isVi ? s.labelVi : s.labelEn}</span>
                      <span className="text-ink tabular-nums">{hasData ? `${val}/100` : '—'}</span>
                    </div>
                    <div className="h-2.5 w-full bg-cardMuted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${s.color}`}
                        style={{ width: `${Math.max(4, val)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {timeline.length >= 2 && (
              <div className="pt-3 border-t border-line space-y-2">
                <div className="text-xs font-bold text-inkMuted">
                  {isVi ? 'Xu hướng điểm tổng qua các buổi học' : 'Overall score trend'}
                </div>
                <TrendChartSvg timeline={timeline} />
              </div>
            )}
          </section>

          {/* Recurring Mistakes Bank */}
          <section className="fluently-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-extrabold text-ink flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-coral" />
                {isVi ? 'Ngân hàng lỗi lặp lại (Recurring Mistakes)' : 'Recurring Mistakes Bank'}
              </h3>
              <span className="text-xs font-bold text-inkMuted">{recurringMistakes.length}</span>
            </div>

            {recurringMistakes.length === 0 ? (
              <p className="text-xs text-inkMuted py-2">
                {isVi
                  ? 'Chưa ghi nhận lỗi lặp lại nào — hãy hoàn thành 1 buổi luyện nói hoặc bài Đánh giá đầu vào.'
                  : 'No recurring mistakes yet — complete a speaking session or placement test.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {recurringMistakes.slice(0, 5).map((m) => (
                  <div key={m.id} className="p-3.5 rounded-2xl bg-cardMuted/70 border border-line space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-coral">{m.pattern}</span>
                      <button
                        type="button"
                        onClick={() => speakText(m.betterVersion, 0.92)}
                        className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-[11px] font-bold flex items-center gap-1 shrink-0"
                      >
                        <Volume2 className="w-3 h-3" /> {isVi ? 'Nghe chuẩn' : 'Listen'}
                      </button>
                    </div>
                    <p className="text-xs text-inkMuted line-through">“{m.latestExample}”</p>
                    <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      → “{m.betterVersion}”
                    </p>
                    <p className="text-xs text-inkBody">{m.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Session History Trigger */}
          <button
            type="button"
            onClick={onOpenHistory}
            className="fluently-card w-full p-4 flex items-center justify-between hover:border-brand/40 transition"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
                <History className="w-4 h-4" />
              </span>
              <div className="text-left">
                <div className="text-sm font-extrabold text-ink">
                  {isVi ? 'Lịch sử tất cả buổi luyện nói' : 'Full Session History'}
                </div>
                <div className="text-xs text-inkMuted">
                  {isVi ? `${history.length} buổi đã lưu trên thiết bị` : `${history.length} saved sessions`}
                </div>
              </div>
            </div>
            <span className="text-xs font-extrabold text-brand">{isVi ? 'Mở →' : 'Open →'}</span>
          </button>
        </>
      )}

      {subView === 'analyzer' && (
        <AnalyzerTab
          settings={providerSettings}
          analyses={speechAnalyses}
          historyEntries={history}
          onAnalysisComplete={onAnalysisComplete}
          onSelectHistoryEntry={onSelectHistoryEntry}
          onOpenSettings={onOpenSettings}
        />
      )}

      {subView === 'vocab' && (
        <div className="space-y-4">
          {/* CEFR A1-C2 Vocabulary Library Distribution */}
          <section className="fluently-card p-5 space-y-3">
            <h3 className="text-sm sm:text-base font-extrabold text-ink">
              {isVi ? 'Thư viện từ vựng chủ động theo bậc A1–C2' : 'Active Vocabulary Library (A1–C2)'}
            </h3>
            <div className="grid grid-cols-6 gap-2 items-end h-24 pt-2">
              {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((lvl) => {
                const cnt = vocabDist[lvl] || 0;
                const pct = Math.max(12, Math.round((cnt / maxDist) * 100));
                return (
                  <div key={lvl} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[10px] font-bold text-inkMuted tabular-nums">{cnt}</span>
                    <div className="w-full max-w-[34px] bg-cardMuted rounded-t-xl overflow-hidden flex items-end h-16">
                      <div className="w-full rounded-t-xl bg-brand" style={{ height: `${pct}%` }} />
                    </div>
                    <span className="text-[11px] font-extrabold text-inkBody">{lvl}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <VocabCardList
            cards={vocabCards}
            onClear={onClearVocab}
            onDeleteCard={onDeleteVocabCard}
          />
        </div>
      )}
    </div>
  );
};
