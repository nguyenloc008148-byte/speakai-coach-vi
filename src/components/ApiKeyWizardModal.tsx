import React, { useEffect, useState } from 'react';
import {
  X,
  ExternalLink,
  ClipboardPaste,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Provider, ProviderSettings } from '../types';
import {
  PROVIDER_PRESETS,
  cleanApiKey,
  isGoogleApiKey,
  sanitizeProvider,
} from '../services/providers';

function makeProviderId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
import { testSingleKey, formatKeyPreview } from '../services/connection-tester';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  settings: ProviderSettings;
  onSettingsChange: (next: ProviderSettings) => void;
  onConnectedSuccess?: () => void;
}

function toVietnameseError(rawEn: string): string {
  if (/Invalid key format/i.test(rawEn)) {
    return 'Mã khóa không đúng định dạng. Key Google Gemini thường bắt đầu bằng "AIza..." (hoặc "AQ.").';
  }
  if (/User location is not supported/i.test(rawEn)) {
    return 'Google AI tạm hạn chế khu vực IP hiện tại. Hãy thử bật/đổi VPN hoặc dùng Groq ở mục Nâng cao.';
  }
  if (/Cannot reach/i.test(rawEn) || /network/i.test(rawEn)) {
    return 'Không kết nối được tới máy chủ AI. Vui lòng kiểm tra Wi-Fi / 4G của bạn.';
  }
  if (/401|403|rejected|Invalid API key|unauthorized/i.test(rawEn)) {
    return 'API Key không hợp lệ hoặc đã bị thu hồi. Hãy copy lại nguyên vẹn mã từ Google AI Studio.';
  }
  if (/429|quota|rate.?limit/i.test(rawEn)) {
    return 'Key hợp lệ nhưng đang tạm hết hạn mức miễn phí hôm nay (429). Bạn có thể thêm key dự phòng ở mục Nâng cao.';
  }
  return `Chưa kết nối được: ${rawEn.replace(/^❌\s*/, '')}`;
}

export const ApiKeyWizardModal: React.FC<Props> = ({
  isOpen,
  onClose,
  settings,
  onSettingsChange,
  onConnectedSuccess,
}) => {
  const existingGemini = settings.providers.find(
    (p) => p.kind === 'gemini-live' || /generativelanguage\.googleapis\.com/i.test(p.baseUrl),
  );

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Advanced state
  const [extraKeysText, setExtraKeysText] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('google-gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-2.5-flash-native-audio-latest');
  const [groqKeyInput, setGroqKeyInput] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStatus('idle');
    setStatusMessage('');
    setTesting(false);
    setShowAdvanced(false);

    if (existingGemini && existingGemini.keys.length > 0) {
      setApiKeyInput(existingGemini.keys[0]);
      setExtraKeysText(existingGemini.keys.slice(1).join('\n'));
      setSelectedModel(existingGemini.model || 'gemini-2.5-flash-native-audio-latest');
    } else {
      setApiKeyInput('');
      setExtraKeysText('');
      setSelectedModel('gemini-2.5-flash-native-audio-latest');
    }

    const existingGroq = settings.providers.find((p) => /groq\.com/i.test(p.baseUrl));
    setGroqKeyInput(existingGroq?.keys[0] || '');
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setApiKeyInput(cleanApiKey(text));
        setStatus('idle');
        setStatusMessage('');
      }
    } catch {
      setStatus('error');
      setStatusMessage('Trình duyệt chưa cấp quyền Dán tự động — bạn hãy chạm giữ vào ô nhập rồi chọn Dán nhé.');
    }
  };

  const handleVerifyAndSave = async () => {
    const primaryKey = cleanApiKey(apiKeyInput);
    const extraKeys = extraKeysText
      .split(/[\n,;]+/)
      .map(cleanApiKey)
      .filter(Boolean);
    const allGeminiKeys = Array.from(new Set([primaryKey, ...extraKeys].filter(Boolean)));
    const cleanGroqKey = cleanApiKey(groqKeyInput);

    if (allGeminiKeys.length === 0 && !cleanGroqKey) {
      setStatus('error');
      setStatusMessage('Bạn chưa dán API Key. Hãy làm Bước 1 rồi dán mã vào ô bên trên nhé.');
      return;
    }

    setTesting(true);
    setStatus('idle');
    setStatusMessage('');

    try {
      // Determine provider to test
      const isGroqOnly = allGeminiKeys.length === 0 && Boolean(cleanGroqKey);
      const isGskInMain = primaryKey.startsWith('gsk_');
      const isOpenRouterInMain = primaryKey.startsWith('sk-or-');

      let targetProvider: Provider;
      let keyToTest = primaryKey;

      if (isGroqOnly || isGskInMain) {
        const groqPreset = PROVIDER_PRESETS.find((p) => p.id === 'groq')!;
        keyToTest = isGroqOnly ? cleanGroqKey : primaryKey;
        targetProvider = sanitizeProvider({
          id: settings.providers.find((p) => /groq\.com/i.test(p.baseUrl))?.id || makeProviderId('groq'),
          name: 'Groq Cloud',
          kind: 'openai-chat',
          baseUrl: groqPreset.baseUrl,
          model: groqPreset.voiceModels[0].value,
          reportModel: groqPreset.reportModels[0].value,
          keys: [keyToTest],
          keyIndex: 0,
        });
      } else if (isOpenRouterInMain) {
        const orPreset = PROVIDER_PRESETS.find((p) => p.id === 'openrouter')!;
        targetProvider = sanitizeProvider({
          id: settings.providers.find((p) => /openrouter\.ai/i.test(p.baseUrl))?.id || makeProviderId('openrouter'),
          name: 'OpenRouter',
          kind: 'openai-chat',
          baseUrl: orPreset.baseUrl,
          model: orPreset.voiceModels[0].value,
          reportModel: orPreset.reportModels[0].value,
          keys: [primaryKey],
          keyIndex: 0,
        });
      } else {
        const geminiPreset =
          PROVIDER_PRESETS.find((p) => p.id === selectedPresetId) ||
          PROVIDER_PRESETS.find((p) => p.id === 'google-gemini')!;
        const useHybrid = geminiPreset.id === 'google-gemini-hybrid';
        targetProvider = sanitizeProvider({
          id: existingGemini?.id || makeProviderId('gemini'),
          name: useHybrid ? 'Google Gemini (Hybrid)' : 'Google Gemini',
          kind: useHybrid ? 'openai-chat' : 'gemini-live',
          baseUrl: 'https://generativelanguage.googleapis.com',
          model: useHybrid
            ? 'gemini-2.5-flash'
            : selectedModel || 'gemini-2.5-flash-native-audio-latest',
          reportModel: 'gemini-2.5-flash',
          keys: allGeminiKeys,
          keyIndex: 0,
        });
      }

      const result = await testSingleKey(targetProvider, keyToTest);

      if (!result.ok) {
        setStatus('error');
        setStatusMessage(toVietnameseError(result.messageEn));
        setTesting(false);
        return;
      }

      // Merge into settings
      const nextProviders = [...settings.providers];
      const idx = nextProviders.findIndex((p) => p.id === targetProvider.id);
      if (idx >= 0) {
        nextProviders[idx] = targetProvider;
      } else {
        nextProviders.unshift(targetProvider);
      }

      // If user also entered a backup Groq key in Advanced
      if (cleanGroqKey && !isGroqOnly && !isGskInMain) {
        const groqPreset = PROVIDER_PRESETS.find((p) => p.id === 'groq')!;
        const existingGroqIdx = nextProviders.findIndex((p) => /groq\.com/i.test(p.baseUrl));
        const groqProv = sanitizeProvider({
          id: existingGroqIdx >= 0 ? nextProviders[existingGroqIdx].id : makeProviderId('groq'),
          name: 'Groq Cloud',
          kind: 'openai-chat',
          baseUrl: groqPreset.baseUrl,
          model: groqPreset.voiceModels[0].value,
          reportModel: groqPreset.reportModels[0].value,
          keys: [cleanGroqKey],
          keyIndex: 0,
        });
        if (existingGroqIdx >= 0) nextProviders[existingGroqIdx] = groqProv;
        else nextProviders.push(groqProv);
      }

      onSettingsChange({
        providers: nextProviders,
        voiceProviderId: targetProvider.id,
        reportProviderId: targetProvider.id,
      });

      setStatus('success');
      setStatusMessage('Kết nối thành công! Bắt đầu nói ngay');
      setTesting(false);

      window.setTimeout(() => {
        onClose();
        onConnectedSuccess?.();
      }, 900);
    } catch {
      setStatus('error');
      setStatusMessage('Không thể kiểm tra khóa lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.');
      setTesting(false);
    }
  };

  const handleRemoveProvider = (providerId: string) => {
    const remaining = settings.providers.filter((p) => p.id !== providerId);
    onSettingsChange({
      providers: remaining,
      voiceProviderId: remaining[0]?.id ?? null,
      reportProviderId: remaining[0]?.id ?? null,
    });
    if (existingGemini?.id === providerId) {
      setApiKeyInput('');
      setExtraKeysText('');
    }
  };

  const geminiPreset = PROVIDER_PRESETS.find((p) => p.id === 'google-gemini')!;
  const hasAnyKey = settings.providers.some((p) => p.keys.length > 0);
  const looksLikeGemini = apiKeyInput.trim().length > 0 && isGoogleApiKey(apiKeyInput.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apikey-wizard-title"
    >
      <div className="w-full max-w-md bg-card border border-line rounded-t-[28px] sm:rounded-[28px] shadow-fluently-lg max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 pt-5 pb-3 bg-card/95 backdrop-blur border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 id="apikey-wizard-title" className="text-base font-extrabold text-ink leading-tight">
                Gắn khóa AI miễn phí
              </h2>
              <p className="text-[11px] text-inkMuted font-medium">
                Chỉ mất 30 giây • Lưu an toàn trên máy bạn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-cardMuted hover:bg-line text-inkMuted flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* STEP 1 */}
          <div className="rounded-3xl bg-brand-soft/65 border border-brand/15 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                1
              </span>
              <h3 className="text-sm font-extrabold text-ink">Lấy mã miễn phí từ Google</h3>
            </div>

            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-brand hover:bg-brand-hover text-white font-bold text-sm flex items-center justify-center gap-2 shadow-brand-soft transition active:scale-[0.98]"
            >
              <span>Mở Google AI Studio lấy Key miễn phí</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <ol className="text-xs text-inkBody space-y-1.5 pl-1 font-medium leading-relaxed">
              <li>
                <span className="font-bold text-brand">(1)</span> Đăng nhập bằng tài khoản Google của bạn
              </li>
              <li>
                <span className="font-bold text-brand">(2)</span> Bấm nút <strong>"Create API key"</strong>
              </li>
              <li>
                <span className="font-bold text-brand">(3)</span> Copy đoạn mã bắt đầu bằng{' '}
                <code className="px-1.5 py-0.5 rounded bg-card text-brand font-bold border border-line">
                  AIza...
                </code>
              </li>
            </ol>
          </div>

          {/* STEP 2 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                2
              </span>
              <h3 className="text-sm font-extrabold text-ink">Dán mã vào đây & kết nối</h3>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (status !== 'idle') {
                    setStatus('idle');
                    setStatusMessage('');
                  }
                }}
                placeholder="Dán mã AIza... vào đây"
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 min-h-[50px] px-4 rounded-2xl bg-cardMuted border border-line focus:border-brand focus:bg-card text-sm font-mono text-ink outline-none transition"
              />
              <button
                type="button"
                onClick={handlePaste}
                className="min-h-[50px] px-3.5 rounded-2xl bg-card border border-line hover:border-brand/40 text-ink font-bold text-xs flex items-center gap-1.5 shrink-0 transition active:scale-[0.97]"
              >
                <ClipboardPaste className="w-4 h-4 text-brand" />
                <span>Dán</span>
              </button>
            </div>

            {looksLikeGemini && status === 'idle' && (
              <p className="text-[11px] text-mint font-semibold flex items-center gap-1 pl-1">
                <Sparkles className="w-3.5 h-3.5" />
                Đã nhận diện mã Google Gemini ({formatKeyPreview(apiKeyInput)})
              </p>
            )}

            {/* Status banner */}
            {status === 'success' && (
              <div className="rounded-2xl bg-mint-soft border border-mint/30 px-3.5 py-3 flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                <CheckCircle2 className="w-5 h-5 text-mint shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {status === 'error' && (
              <div className="rounded-2xl bg-coral-soft border border-coral/30 px-3.5 py-3 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs font-medium leading-relaxed">
                <AlertCircle className="w-4 h-4 text-coral shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleVerifyAndSave}
              disabled={testing}
              className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] hover:opacity-95 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-brand-soft transition active:scale-[0.98]"
            >
              {testing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang kiểm tra kết nối thật...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kiểm tra & Lưu Key</span>
                </>
              )}
            </button>
          </div>

          {/* COLLAPSIBLE ADVANCED SETTINGS */}
          <div className="border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-inkMuted hover:text-ink transition"
            >
              <span>Cài đặt nâng cao (tùy chọn)</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-4 rounded-2xl bg-cardMuted/70 border border-line p-3.5 text-xs">
                {/* Mode & Model */}
                <div className="space-y-1.5">
                  <label className="font-bold text-ink block">Chế độ kết nối Gemini</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPresetId('google-gemini')}
                      className={`px-3 py-2 rounded-xl border font-bold text-left transition ${
                        selectedPresetId === 'google-gemini'
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-card border-line text-inkBody'
                      }`}
                    >
                      Gemini Live
                      <span className="block text-[10px] font-normal opacity-80">Giọng nói 2 chiều</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPresetId('google-gemini-hybrid')}
                      className={`px-3 py-2 rounded-xl border font-bold text-left transition ${
                        selectedPresetId === 'google-gemini-hybrid'
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-card border-line text-inkBody'
                      }`}
                    >
                      Hybrid (STT+TTS)
                      <span className="block text-[10px] font-normal opacity-80">Ổn định mọi mạng</span>
                    </button>
                  </div>
                </div>

                {selectedPresetId === 'google-gemini' && (
                  <div className="space-y-1.5">
                    <label className="font-bold text-ink block">Model giọng nói</label>
                    <select
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-card border border-line text-ink font-medium outline-none"
                    >
                      {geminiPreset.voiceModels.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Key Rotation */}
                <div className="space-y-1.5">
                  <label className="font-bold text-ink block">
                    Xoay vòng nhiều Gemini Key (mỗi dòng 1 key)
                  </label>
                  <textarea
                    rows={2}
                    value={extraKeysText}
                    onChange={(e) => setExtraKeysText(e.target.value)}
                    placeholder="AIza... (key dự phòng 2)&#10;AIza... (key dự phòng 3)"
                    className="w-full p-2.5 rounded-xl bg-card border border-line text-ink font-mono text-[11px] outline-none resize-none"
                  />
                </div>

                {/* Groq Backup Key */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-ink">Groq Key dự phòng (miễn phí)</label>
                    <a
                      href="https://console.groq.com/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand font-bold hover:underline"
                    >
                      Lấy Groq Key ↗
                    </a>
                  </div>
                  <input
                    type="password"
                    value={groqKeyInput}
                    onChange={(e) => setGroqKeyInput(e.target.value)}
                    placeholder="gsk_..."
                    className="w-full min-h-[40px] px-3 rounded-xl bg-card border border-line text-ink font-mono text-[11px] outline-none"
                  />
                </div>

                {/* Existing connected keys list */}
                {hasAnyKey && (
                  <div className="space-y-1.5 pt-2 border-t border-line">
                    <p className="font-bold text-inkMuted">Đang lưu trên máy:</p>
                    {settings.providers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-card border border-line"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-ink truncate">{p.name}</p>
                          <p className="text-[10px] text-inkMuted font-mono">
                            {p.keys.length} key • {formatKeyPreview(p.keys[0] || '')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveProvider(p.id)}
                          className="p-1.5 rounded-lg text-coral hover:bg-coral-soft transition"
                          title="Xóa khóa này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
