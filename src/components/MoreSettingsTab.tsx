import React, { useRef, useState } from 'react';
import {
  AuthUserProfile,
  DailyGoalMinutes,
  OnboardingProfile,
  SpeechSpeed,
  ThemeMode,
  VocabCard,
} from '../types';
import { GEMINI_VOICES } from '../services/providers';
import { buildAnki, speakText } from '../utils/exporters';
import {
  ChevronRight,
  X,
  Volume2,
  Download,
  Upload,
  Trash2,
  Check,
  Moon,
  Sun,
} from 'lucide-react';

interface Props {
  hasApiKey: boolean;
  authUser: AuthUserProfile | null;
  onboarding: OnboardingProfile;
  voice: string;
  dailyGoalMinutes: DailyGoalMinutes;
  themeMode: ThemeMode;
  vocabCards: VocabCard[];
  onOpenApiKeyWizard: () => void;
  onOpenAuth: () => void;
  onUpdateOnboarding: (next: OnboardingProfile) => void;
  onSelectVoice: (voice: string) => void;
  onChangeDailyGoal: (minutes: DailyGoalMinutes) => void;
  onOpenOnboarding: () => void;
  onOpenPlacement: () => void;
  onToggleTheme: (mode: ThemeMode) => void;
  onDeleteVocabCard: (id: string) => void;
  onExportBackup: (includeApiKeys: boolean) => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onWipeAllData: () => void;
}

const DAILY_GOAL_OPTIONS: Array<{
  minutes: DailyGoalMinutes;
  title: string;
  subtitle: string;
  badge?: string;
}> = [
  { minutes: 5, title: '5 phút / ngày', subtitle: 'Nhẹ nhàng — Khởi động mỗi ngày' },
  { minutes: 7, title: '7 phút / ngày', subtitle: 'Khởi đầu tốt — Duy trì phản xạ' },
  { minutes: 10, title: '10 phút / ngày', subtitle: 'Cam kết — Tiến bộ rõ rệt', badge: 'Phổ biến' },
  { minutes: 14, title: '14 phút / ngày', subtitle: 'Tăng tốc — Bứt phá nhanh nhất' },
];

const SPEEDS: SpeechSpeed[] = [0.7, 0.85, 1.0, 1.15];

export const MoreSettingsTab: React.FC<Props> = ({
  hasApiKey,
  authUser,
  onboarding,
  voice,
  dailyGoalMinutes,
  themeMode,
  vocabCards,
  onOpenApiKeyWizard,
  onOpenAuth,
  onUpdateOnboarding,
  onSelectVoice,
  onChangeDailyGoal,
  onOpenOnboarding,
  onOpenPlacement,
  onToggleTheme,
  onDeleteVocabCard,
  onExportBackup,
  onImportBackup,
  onWipeAllData,
}) => {
  const [openSheet, setOpenSheet] = useState<
    null | 'tutor' | 'goal' | 'personalize' | 'vocab' | 'backup'
  >(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadAnki = () => {
    const csv = buildAnki(vocabCards);
    const blob = new Blob([csv], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SpeakAI_Anki_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = onImportBackup(text);
    setBackupMsg(res.message);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <header className="pt-1">
        <h1 className="text-xl font-extrabold text-ink tracking-tight">Thêm</h1>
      </header>

      {/* GROUP 1: API KEY & ACCOUNT */}
      <section className="fluently-card overflow-hidden divide-y divide-line">
        <button
          type="button"
          onClick={onOpenApiKeyWizard}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">🔑</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Khóa AI (API Key)</p>
              <p className="text-[11px] text-inkMuted">Google Gemini miễn phí</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                hasApiKey
                  ? 'bg-mint-soft text-emerald-700 dark:text-emerald-300'
                  : 'bg-coral-soft text-rose-700 dark:text-rose-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${hasApiKey ? 'bg-mint' : 'bg-coral'}`} />
              {hasApiKey ? 'Đã kết nối' : 'Chưa gắn'}
            </span>
            <ChevronRight className="w-4 h-4 text-inkMuted" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAuth}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">👤</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Tài khoản & Đồng bộ Cloud</p>
              <p className="text-[11px] text-inkMuted truncate">
                {authUser && !authUser.isGuest
                  ? authUser.email || authUser.displayName || 'Đã đồng bộ'
                  : 'Chế độ Khách • Lưu trên máy'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>
      </section>

      {/* GROUP 2: LEARNING PREFERENCES */}
      <section className="fluently-card overflow-hidden divide-y divide-line">
        <button
          type="button"
          onClick={() => setOpenSheet('tutor')}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">🧑‍🏫</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Tùy biến Gia sư AI</p>
              <p className="text-[11px] text-inkMuted">
                {onboarding.tutorName} • Giọng {voice} • {onboarding.speechSpeed}x
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setOpenSheet('goal')}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">🎯</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Mục tiêu nói mỗi ngày</p>
              <p className="text-[11px] text-inkMuted">{dailyGoalMinutes} phút / ngày</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setOpenSheet('personalize')}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">🧭</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Cá nhân hóa & Khảo sát lại</p>
              <p className="text-[11px] text-inkMuted">Sở thích & bài kiểm tra đầu vào</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>
      </section>

      {/* GROUP 3: APPEARANCE, VOCAB & BACKUP */}
      <section className="fluently-card overflow-hidden divide-y divide-line">
        <div className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">🎨</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Giao diện Fluently</p>
              <p className="text-[11px] text-inkMuted">
                {themeMode === 'dark' ? 'Tối sâu Fluently (#0B0D14)' : 'Sáng tinh gọn (#F5F7FB)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleTheme(themeMode === 'dark' ? 'light' : 'dark')}
            aria-label="Chuyển giao diện Sáng/Tối"
            className={`min-h-[36px] px-3 rounded-full border text-xs font-extrabold flex items-center gap-1.5 transition ${
              themeMode === 'dark'
                ? 'bg-brand text-white border-brand'
                : 'bg-cardMuted text-ink border-line'
            }`}
          >
            {themeMode === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{themeMode === 'dark' ? 'Tối' : 'Sáng'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpenSheet('vocab')}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">📚</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Sổ tay từ vựng / Xuất Anki</p>
              <p className="text-[11px] text-inkMuted">{vocabCards.length} từ đã lưu</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setBackupMsg(null);
            setOpenSheet('backup');
          }}
          className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-cardMuted/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg">💾</span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Sao lưu / Khôi phục JSON</p>
              <p className="text-[11px] text-inkMuted">Chuyển dữ liệu sang máy khác</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>
      </section>

      {/* SHEET: TUTOR CUSTOMIZATION */}
      {openSheet === 'tutor' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-5 shadow-fluently-lg max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Tùy biến Gia sư AI</h3>
              <button
                type="button"
                onClick={() => setOpenSheet(null)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Gender */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-inkMuted uppercase">Giới tính gia sư</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'female', label: 'Nữ (Chloe / Maya)' },
                    { id: 'male', label: 'Nam (Leo / Ryan)' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onUpdateOnboarding({
                        ...onboarding,
                        tutorGender: g.id,
                        tutorName: g.id === 'female' ? 'Chloe' : 'Leo',
                      })
                    }
                    className={`min-h-[44px] rounded-2xl border text-xs font-extrabold transition ${
                      onboarding.tutorGender === g.id
                        ? 'bg-brand-soft border-brand text-brand'
                        : 'bg-cardMuted border-line text-inkBody'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Voice with Speaker Preview */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-inkMuted uppercase">Giọng đọc (bấm loa nghe thử)</p>
              <div className="grid grid-cols-2 gap-2">
                {GEMINI_VOICES.map((v) => {
                  const active = voice === v;
                  return (
                    <div
                      key={v}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-2xl border transition ${
                        active
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-cardMuted/60 border-line text-ink'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectVoice(v)}
                        className="text-xs font-extrabold flex-1 text-left"
                      >
                        {v}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            `Hi! I'm ${v}, your AI English speaking tutor. Let's practice today!`,
                            onboarding.speechSpeed,
                          )
                        }
                        aria-label={`Nghe thử giọng ${v}`}
                        className="w-7 h-7 rounded-full bg-card border border-line text-brand flex items-center justify-center"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Speech Speed */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-inkMuted uppercase">Tốc độ nói của gia sư</p>
              <div className="grid grid-cols-4 gap-2">
                {SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onUpdateOnboarding({ ...onboarding, speechSpeed: spd })}
                    className={`min-h-[42px] rounded-xl border text-xs font-extrabold transition ${
                      onboarding.speechSpeed === spd
                        ? 'bg-brand text-white border-brand'
                        : 'bg-cardMuted border-line text-inkBody'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* Correction Style */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-inkMuted uppercase">Phong cách sửa lỗi</p>
              <div className="space-y-2">
                {(
                  [
                    {
                      id: 'gentle_end_of_turn',
                      title: 'Sửa nhẹ nhàng ngay sau lượt nói',
                      desc: 'Hiển thị thẻ sửa lỗi gọn gàng không ngắt mạch',
                    },
                    {
                      id: 'end_of_session_summary',
                      title: 'Tổng hợp sửa lỗi cuối buổi',
                      desc: 'Giữ cuộc trò chuyện trôi chảy 100% như người bản xứ',
                    },
                  ] as const
                ).map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => onUpdateOnboarding({ ...onboarding, correctionStyle: style.id })}
                    className={`w-full p-3.5 rounded-2xl border text-left transition ${
                      onboarding.correctionStyle === style.id
                        ? 'bg-brand-soft border-brand'
                        : 'bg-cardMuted/50 border-line'
                    }`}
                  >
                    <p className="text-xs font-extrabold text-ink">{style.title}</p>
                    <p className="text-[11px] text-inkMuted mt-0.5">{style.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHEET: DAILY GOAL (4 FLUENTLY OPTIONS) */}
      {openSheet === 'goal' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-ink">Mục tiêu nói mỗi ngày</h3>
                <p className="text-xs text-inkMuted">Chọn nhịp độ phù hợp với lịch của bạn</p>
              </div>
              <button
                type="button"
                onClick={() => setOpenSheet(null)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {DAILY_GOAL_OPTIONS.map((opt) => {
                const active = dailyGoalMinutes === opt.minutes;
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => {
                      onChangeDailyGoal(opt.minutes);
                      setOpenSheet(null);
                    }}
                    className={`w-full p-4 rounded-2xl border flex items-center justify-between text-left transition ${
                      active
                        ? 'bg-brand-soft border-brand'
                        : 'bg-cardMuted/50 border-line hover:border-brand/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-extrabold text-ink">{opt.title}</p>
                        {opt.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[10px] font-extrabold">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-inkMuted mt-0.5">{opt.subtitle}</p>
                    </div>
                    {active && (
                      <div className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SHEET: PERSONALIZE & RETAKE */}
      {openSheet === 'personalize' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-3 shadow-fluently-lg">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-extrabold text-ink">Cá nhân hóa & Khảo sát lại</h3>
              <button
                type="button"
                onClick={() => setOpenSheet(null)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpenSheet(null);
                onOpenOnboarding();
              }}
              className="w-full p-4 rounded-2xl bg-cardMuted/70 border border-line text-left flex items-center justify-between"
            >
              <div>
                <p className="text-sm font-extrabold text-ink">Cập nhật sở thích & mục tiêu</p>
                <p className="text-xs text-inkMuted">Chỉnh lại chủ đề yêu thích để AI dẫn dắt đúng gu</p>
              </div>
              <ChevronRight className="w-4 h-4 text-inkMuted" />
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenSheet(null);
                onOpenPlacement();
              }}
              className="w-full p-4 rounded-2xl bg-brand-soft border border-brand/25 text-left flex items-center justify-between"
            >
              <div>
                <p className="text-sm font-extrabold text-brand">Làm lại bài kiểm tra đầu vào</p>
                <p className="text-xs text-inkMuted">Đo lại trình độ CEFR (A1–C2) trong 4 phút</p>
              </div>
              <ChevronRight className="w-4 h-4 text-brand" />
            </button>
          </div>
        </div>
      )}

      {/* SHEET: VOCABULARY & ANKI EXPORT */}
      {openSheet === 'vocab' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-4 shadow-fluently-lg max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Sổ tay từ vựng ({vocabCards.length})</h3>
              <button
                type="button"
                onClick={() => setOpenSheet(null)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {vocabCards.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadAnki}
                className="w-full min-h-[44px] rounded-2xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Xuất file Anki (.csv)</span>
              </button>
            )}

            {vocabCards.length === 0 ? (
              <p className="text-xs text-inkMuted text-center py-6">
                Chưa có từ vựng nào được lưu. Trong lúc gọi hoặc xem báo cáo, bấm lưu từ hay để ôn tập!
              </p>
            ) : (
              <div className="space-y-2.5">
                {vocabCards.map((card) => (
                  <div
                    key={card.id}
                    className="p-3.5 rounded-2xl bg-cardMuted/60 border border-line flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-extrabold text-ink">{card.word}</p>
                        <button
                          type="button"
                          onClick={() => speakText(card.word, 0.9)}
                          className="text-brand"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-inkBody mt-0.5">{card.definition}</p>
                      {card.contextSentence && (
                        <p className="text-[11px] text-inkMuted italic mt-1">"{card.contextSentence}"</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteVocabCard(card.id)}
                      className="p-1.5 text-inkMuted hover:text-coral"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SHEET: BACKUP / RESTORE JSON */}
      {openSheet === 'backup' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card rounded-t-[28px] border-t border-line p-5 pb-8 space-y-3 shadow-fluently-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Sao lưu & Khôi phục JSON</h3>
              <button
                type="button"
                onClick={() => setOpenSheet(null)}
                className="w-9 h-9 rounded-full bg-cardMuted text-inkMuted flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {backupMsg && (
              <div className="p-3 rounded-2xl bg-brand-soft text-brand text-xs font-bold">
                {backupMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => onExportBackup(false)}
              className="w-full min-h-[48px] rounded-2xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Tải bản sao lưu (không kèm API Key)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] rounded-2xl bg-cardMuted border border-line text-ink text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Khôi phục từ file JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                if (window.confirm('Xóa toàn bộ dữ liệu học và API Key trên thiết bị này?')) {
                  setOpenSheet(null);
                  onWipeAllData();
                }
              }}
              className="w-full min-h-[44px] rounded-2xl bg-coral-soft text-coral text-xs font-extrabold flex items-center justify-center gap-2 mt-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Xóa toàn bộ dữ liệu máy</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
