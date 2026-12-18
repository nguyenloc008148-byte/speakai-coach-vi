import React from 'react';
import { AppTab } from '../types';
import { Mic, TrendingUp, Clock, LayoutGrid } from 'lucide-react';

interface Props {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  hideBar?: boolean;
  hasApiKey: boolean;
}

const TABS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'practice', label: 'Luyện tập', icon: Mic },
  { id: 'progress', label: 'Tiến độ', icon: TrendingUp },
  { id: 'history', label: 'Lịch sử', icon: Clock },
  { id: 'more', label: 'Thêm', icon: LayoutGrid },
];

export const BottomNav: React.FC<Props> = ({ activeTab, onSelectTab, hideBar, hasApiKey }) => {
  if (hideBar) return null;

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none"
    >
      <div
        className="w-full max-w-md pointer-events-auto bg-card/95 backdrop-blur-xl border-t border-line px-2 pt-1.5"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="grid grid-cols-4 gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showDot = tab.id === 'more' && !hasApiKey;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-2xl transition active:scale-95 ${
                  active ? 'text-brand' : 'text-inkMuted hover:text-inkBody'
                }`}
              >
                <div
                  className={`relative flex items-center justify-center w-10 h-7 rounded-full transition ${
                    active ? 'bg-brand-soft' : ''
                  }`}
                >
                  <Icon className={`w-[20px] h-[20px] ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  {showDot && (
                    <span
                      aria-label="Chưa gắn API Key"
                      className="absolute -top-0.5 right-1 w-2 h-2 rounded-full bg-coral ring-2 ring-card"
                    />
                  )}
                </div>
                <span className={`text-[11px] leading-none ${active ? 'font-extrabold' : 'font-semibold'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
