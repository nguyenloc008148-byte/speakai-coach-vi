import React, { useEffect, useRef, useState } from 'react';
import {
  AuthUserProfile,
  DailyGoalMinutes,
  OnboardingProfile,
  SpeechSpeed,
  ThemeMode,
  VocabCard,
} from '../types';
import { AudioBoostSettings } from '../utils/audio-boost';
import {
  TUTOR_VOICE_PROFILES,
  TutorVoiceProfile,
  getTutorVoiceProfile,
  prefetchTutorVoice,
  previewTutorVoice,
  stopVoicePreview,
} from '../services/voice-preview';
import { buildAnki, speakText } from '../utils/exporters';
import {
  ChevronRight,
  X,
  Volume2,
  Square,
  Loader2,
  Download,
  Upload,
  Trash2,
  Check,
  Moon,
  Sun,
} from 'lucide-react';

interface Props {
  hasApiKey: boolean;
  geminiApiKey: string | null;
  authUser: AuthUserProfile | null;
  onboarding: OnboardingProfile;
  voice: string;
  audioBoost: AudioBoostSettings;
  dailyGoalMinutes: DailyGoalMinutes;
  themeMode: ThemeMode;
  vocabCards: VocabCard[];
  onOpenApiKeyWizard: () => void;
  onOpenAuth: () => void;
  onUpdateOnboarding: (next: OnboardingProfile) => void;
  onSelectVoice: (voice: string) => void;
  onUpdateAudioBoost: (next: AudioBoostSettings) => void;
  onChangeDailyGoal: (minutes: DailyGoalMinutes) => void;
  onOpenOnboarding: () => void;
  onOpenPlacement: () => void;
  onToggleTheme: (mode: ThemeMode) => void;
  onDeleteVocabCard: (id: string) => void;
  onPracticeSavedVocab?: () => void;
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

const SPEEDS: SpeechSpeed[] = [0.8, 0.9, 1.0, 1.15];

export const MoreSettingsTab: React.FC<Props> = ({
  hasApiKey,
  geminiApiKey,
  authUser,
  onboarding,
  voice,
  audioBoost,
  dailyGoalMinutes,
  themeMode,
  vocabCards,
  onOpenApiKeyWizard,
  onOpenAuth,
  onUpdateOnboarding,
  onSelectVoice,
  onUpdateAudioBoost,
  onChangeDailyGoal,
  onOpenOnboarding,
  onOpenPlacement,
  onToggleTheme,
  onDeleteVocabCard,
  onPracticeSavedVocab,
  onExportBackup,
  onImportBackup,
  onWipeAllData,
}) => {
  const [openSheet, setOpenSheet] = useState<
    null | 'tutor' | 'goal' | 'personalize' | 'vocab' | 'backup'
  >(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [previewVoiceId, setPreviewVoiceId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (openSheet !== 'tutor') {
      stopVoicePreview();
      setPreviewVoiceId(null);
      setPreviewState('idle');
      setPreviewNotice(null);
    } else if (geminiApiKey) {
      void prefetchTutorVoice(voice || TUTOR_VOICE_PROFILES[0].id, geminiApiKey, onboarding.speechSpeed);
    }
  }, [openSheet, geminiApiKey, voice, onboarding.speechSpeed]);

  useEffect(() => {
    return () => {
      stopVoicePreview();
    };
  }, []);

  const activeVoiceProfile = getTutorVoiceProfile(voice);

  const handleSelectVoiceProfile = (profile: TutorVoiceProfile) => {
    onSelectVoice(profile.id);
    onUpdateOnboarding({
      ...onboarding,
      tutorName: profile.displayName,
      tutorGender: profile.gender,
    });
  };

  const handleTogglePreview = (profile: TutorVoiceProfile) => {
    if (previewVoiceId === profile.id && previewState !== 'idle') {
      stopVoicePreview();
      setPreviewVoiceId(null);
      setPreviewState('idle');
      return;
    }

    setPreviewVoiceId(profile.id);
    setPreviewNotice(null);
    void previewTutorVoice({
      voiceId: profile.id,
      speechSpeed: onboarding.speechSpeed,
      gain: audioBoost.aiVolumeGain,
      geminiApiKey,
      onStateChange: (st) => {
        setPreviewState(st);
        if (st === 'idle') {
          setPreviewVoiceId((curr) => (curr === profile.id ? null : curr));
        }
      },
      onNotice: (note) => setPreviewNotice(note),
    });
  };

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
              <p className="text-[11px] text-inkMuted truncate">
                {activeVoiceProfile.displayName} ({activeVoiceProfile.id}) • {onboarding.speechSpeed}x • {Math.round(audioBoost.aiVolumeGain * 100)}%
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

            {/* Voice Cards with Live Audio Preview */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-inkMuted uppercase">
                  Chọn giọng gia sư AI
                </p>
                <span className="text-[11px] font-semibold text-inkMuted">
                  Bấm để nghe thử
                </span>
              </div>

              <div className="space-y-2">
                {TUTOR_VOICE_PROFILES.map((profile) => {
                  const selected = activeVoiceProfile.id === profile.id;
                  const isThisLoading = previewVoiceId === profile.id && previewState === 'loading';
                  const isThisPlaying = previewVoiceId === profile.id && previewState === 'playing';

                  return (
                    <div
                      key={profile.id}
                      className={`w-full rounded-2xl border p-3 flex items-center justify-between gap-2.5 transition ${
                        selected
                          ? 'bg-brand-soft/80 border-brand shadow-sm'
                          : 'bg-cardMuted/50 border-line hover:border-brand/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectVoiceProfile(profile)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                      >
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                            selected
                              ? 'bg-brand border-brand text-white'
                              : 'bg-card border-line text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-extrabold text-ink truncate">
                              {profile.displayName}
                            </span>
                            <span className="text-[10px] font-bold text-inkMuted">
                              ({profile.id})
                            </span>
                            {profile.recommended && (
                              <span className="px-1.5 py-0.5 rounded-full bg-brand text-white text-[9px] font-extrabold shrink-0">
                                Khuyên dùng
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-inkMuted truncate mt-0.5">
                            {profile.traitsVi}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTogglePreview(profile)}
                        aria-label={
                          isThisPlaying
                            ? `Dừng nghe thử giọng ${profile.displayName}`
                            : `Nghe thử giọng ${profile.displayName}`
                        }
                        className={`min-h-[34px] px-2.5 rounded-full border text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
                          isThisPlaying || isThisLoading
                            ? 'bg-brand text-white border-brand shadow-sm'
                            : 'bg-card text-brand border-line hover:border-brand/50'
                        }`}
                      >
                        {isThisLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang tải</span>
                          </>
                        ) : isThisPlaying ? (
                          <>
                            <span className="flex items-center gap-0.5 h-3" aria-hidden="true">
                              <span className="w-0.5 h-2 bg-current rounded-full animate-pulse" />
                              <span className="w-0.5 h-3 bg-current rounded-full animate-pulse" />
                              <span className="w-0.5 h-1.5 bg-current rounded-full animate-pulse" />
                            </span>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Dừng</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Nghe thử</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {previewNotice && (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-xl px-3 py-2 leading-snug">
                  {previewNotice}
                </p>
              )}
            </div>

            {/* Speech Speed (0.8x / 0.9x / 1.0x / 1.15x) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-inkMuted uppercase">Tốc độ nói của gia sư</p>
                <span className="text-xs font-extrabold text-brand tabular-nums">
                  {onboarding.speechSpeed}x
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onUpdateOnboarding({ ...onboarding, speechSpeed: spd })}
                    className={`min-h-[40px] rounded-xl border text-xs font-extrabold tabular-nums transition ${
                      onboarding.speechSpeed === spd
                        ? 'bg-brand text-white border-brand shadow-sm'
                        : 'bg-cardMuted border-line text-inkBody'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* AI Volume Boost Slider (100% - 300%) + Android Speakerphone Mode */}
            <div className="rounded-2xl bg-cardMuted/60 border border-line p-3.5 space-y-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-brand shrink-0" />
                    <p className="text-xs font-extrabold text-ink">Âm lượng AI (100% – 300%)</p>
                  </div>
                  <span className="text-xs font-extrabold text-brand tabular-nums">
                    {Math.round(audioBoost.aiVolumeGain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={300}
                  step={10}
                  value={Math.round(audioBoost.aiVolumeGain * 100)}
                  onChange={(e) =>
                    onUpdateAudioBoost({
                      ...audioBoost,
                      aiVolumeGain: Number(e.target.value) / 100,
                    })
                  }
                  aria-label="Âm lượng AI (100% – 300%)"
                  className="w-full accent-brand cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-semibold text-inkMuted tabular-nums">
                  <span>100%</span>
                  <span>180% (Chống rè)</span>
                  <span>300%</span>
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-ink leading-snug">
                    Loa ngoài to rõ (Khuyên dùng khi không đeo tai nghe)
                  </p>
                  <p className="text-[11px] text-inkMuted mt-0.5 leading-snug">
                    Tạm nhả micro khi AI nói để Android phát qua loa ngoài chính to rõ gấp 3–4 lần.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioBoost.speakerphonePriority}
                  aria-label="Loa ngoài to rõ (Khuyên dùng khi không đeo tai nghe)"
                  onClick={() =>
                    onUpdateAudioBoost({
                      ...audioBoost,
                      speakerphonePriority: !audioBoost.speakerphonePriority,
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    audioBoost.speakerphonePriority
                      ? 'bg-brand'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      audioBoost.speakerphonePriority ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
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
              <div className="grid grid-cols-2 gap-2">
                {onPracticeSavedVocab && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSheet(null);
                      onPracticeSavedVocab();
                    }}
                    className="min-h-[44px] rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 px-3"
                  >
                    <span>▶ Luyện nói ôn từ</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadAnki}
                  className={`${onPracticeSavedVocab ? '' : 'col-span-2'} min-h-[44px] rounded-2xl bg-brand text-white text-xs font-extrabold flex items-center justify-center gap-1.5 px-3`}
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Anki (.csv)</span>
                </button>
              </div>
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-extrabold text-ink">{card.word}</p>
                        {card.phonetic && (
                          <span className="text-[11px] font-semibold text-brand">{card.phonetic}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => speakText(card.word, 0.9)}
                          aria-label={`Nghe phát âm ${card.word}`}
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
