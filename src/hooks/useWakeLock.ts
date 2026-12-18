import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

/**
 * Safely keeps the Android/mobile screen awake during active speaking sessions
 * using the Screen Wake Lock API, with automatic re-acquire on tab return
 * and guaranteed cleanup on pause, session end, or unmount.
 */
export function useWakeLock(active: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let cancelled = false;

    const releaseLock = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      setIsLocked(false);
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // ignore release errors
        }
      }
    };

    const requestLock = async () => {
      if (cancelled || !active || document.visibilityState !== 'visible') return;
      try {
        const wakeLockApi = (navigator as unknown as { wakeLock?: { request: (type: string) => Promise<WakeLockSentinelLike> } }).wakeLock;
        if (!wakeLockApi) return;
        const sentinel = await wakeLockApi.request('screen');
        if (cancelled) {
          await sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setIsLocked(true);
        sentinel.addEventListener?.('release', () => {
          setIsLocked(false);
        });
      } catch {
        // Wake Lock may be rejected on low battery or unsupported webviews — safe fallback
        setIsLocked(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        requestLock();
      } else if (document.visibilityState === 'hidden') {
        releaseLock();
      }
    };

    if (active) {
      requestLock();
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } else {
      releaseLock();
    }

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseLock();
    };
  }, [active]);

  return { isLocked };
}
