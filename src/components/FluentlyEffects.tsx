import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion';

export const CountUpNumber: React.FC<{
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}> = ({ value, decimals = 0, suffix = '', className = '' }) => {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 0.01) {
      setDisplay(value);
      return;
    }
    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + diff * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefersReduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));
  return (
    <span className={`tabular-nums ${className}`}>
      {formatted}
      {suffix}
    </span>
  );
};

const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  x: (i - 11) * 14 + ((i * 19) % 24) - 12,
  y: -70 - ((i * 23) % 90),
  rotate: (i * 57) % 360,
  color: ['#0066FF', '#FF6B35', '#10B981', '#F59E0B', '#F43F5E', '#06B6D4'][i % 6],
  size: 6 + (i % 4) * 2,
}));

export const ConfettiBurst: React.FC<{ triggerKey: number }> = ({ triggerKey }) => {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (triggerKey <= 0 || prefersReduced) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1600);
    return () => clearTimeout(t);
  }, [triggerKey, prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-24 z-50 pointer-events-none flex justify-center overflow-visible"
        >
          <div className="relative w-1 h-1">
            {CONFETTI_PIECES.map((p) => (
              <motion.span
                key={p.id}
                initial={{ opacity: 1, x: 0, y: 0, scale: 0.6, rotate: 0 }}
                animate={{
                  opacity: [1, 1, 0],
                  x: p.x,
                  y: [p.y, p.y + 150],
                  scale: [0.8, 1.1, 0.7],
                  rotate: p.rotate,
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.4, ease: 'easeOut' }}
                style={{
                  position: 'absolute',
                  width: p.size,
                  height: p.size * 0.6,
                  borderRadius: 3,
                  backgroundColor: p.color,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const CircularGoalRing: React.FC<{
  progressPct: number;
  size?: number;
  strokeWidth?: number;
  completed?: boolean;
  children?: React.ReactNode;
}> = ({ progressPct, size = 104, strokeWidth = 9, completed = false, children }) => {
  const clamped = Math.max(0, Math.min(100, progressPct));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-line"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={completed ? '#10B981' : '#2563EB'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
};
