import React, { useState } from 'react';
import { InterviewConfig, InterviewType, SpeechSpeed, TargetLevel } from '../types';
import { INTERVIEW_PRESETS } from '../services/interview-presets';
import { useLang } from '../i18n/store';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Eraser,
  ShieldCheck,
  Sparkles,
  Gauge,
} from 'lucide-react';

interface Props {
  config: InterviewConfig;
  onChange: (next: InterviewConfig) => void;
  disabled?: boolean;
}

export const InterviewSetupPanel: React.FC<Props> = ({ config, onChange, disabled = false }) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';
  const [expanded, setExpanded] = useState(true);

  const patch = (partial: Partial<InterviewConfig>) => {
    onChange({ ...config, ...partial });
  };

  const applyPreset = (presetId: string) => {
    const found = INTERVIEW_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onChange({ ...found.config, presetId: found.id });
  };

  return (
    <div className="w-full max-w-2xl bg-slate-900/90 border border-indigo-500/35 rounded-2xl p-3.5 sm:p-4 shadow-lg text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/35 flex items-center justify-center text-indigo-300 shrink-0">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              {isVi ? 'Thiết lập Phỏng vấn theo Vị trí & JD' : 'Custom Job Interview Setup (JD + STAR)'}
            </h3>
            <p className="text-xs text-slate-400 truncate">
              {config.position || (isVi ? 'Chọn mẫu nhanh hoặc dán JD bên dưới' : 'Pick a quick preset or paste a JD')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 transition shrink-0"
          aria-label={expanded ? 'Collapse' : 'Expand'}
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* 1-tap quick presets */}
      <div className="mt-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 mb-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isVi ? 'Bộ mẫu luyện nhanh (bấm để điền sẵn):' : 'Quick-Start Presets:'}</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {INTERVIEW_PRESETS.map((preset) => {
            const active = config.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => applyPreset(preset.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition disabled:opacity-50 ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                    : 'bg-slate-950/80 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              >
                {isVi ? preset.labelVi : preset.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-3">
          {/* Position */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {isVi ? 'Vị trí ứng tuyển' : 'Target Position'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={config.position}
              onChange={(e) => patch({ position: e.target.value, presetId: undefined })}
              placeholder={isVi ? 'VD: Digital Marketing Executive, Account Executive...' : 'e.g. Digital Marketing Specialist'}
              className="w-full min-h-[44px] bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none disabled:opacity-60"
            />
          </div>

          {/* JD textarea with quick clear */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-semibold text-slate-300">
                {isVi ? 'Mô tả công việc (JD) dán vào' : 'Job Description (JD)'}
              </label>
              {config.jobDescription.trim().length > 0 && !disabled && (
                <button
                  type="button"
                  onClick={() => patch({ jobDescription: '', presetId: undefined })}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition"
                >
                  <Eraser className="w-3 h-3" />
                  {isVi ? 'Xóa nhanh' : 'Clear'}
                </button>
              )}
            </div>
            <textarea
              rows={3}
              disabled={disabled}
              value={config.jobDescription}
              onChange={(e) => patch({ jobDescription: e.target.value, presetId: undefined })}
              placeholder={
                isVi
                  ? 'Dán yêu cầu công việc (JD) vào đây để AI hỏi đúng chuyên môn...'
                  : 'Paste key responsibilities and requirements here...'
              }
              className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none resize-y disabled:opacity-60"
            />
          </div>

          {/* Experience summary (optional) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {isVi ? 'Tóm tắt kinh nghiệm / điểm mạnh (tùy chọn)' : 'Your Experience / Strengths (Optional)'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={config.experienceSummary}
              onChange={(e) => patch({ experienceSummary: e.target.value })}
              placeholder={
                isVi
                  ? 'VD: 2 năm chạy Meta/Google Ads, từng tăng ROAS 30%...'
                  : 'e.g. 2 years in B2B sales, exceeded quarterly targets...'
              }
              className="w-full min-h-[44px] bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none disabled:opacity-60"
            />
          </div>

          {/* 3-column selectors: Interview Type, Target Level, AI Speech Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {isVi ? 'Loại phỏng vấn' : 'Interview Round'}
              </label>
              <select
                disabled={disabled}
                value={config.interviewType}
                onChange={(e) => patch({ interviewType: e.target.value as InterviewType })}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 outline-none disabled:opacity-60"
              >
                <option value="hr_screening">{isVi ? 'HR vòng đầu' : 'HR Screening'}</option>
                <option value="technical_domain">{isVi ? 'Chuyên môn' : 'Domain / Technical'}</option>
                <option value="behavioral_star">{isVi ? 'Behavioral (STAR)' : 'Behavioral (STAR)'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {isVi ? 'Trình độ mục tiêu' : 'Target Level'}
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(['B1', 'B2', 'C1'] as TargetLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    disabled={disabled}
                    onClick={() => patch({ targetLevel: lvl })}
                    className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
                      config.targetLevel === lvl
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-300 mb-1">
                <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                {isVi ? 'Tốc độ nói của AI' : 'AI Speech Speed'}
              </label>
              <select
                disabled={disabled}
                value={String(config.speechSpeed)}
                onChange={(e) => patch({ speechSpeed: Number(e.target.value) as SpeechSpeed })}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 outline-none disabled:opacity-60"
              >
                <option value="0.85">{isVi ? 'Chậm rõ (0.85x)' : 'Slow & Clear (0.85x)'}</option>
                <option value="1">{isVi ? 'Tự nhiên (1.0x)' : 'Natural (1.0x)'}</option>
                <option value="1.15">{isVi ? 'Nhanh (1.15x)' : 'Brisk (1.15x)'}</option>
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 flex items-start gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {isVi
                ? 'Thông tin JD được lưu cục bộ trên máy bạn. Không dán dữ liệu mật hoặc thông tin nội bộ công ty khi dùng API gói Free Tier.'
                : 'JD settings are saved locally on your device. Avoid pasting confidential company information when using Free Tier keys.'}
            </span>
          </p>
        </div>
      )}
    </div>
  );
};
