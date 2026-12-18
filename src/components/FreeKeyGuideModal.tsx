import React from 'react';
import { useLang } from '../i18n/store';
import {
  X,
  KeyRound,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onQuickSelectPreset?: (presetId: string) => void;
}

interface GuideProvider {
  presetId: string;
  badgeVi: string;
  badgeEn: string;
  badgeColor: string;
  nameEn: string;
  nameVi: string;
  quotaEn: string;
  quotaVi: string;
  keyUrl: string;
  keyPrefix: string;
  stepsEn: string[];
  stepsVi: string[];
}

const FREE_PROVIDERS: GuideProvider[] = [
  {
    presetId: 'google-gemini',
    badgeVi: '⭐ Khuyên dùng #1 (Thoại thời gian thực)',
    badgeEn: '⭐ #1 Recommended (Realtime Voice)',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    nameEn: '1. Google Gemini (Google AI Studio)',
    nameVi: '1. Google Gemini (Google AI Studio) — Thoại trực tiếp độ trễ thấp',
    quotaEn: 'Free Daily Recurring Quota • No Credit Card Required • Supports Native Live Audio',
    quotaVi: 'Hạn mức miễn phí làm mới mỗi ngày • Không cần thẻ tín dụng • Hỗ trợ Gemini Live Audio',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPrefix: 'AIzaSy... / AQ.Ab8...',
    stepsEn: [
      'Open aistudio.google.com/apikey and sign in with a personal Gmail account (without billing enabled).',
      'Click "Create API key" and copy the generated key (starts with AIzaSy... or AQ.Ab8...).',
      'Tap "Quick Setup" below, paste your key (you can add multiple keys on separate lines for auto-rotation), and save.',
    ],
    stepsVi: [
      'Mở trang aistudio.google.com/apikey và đăng nhập bằng Gmail cá nhân (không gắn thẻ thanh toán).',
      'Bấm "Create API key" và sao chép mã khóa (bắt đầu bằng AIzaSy... hoặc AQ.Ab8...).',
      'Bấm "Cài đặt nhanh" bên dưới, dán key vào (có thể dán nhiều key mỗi dòng 1 key để tự động xoay vòng khi gặp lỗi 429) rồi Lưu.',
    ],
  },
  {
    presetId: 'groq',
    badgeVi: '⚡ Siêu nhanh — Dự phòng cực ổn định',
    badgeEn: '⚡ Ultra-Fast Free Daily Quota',
    badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    nameEn: '2. Groq Cloud (Llama 3.3 70B)',
    nameVi: '2. Groq Cloud (Llama 3.3 70B) — Tốc độ phản hồi cực nhanh',
    quotaEn: 'Free Daily Quota (up to 14,400 req/day) • Browser Voice (STT→AI→TTS) + Reports',
    quotaVi: 'Miễn phí hàng ngày (tới 14.400 lượt/ngày) • Chạy chế độ dự phòng STT → AI → TTS & Báo cáo',
    keyUrl: 'https://console.groq.com/keys',
    keyPrefix: 'gsk_...',
    stepsEn: [
      'Open console.groq.com/keys and sign in with Google or GitHub.',
      'Click "Create API Key", enter a name (e.g. SpeakAI), and submit.',
      'Copy the key starting with gsk_... and tap "Quick Setup" below.',
    ],
    stepsVi: [
      'Truy cập console.groq.com/keys và đăng nhập bằng Google hoặc GitHub.',
      'Bấm "Create API Key", đặt tên tùy ý (VD: SpeakAI) rồi bấm Submit.',
      'Sao chép key bắt đầu bằng gsk_... và bấm "Cài đặt nhanh" bên dưới.',
    ],
  },
  {
    presetId: 'openrouter',
    badgeVi: '🆓 Nhiều model miễn phí (:free)',
    badgeEn: '🆓 25+ Free Models (:free)',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    nameEn: '3. OpenRouter (Free Tier Models)',
    nameVi: '3. OpenRouter — Bộ định tuyến model miễn phí (:free)',
    quotaEn: 'Free daily quota on openrouter/free and :free models (no card required)',
    quotaVi: 'Dùng miễn phí các model có đuôi :free hoặc openrouter/free mà không cần nạp tiền',
    keyUrl: 'https://openrouter.ai/keys',
    keyPrefix: 'sk-or-v1-...',
    stepsEn: [
      'Go to openrouter.ai/keys and sign in with Google or GitHub.',
      'Click "Create Key" and copy your sk-or-v1-... token.',
      'Tap "Quick Setup" below to use openrouter/free automatically.',
    ],
    stepsVi: [
      'Mở openrouter.ai/keys và đăng nhập bằng Google hoặc GitHub.',
      'Bấm "Create Key" và sao chép mã sk-or-v1-...',
      'Bấm "Cài đặt nhanh" bên dưới — hệ thống tự chọn openrouter/free.',
    ],
  },
  {
    presetId: 'cerebras',
    badgeVi: '🚀 1.000.000 token miễn phí/ngày',
    badgeEn: '🚀 1,000,000 Free Tokens / Day',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    nameEn: '4. Cerebras Cloud (1M Free Tokens Daily)',
    nameVi: '4. Cerebras Cloud — 1 triệu token miễn phí mỗi ngày',
    quotaEn: '1 Million Free Tokens Every Day • Fast Llama 3.3 70B Inference',
    quotaVi: 'Làm mới 1.000.000 token miễn phí mỗi ngày • Phản hồi Llama 3.3 70B tức thì',
    keyUrl: 'https://cloud.cerebras.ai',
    keyPrefix: 'csk-...',
    stepsEn: [
      'Visit cloud.cerebras.ai and sign up for a free account.',
      'Open "API Keys" and generate a new key (starts with csk-...).',
      'Tap "Quick Setup" below.',
    ],
    stepsVi: [
      'Mở cloud.cerebras.ai và đăng ký tài khoản miễn phí.',
      'Vào mục "API Keys" tạo key mới (bắt đầu bằng csk-...).',
      'Bấm "Cài đặt nhanh" bên dưới.',
    ],
  },
  {
    presetId: 'github-models',
    badgeVi: '🐙 GPT-4o-mini miễn phí qua GitHub',
    badgeEn: '🐙 Free GPT-4o-mini with GitHub',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    nameEn: '5. GitHub Models (Free GPT-4o-mini Quota)',
    nameVi: '5. GitHub Models — Dùng GPT-4o-mini miễn phí với tài khoản GitHub',
    quotaEn: 'Free daily rate-limited access to GPT-4o-mini with a GitHub account',
    quotaVi: 'Truy cập miễn phí hàng ngày GPT-4o-mini chỉ cần tài khoản GitHub',
    keyUrl: 'https://github.com/settings/tokens',
    keyPrefix: 'ghp_... / github_pat_...',
    stepsEn: [
      'Open github.com/settings/tokens and generate a Personal Access Token.',
      'Copy your token (starts with ghp_ or github_pat_).',
      'Tap "Quick Setup" below.',
    ],
    stepsVi: [
      'Mở github.com/settings/tokens và tạo một Personal Access Token.',
      'Sao chép token (ghp_ hoặc github_pat_).',
      'Bấm "Cài đặt nhanh" bên dưới.',
    ],
  },
];

export const FreeKeyGuideModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onQuickSelectPreset,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
      <div className="bg-surface border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {isVi
                  ? 'Hướng dẫn lấy API Key miễn phí (Free Tier)'
                  : 'Step-by-Step Guide: Get Free Daily API Keys'}
              </h2>
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Google AI Studio & Groq cấp hạn mức miễn phí mỗi ngày — không cần thẻ thanh toán'
                  : 'Trusted AI providers with free daily recurring quotas without a credit card'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-3.5 overflow-y-auto pr-1 text-sm flex-1">
          {/* Free Tier Safety & Privacy Warning */}
          <div className="bg-rose-500/10 border border-rose-500/35 rounded-2xl p-3.5 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-rose-200 text-xs sm:text-sm">
                {isVi
                  ? '⚠️ Lưu ý an toàn & bảo mật khi dùng gói Miễn phí (Free Tier)'
                  : '⚠️ Safety & Privacy Notice for Free Tier Keys'}
              </div>
              <ul className="text-slate-300 leading-relaxed text-xs list-disc pl-4 space-y-1">
                <li>
                  {isVi
                    ? 'Không dùng tài khoản Google Cloud / OpenAI đã gắn thẻ thanh toán (Billing) nếu bạn muốn chắc chắn 0đ phí phát sinh.'
                    : 'Do not use an account with a linked billing card if you want zero risk of accidental charges.'}
                </li>
                <li>
                  {isVi
                    ? 'Tuyệt đối KHÔNG đọc thông tin nhạy cảm, bí mật kinh doanh, dữ liệu khách hàng hoặc tài liệu nội bộ công ty khi dùng gói Free Tier (vì nhà cung cấp có thể dùng dữ liệu gói miễn phí để cải thiện mô hình).'
                    : 'Never speak confidential company data, client secrets, or private credentials on Free Tier plans.'}
                </li>
                <li>
                  {isVi
                    ? 'SpeakAI Coach hoạt động 100% trên trình duyệt của bạn (BYOK) — API key không bao giờ gửi về máy chủ trung gian.'
                    : 'SpeakAI Coach runs 100% client-side (BYOK) — your keys stay strictly in browser localStorage.'}
                </li>
              </ul>
            </div>
          </div>

          {/* OpenAI note */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-slate-300 leading-relaxed text-xs">
              {isVi
                ? 'Mẹo hay: Bạn nên tạo cả 1 key Google Gemini (cho thoại trực tiếp mượt nhất) và 1 key Groq (làm dự phòng siêu nhanh nếu Gemini chạm giới hạn 429).'
                : 'Pro tip: Add both a Google Gemini key (for lowest-latency realtime voice) and a Groq key (as a super-fast fallback if Gemini hits a 429 limit).'}
            </p>
          </div>

          {/* 5 Free Providers Cards */}
          {FREE_PROVIDERS.map((prov) => {
            const steps = isVi ? prov.stepsVi : prov.stepsEn;
            return (
              <div
                key={prov.presetId}
                className="bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-2xl p-3.5 sm:p-4 space-y-3 transition"
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border mb-1.5 ${prov.badgeColor}`}
                    >
                      {isVi ? prov.badgeVi : prov.badgeEn}
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      {isVi ? prov.nameVi : prov.nameEn}
                    </h3>
                    <p className="text-xs text-emerald-300/90 mt-1 flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{isVi ? prov.quotaVi : prov.quotaEn}</span>
                    </p>
                  </div>

                  <a
                    href={prov.keyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 text-xs font-semibold transition shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {isVi ? 'Mở trang lấy Key' : 'Open Key Page'}
                  </a>
                </div>

                <ol className="space-y-1.5 text-slate-300 text-xs list-decimal pl-5 bg-slate-950/70 rounded-xl p-3 border border-slate-800/80">
                  {steps.map((st, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {st}
                    </li>
                  ))}
                </ol>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <span className="text-xs text-slate-400 font-mono">
                    {isVi ? 'Định dạng:' : 'Key format:'}{' '}
                    <code className="text-indigo-300">{prov.keyPrefix}</code>
                  </span>

                  {onQuickSelectPreset && (
                    <button
                      onClick={() => {
                        onClose();
                        onQuickSelectPreset(prov.presetId);
                      }}
                      className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isVi ? '⚡ Cài đặt nhanh' : '⚡ Quick Setup'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-800 flex justify-end shrink-0 pb-[env(safe-area-inset-bottom)]">
          <button
            onClick={onClose}
            className="min-h-[48px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition"
          >
            {isVi ? 'Đã hiểu' : 'Got It'}
          </button>
        </div>
      </div>
    </div>
  );
};
