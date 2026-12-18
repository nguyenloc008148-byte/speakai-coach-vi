import React from 'react';
import { AppTab, AuthUserProfile } from '../types';
import {
  Home,
  Mic,
  Map as MapIcon,
  TrendingUp,
  Settings,
  KeyRound,
  Download,
  Flame,
  UserCircle2,
  Cloud,
} from 'lucide-react';
import { useLang } from '../i18n/store';

interface Props {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  hideMobileBar?: boolean;
  streakDays: number;
  xp: number;
  hasPlacement: boolean;
  isStandalone: boolean;
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onOpenKeyGuide: () => void;
  onInstallPwa: () => void;
}

const NAV_ITEMS: {
  id: AppTab;
  labelVi: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', labelVi: 'Hôm nay', labelEn: 'Today', icon: Home },
  { id: 'practice', labelVi: 'Luyện nói', labelEn: 'Practice', icon: Mic },
  { id: 'journey', labelVi: 'Hành trình', labelEn: 'Journey', icon: MapIcon },
  { id: 'progress', labelVi: 'Tiến độ', labelEn: 'Progress', icon: TrendingUp },
];

export const BottomNav: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  hideMobileBar = false,
  streakDays,
  xp,
  hasPlacement,
  isStandalone,
  authUser,
  onOpenAuth,
  onOpenSettings,
  onOpenKeyGuide,
  onInstallPwa,
}) => {
  const [lang, setLang] = useLang();
  const isVi = lang === 'vi';

  return (
    <>
      {/* DESKTOP LEFT SIDEBAR (Fluently Fresh Light Mode) */}
      <aside
        aria-label="Main Navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-card border-r border-line p-4 justify-between sticky top-0 h-[100dvh]"
      >
        <div className="space-y-5">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 px-1.5">
            <img
              src="./icon.svg"
              alt="SpeakAI Coach"
              className="w-10 h-10 rounded-2xl shadow-brand-soft select-none shrink-0"
            />
            <div className="min-w-0">
              <div className="text-base font-extrabold text-ink tracking-tight truncate">SpeakAI Coach</div>
              <div className="text-[11px] font-medium text-inkMuted truncate">
                {isVi ? 'Gia sư luyện nói tiếng Anh' : 'AI English Speaking Coach'}
              </div>
            </div>
          </div>

          {/* Primary 4-tab Navigation */}
          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.98] ${
                    active
                      ? 'bg-brand text-white shadow-brand-soft'
                      : 'text-inkBody hover:text-ink hover:bg-cardMuted'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-inkMuted'}`} />
                    <span>{isVi ? item.labelVi : item.labelEn}</span>
                  </span>
                  {item.id === 'home' && !hasPlacement && (
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${active ? 'bg-white' : 'bg-streak'}`}
                      title={isVi ? 'Làm bài đánh giá đầu vào' : 'Placement test'}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Streak + XP Pill */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-streak-soft border border-streak/20 rounded-2xl px-3 py-2.5 flex items-center gap-2">
              <Flame className="w-4 h-4 text-streak shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-streak tabular-nums leading-tight">{streakDays}</div>
                <div className="text-[10px] font-medium text-inkMuted truncate">{isVi ? 'Chuỗi ngày' : 'Streak'}</div>
              </div>
            </div>
            <div className="bg-sun-soft border border-sun/25 rounded-2xl px-3 py-2.5 flex items-center gap-2">
              <span className="text-sm shrink-0">⚡</span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-tight">
                  {xp}
                </div>
                <div className="text-[10px] font-medium text-inkMuted truncate">XP</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Utility Stack */}
        <div className="space-y-2 pt-4 border-t border-line">
          {/* Account / Cloud Sync Pill */}
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-cardMuted hover:bg-brand-soft border border-line text-left transition"
          >
            {authUser && !authUser.isGuest ? (
              <>
                <Cloud className="w-4 h-4 text-mint shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-ink truncate">
                    {authUser.displayName || authUser.email || 'Cloud Account'}
                  </div>
                  <div className="text-[10px] text-mint font-semibold">
                    {isVi ? 'Đã đồng bộ Cloud' : 'Cloud synced'}
                  </div>
                </div>
              </>
            ) : (
              <>
                <UserCircle2 className="w-4 h-4 text-brand shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-ink truncate">
                    {isVi ? 'Chế độ Khách' : 'Guest Mode'}
                  </div>
                  <div className="text-[10px] text-brand font-semibold">
                    {isVi ? 'Đăng nhập để đồng bộ' : 'Sign in to sync'}
                  </div>
                </div>
              </>
            )}
          </button>

          {!isStandalone && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-brand-soft hover:bg-brand/15 text-brand text-xs font-bold transition"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isVi ? 'Cài App lên máy' : 'Install App'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenKeyGuide}
            className="w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-mint-soft hover:bg-mint/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
          >
            <KeyRound className="w-4 h-4 text-mint shrink-0" />
            <span>{isVi ? 'Lấy API Key miễn phí' : 'Free API Key Guide'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-cardMuted hover:bg-line/60 border border-line text-inkBody text-xs font-bold transition"
            >
              <Settings className="w-4 h-4 text-inkMuted" />
              <span>{isVi ? 'Cài đặt' : 'Settings'}</span>
            </button>
            <div className="flex items-center rounded-2xl bg-cardMuted border border-line p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setLang('vi')}
                className={`px-2.5 py-1.5 rounded-xl transition ${
                  isVi ? 'bg-brand text-white shadow-sm' : 'text-inkMuted hover:text-ink'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1.5 rounded-xl transition ${
                  !isVi ? 'bg-brand text-white shadow-sm' : 'text-inkMuted hover:text-ink'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* MOBILE FIXED BOTTOM TAB BAR (4 tabs, >= 48x48px touch targets) */}
      {!hideMobileBar && (
        <nav
          aria-label="Bottom Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-line px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(15,23,42,0.05)]"
        >
          <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`min-h-[52px] min-w-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-all active:scale-[0.95] relative ${
                    active ? 'text-brand bg-brand-soft' : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-brand' : 'text-inkMuted'}`} />
                  <span className="text-[11px] font-bold leading-tight">
                    {isVi ? item.labelVi : item.labelEn}
                  </span>
                  {item.id === 'home' && !hasPlacement && (
                    <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-streak" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
};
