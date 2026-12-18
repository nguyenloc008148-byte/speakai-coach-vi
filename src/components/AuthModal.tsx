import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AuthUserProfile } from '../types';
import {
  isFirebaseConfigured,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  signUpWithEmail,
} from '../services/firebase';
import { useLang } from '../i18n/store';
import {
  X,
  Mail,
  Lock,
  LogOut,
  Cloud,
  ShieldCheck,
  Sparkles,
  UserCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  authUser: AuthUserProfile | null;
  pendingGuestMerge: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onConfirmMergeGuestToCloud: () => Promise<void>;
  onSkipGuestMerge: () => void;
  onForceSyncNow: () => Promise<void>;
}

export const AuthModal: React.FC<Props> = ({
  isOpen,
  onClose,
  authUser,
  pendingGuestMerge,
  syncStatus,
  onConfirmMergeGuestToCloud,
  onSkipGuestMerge,
  onForceSyncNow,
}) => {
  const [lang] = useLang();
  const isVi = lang === 'vi';

  const firebaseReady = isFirebaseConfigured();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đăng nhập Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setErrorMsg(isVi ? 'Nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.' : 'Enter valid email & 6+ char password.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xác thực email.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await signOutFirebase();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-md bg-card border border-line rounded-3xl shadow-fluently-lg overflow-hidden my-auto"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink">
                {isVi ? 'Tài khoản & Đồng bộ Cloud' : 'Account & Cloud Sync'}
              </h2>
              <p className="text-[11px] text-inkMuted">
                {isVi ? 'Lưu lịch sử học, lộ trình & chuỗi Streak đa thiết bị' : 'Sync history, roadmap & streaks across devices'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-cardMuted hover:bg-line/70 flex items-center justify-center text-inkMuted hover:text-ink"
            aria-label="Close auth modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Guest-to-Cloud Merge Prompt */}
          {authUser && !authUser.isGuest && pendingGuestMerge && (
            <div className="p-4 rounded-2xl bg-brand-soft border border-brand/30 space-y-3">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <div className="text-xs text-ink leading-relaxed">
                  <strong>{isVi ? 'Phát hiện dữ liệu học ở Chế độ Khách!' : 'Local Guest data detected!'}</strong>{' '}
                  {isVi
                    ? 'Bạn có muốn gộp tiến độ, chuỗi ngày, lộ trình và thẻ từ trên máy hiện tại lên tài khoản Cloud không?'
                    : 'Merge your local streak, roadmap, history & flashcards into your Cloud account?'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onConfirmMergeGuestToCloud}
                  className="fluently-btn-primary flex-1 py-2.5 px-3 text-xs whitespace-nowrap"
                >
                  {isVi ? 'Gộp lên Cloud' : 'Merge to Cloud'}
                </button>
                <button
                  type="button"
                  onClick={onSkipGuestMerge}
                  className="fluently-btn-secondary px-3 py-2.5 text-xs whitespace-nowrap"
                >
                  {isVi ? 'Dùng bản Cloud' : 'Use Cloud Only'}
                </button>
              </div>
            </div>
          )}

          {/* Signed-in State */}
          {authUser && !authUser.isGuest ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-mint-soft border border-mint/30 flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-mint text-white font-extrabold flex items-center justify-center text-base shrink-0">
                  {(authUser.displayName || authUser.email || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-ink truncate">
                    {authUser.displayName || 'SpeakAI Learner'}
                  </div>
                  <div className="text-xs text-inkMuted truncate">{authUser.email}</div>
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {syncStatus === 'syncing'
                      ? isVi
                        ? '🔄 Đang đồng bộ...'
                        : '🔄 Syncing...'
                      : syncStatus === 'error'
                      ? isVi
                        ? '⚠️ Lỗi đồng bộ — vẫn đã lưu cục bộ'
                        : '⚠️ Sync error — saved locally'
                      : isVi
                      ? '✓ Đã đồng bộ Offline-first lên Firestore'
                      : '✓ Synced Offline-first to Firestore'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onForceSyncNow}
                  className="fluently-btn-secondary flex-1 py-2.5 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-brand ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {isVi ? 'Đồng bộ ngay' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={loading}
                  className="fluently-btn-secondary px-4 py-2.5 text-xs text-coral border-coral/30"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {isVi ? 'Đăng xuất' : 'Sign Out'}
                </button>
              </div>
            </div>
          ) : !firebaseReady ? (
            /* Firebase Not Configured -> Graceful Guest Mode */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-sun-soft border border-sun/35 space-y-2">
                <div className="text-xs font-extrabold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {isVi ? 'Đang chạy ở Chế độ Khách (Guest Mode)' : 'Running in Guest Mode (localStorage)'}
                </div>
                <p className="text-xs text-inkBody leading-relaxed">
                  {isVi
                    ? 'Ứng dụng vẫn hoạt động 100% đầy đủ tính năng và lưu an toàn trên thiết bị này. Để bật đồng bộ Cloud miễn phí (Firebase Spark), hãy dán 6 biến môi trường VITE_FIREBASE_* vào Vercel hoặc file .env.'
                    : 'All features work 100% locally. To enable free Cloud sync (Firebase Spark), add the 6 VITE_FIREBASE_* env vars in Vercel or .env.'}
                </p>
              </div>

              <button type="button" onClick={onClose} className="fluently-btn-primary w-full py-3 text-sm">
                <UserCheck className="w-4 h-4" />
                {isVi ? 'Tiếp tục không cần đăng nhập (Guest Mode)' : 'Continue in Guest Mode'}
              </button>
            </div>
          ) : (
            /* Firebase Configured -> Google 1-Tap + Email/Password + Guest Mode */
            <div className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-2xl bg-coral-soft border border-coral/30 text-xs text-coral font-semibold">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-card hover:bg-cardMuted border border-line text-ink font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm transition active:scale-[0.98]"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin text-brand" /> : <span>🌐</span>}
                <span>{isVi ? 'Đăng nhập Google 1 chạm' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-center gap-2 text-[11px] text-inkMuted">
                <div className="flex-1 h-px bg-line" />
                <span>{isVi ? 'hoặc dùng Email' : 'or use Email'}</span>
                <div className="flex-1 h-px bg-line" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-cardMuted border border-line text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isVi ? 'Mật khẩu (tối thiểu 6 ký tự)' : 'Password (6+ chars)'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-cardMuted border border-line text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-brand focus:bg-card"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="fluently-btn-primary w-full py-3 text-sm"
                >
                  {mode === 'signin'
                    ? isVi
                      ? 'Đăng nhập bằng Email'
                      : 'Sign In with Email'
                    : isVi
                    ? 'Tạo tài khoản miễn phí'
                    : 'Create Free Account'}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                  className="text-brand font-bold hover:underline"
                >
                  {mode === 'signin'
                    ? isVi
                      ? 'Chưa có tài khoản? Đăng ký'
                      : 'Need an account? Sign up'
                    : isVi
                    ? 'Đã có tài khoản? Đăng nhập'
                    : 'Already have an account? Sign in'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-inkMuted hover:text-ink font-semibold"
                >
                  {isVi ? 'Dùng Chế độ Khách' : 'Guest Mode'}
                </button>
              </div>
            </div>
          )}

          {/* Privacy Guarantee */}
          <div className="p-3 rounded-2xl bg-cardMuted border border-line flex items-start gap-2 text-[11px] text-inkMuted leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-mint shrink-0 mt-0.5" />
            <span>
              {isVi
                ? 'Bảo mật BYOK: API Key Gemini/Groq của bạn CHỈ lưu trong localStorage trên máy này và tuyệt đối KHÔNG bao giờ đồng bộ lên Cloud Firestore.'
                : 'BYOK Privacy: Your Gemini/Groq API keys remain strictly in localStorage and are NEVER synced to Cloud Firestore.'}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
