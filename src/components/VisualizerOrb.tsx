import React from 'react';
import { useT } from '../i18n/store';
import { ConnectionPhase } from '../types';

interface VisualizerOrbProps {
  phase: ConnectionPhase;
  isAiTalking: boolean;
  isProcessing?: boolean;
  isPaused?: boolean;
  aiVolume: number;
  micVolume: number;
  isConnected: boolean;
  isMuted?: boolean;
}

const BAR_FACTORS = [0.45, 0.75, 1.0, 0.85, 0.6, 0.95, 0.5];

export const VisualizerOrb: React.FC<VisualizerOrbProps> = ({
  phase,
  isAiTalking,
  isProcessing = false,
  isPaused = false,
  aiVolume,
  micVolume,
  isConnected,
  isMuted = false,
}) => {
  const t = useT();
  const activeVolume = isAiTalking ? aiVolume : isMuted || isPaused ? 0 : micVolume;
  const scale = isConnected && !isPaused ? 1 + Math.min(0.28, activeVolume * 0.35) : 1;

  const statusText =
    phase === 'connecting'
      ? t('orb.connecting')
      : !isConnected
      ? t('orb.ready')
      : isPaused
      ? t('orb.paused')
      : isAiTalking
      ? t('orb.speaking')
      : isProcessing
      ? t('orb.processing')
      : isMuted
      ? t('orb.muted')
      : t('orb.listening');

  const statusBadgeClass =
    phase === 'connecting' || isProcessing
      ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
      : !isConnected
      ? 'bg-slate-800/90 text-slate-300 border-slate-700'
      : isPaused
      ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
      : isAiTalking
      ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50'
      : isMuted
      ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
      : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40';

  const orbBg =
    phase === 'connecting' || isProcessing
      ? 'radial-gradient(circle at 35% 35%, #38bdf8 0%, #0284c7 55%, #0c4a6e 100%)'
      : isPaused
      ? 'radial-gradient(circle at 35% 35%, #fbbf24 0%, #d97706 55%, #451a03 100%)'
      : isAiTalking
      ? 'radial-gradient(circle at 35% 35%, #818cf8 0%, #4f46e5 55%, #1e1b4b 100%)'
      : isConnected && isMuted
      ? 'radial-gradient(circle at 35% 35%, #fb7185 0%, #be123c 55%, #4c0519 100%)'
      : isConnected
      ? 'radial-gradient(circle at 35% 35%, #34d399 0%, #059669 55%, #064e3b 100%)'
      : 'radial-gradient(circle at 35% 35%, #64748b 0%, #334155 55%, #0f172a 100%)';

  const showWaves = isConnected && !isPaused && !isMuted;

  return (
    <div className="flex flex-col items-center justify-center my-2 sm:my-3 select-none">
      <div className="relative flex items-center justify-center w-44 h-44 sm:w-56 sm:h-56">
        {/* Lightweight outer ring instead of heavy blur for smooth mid-range Android FPS */}
        <div
          className="absolute inset-3 rounded-full transition-transform duration-150 opacity-35"
          style={{
            background: orbBg,
            transform: `scale(${scale * 1.12})`,
          }}
        />
        {isConnected && !isPaused && (
          <div className="absolute inset-2 rounded-full border border-indigo-400/30 animate-spin-slow pointer-events-none" />
        )}

        <div
          className="relative z-10 w-32 h-32 sm:w-40 sm:h-40 rounded-full flex flex-col items-center justify-center gap-2 transition-transform duration-100 shadow-2xl border border-white/10"
          style={{
            transform: `scale(${scale})`,
            background: orbBg,
          }}
        >
          {/* Lightweight 7-bar audio waveform */}
          <div className="flex items-center justify-center gap-1 h-7" aria-hidden="true">
            {BAR_FACTORS.map((factor, idx) => {
              const barHeight = showWaves
                ? Math.max(22, Math.min(100, (0.28 + activeVolume * 1.4) * factor * 100))
                : 24;
              return (
                <span
                  key={idx}
                  className="wave-bar w-1 rounded-full bg-white/90 transition-[height] duration-100"
                  style={{
                    height: `${barHeight}%`,
                    opacity: showWaves ? 0.95 : 0.45,
                  }}
                />
              );
            })}
          </div>

          <span className="text-white text-[11px] sm:text-xs uppercase tracking-wider font-bold drop-shadow text-center px-2">
            {statusText}
          </span>
        </div>
      </div>

      {/* Clear accessible status chip below orb */}
      <div
        className={`mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${statusBadgeClass}`}
        role="status"
        aria-live="polite"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isConnected && !isPaused && !isMuted ? 'bg-current animate-pulse' : 'bg-current opacity-70'
          }`}
        />
        <span>{statusText}</span>
      </div>
    </div>
  );
};
