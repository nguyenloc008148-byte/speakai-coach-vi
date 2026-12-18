import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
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
  isPraising?: boolean;
  tutorName?: string;
}

const BAR_FACTORS = [0.45, 0.78, 1.0, 0.85, 0.62, 0.94, 0.5];

export const VisualizerOrb: React.FC<VisualizerOrbProps> = ({
  phase,
  isAiTalking,
  isProcessing = false,
  isPaused = false,
  aiVolume,
  micVolume,
  isConnected,
  isMuted = false,
  isPraising = false,
  tutorName,
}) => {
  const t = useT();
  const prefersReduced = useReducedMotion();
  const activeVolume = isAiTalking ? aiVolume : isMuted || isPaused ? 0 : micVolume;
  const scale = isConnected && !isPaused ? 1 + Math.min(0.24, activeVolume * 0.34) : 1;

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
      ? 'bg-brand-soft text-brand border-brand/25'
      : !isConnected
      ? 'bg-cardMuted text-inkBody border-line'
      : isPaused
      ? 'bg-sun-soft text-amber-700 dark:text-amber-300 border-amber-300/60'
      : isPraising
      ? 'bg-streak-soft text-streak border-streak/30'
      : isAiTalking
      ? 'bg-brand-soft text-brand border-brand/30'
      : isMuted
      ? 'bg-coral-soft text-coral border-coral/30'
      : 'bg-mint-soft text-emerald-700 dark:text-emerald-300 border-mint/30';

  // Fluently-style liquid multi-color orb:
  // Active AI speaking: #0066FF + #06B6D4 + soft pastel #818CF8
  // Praising/emphasizing: warm coral #FF6B35 + amber #F59E0B
  // User speaking: fresh mint #10B981 + cyan #06B6D4 + brand blue #0066FF
  const orbBg =
    phase === 'connecting' || isProcessing
      ? 'radial-gradient(circle at 30% 28%, #38BDF8 0%, #0066FF 60%, #0052CC 100%)'
      : isPaused
      ? 'radial-gradient(circle at 30% 28%, #FCD34D 0%, #F59E0B 60%, #D97706 100%)'
      : isPraising
      ? 'radial-gradient(circle at 30% 28%, #FDBA74 0%, #FF6B35 55%, #F59E0B 100%)'
      : isAiTalking
      ? 'radial-gradient(circle at 28% 28%, #06B6D4 0%, #0066FF 52%, #818CF8 100%)'
      : isConnected && isMuted
      ? 'radial-gradient(circle at 30% 28%, #FDA4AF 0%, #F43F5E 60%, #E11D48 100%)'
      : isConnected
      ? 'radial-gradient(circle at 30% 28%, #34D399 0%, #10B981 55%, #06B6D4 100%)'
      : 'radial-gradient(circle at 30% 28%, #60A5FA 0%, #0066FF 58%, #818CF8 100%)';

  const haloColor = isPraising
    ? 'rgba(255, 107, 53, 0.24)'
    : isConnected && !isAiTalking && !isMuted
    ? 'rgba(16, 185, 129, 0.22)'
    : 'rgba(0, 102, 255, 0.22)';

  const showWaves = isConnected && !isPaused && !isMuted;

  return (
    <div className="flex flex-col items-center justify-center my-2 sm:my-3 select-none">
      <div className="relative flex items-center justify-center w-44 h-44 sm:w-56 sm:h-56">
        {/* Soft pastel breathing aura */}
        <motion.div
          animate={
            prefersReduced
              ? {}
              : {
                  scale: isConnected && !isPaused ? [scale * 1.06, scale * 1.18, scale * 1.06] : [1, 1.05, 1],
                  opacity: isConnected ? [0.5, 0.8, 0.5] : [0.35, 0.5, 0.35],
                }
          }
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-2 rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${haloColor} 0%, transparent 72%)`,
          }}
        />

        {/* Delicate orbital ring */}
        {isConnected && !isPaused && (
          <div className="absolute inset-3 rounded-full border-2 border-dashed border-brand/25 animate-spin-slow pointer-events-none" />
        )}

        {/* Main Liquid Orb */}
        <motion.div
          animate={prefersReduced ? {} : { scale }}
          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          className="relative z-10 w-32 h-32 sm:w-40 sm:h-40 rounded-full flex flex-col items-center justify-center gap-2 border-4 border-white/80 dark:border-white/15 overflow-hidden"
          style={{
            background: orbBg,
            boxShadow: `0 14px 34px ${haloColor}`,
          }}
        >
          {/* Specular liquid glass highlight */}
          <div
            aria-hidden="true"
            className="absolute -top-6 -left-6 w-24 h-24 rounded-full bg-white/30 blur-md pointer-events-none"
          />

          {/* 7-bar audio waveform */}
          <div className="relative z-10 flex items-center justify-center gap-1 h-7" aria-hidden="true">
            {BAR_FACTORS.map((factor, idx) => {
              const barHeight = showWaves
                ? Math.max(22, Math.min(100, (0.28 + activeVolume * 1.45) * factor * 100))
                : 24;
              return (
                <span
                  key={idx}
                  className="wave-bar w-1.5 rounded-full bg-white transition-[height] duration-100"
                  style={{
                    height: `${barHeight}%`,
                    opacity: showWaves ? 0.96 : 0.6,
                  }}
                />
              );
            })}
          </div>

          <span className="relative z-10 text-white text-[11px] sm:text-xs font-bold tracking-wide drop-shadow-sm text-center px-2">
            {tutorName && !isConnected ? tutorName : statusText}
          </span>
        </motion.div>
      </div>

      {/* Accessible status chip */}
      <div
        className={`mt-1 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold border shadow-sm ${statusBadgeClass}`}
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
