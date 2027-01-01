import React, { useCallback, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { getActiveSeasonalEvent } from './registry';
import { ConfettiBurst } from './ConfettiBurst';
import { SeasonalRibbon } from './SeasonalRibbon';
import type { ResolvedSeasonalEvent } from './types';

const CELEBRATION_DURATION_MS = 5000;
const MAX_SAFE_TIMEOUT_MS = 24 * 60 * 60 * 1000;

/**
 * Tracks auto-played event instances in memory for the current page load:
 * - Plays automatically on every fresh visit or browser refresh once the tab is visible.
 * - Avoids re-triggering annoyingly when navigating back and forth between `/` and legal routes.
 */
const autoPlayedInPageLoad = new Set<string>();

function readSessionFlag(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeSessionFlag(key: string): void {
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {
    // ignore private browsing / quota errors
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const SeasonalCelebration: React.FC = () => {
  const [{ event, dismissed }, setBannerState] = useState<{
    event: ResolvedSeasonalEvent | null;
    dismissed: boolean;
  }>(() => {
    const active = getActiveSeasonalEvent();
    const isDismissed = Boolean(
      active && !active.isPreview && readSessionFlag(`vd_event_dismissed_${active.instanceKey}`),
    );
    return { event: active, dismissed: isDismissed };
  });

  const [burstRunId, setBurstRunId] = useState<number>(0);
  const [burstActive, setBurstActive] = useState<boolean>(false);
  const [wishVisible, setWishVisible] = useState<boolean>(false);
  const [wishFading, setWishFading] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());

  // Listen to OS reduced-motion preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  // Auto-expire cleanly if the tab stays open past the event's end timestamp
  useEffect(() => {
    if (!event?.endsAtMs) return;
    const remainingMs = event.endsAtMs - Date.now();
    if (remainingMs <= 0) {
      setBannerState({ event: null, dismissed: false });
      setBurstActive(false);
      setWishVisible(false);
      return;
    }
    if (remainingMs > MAX_SAFE_TIMEOUT_MS) return;

    const timer = window.setTimeout(() => {
      const next = getActiveSeasonalEvent();
      setBannerState({ event: next, dismissed: false });
      setBurstActive(false);
      setWishVisible(false);
    }, remainingMs + 50);

    return () => window.clearTimeout(timer);
  }, [event]);

  // Smoothly fade out the floating Happy New Year wish banner after 5s
  useEffect(() => {
    if (!wishVisible) return;
    setWishFading(false);
    const fadeTimer = window.setTimeout(() => {
      setWishFading(true);
    }, CELEBRATION_DURATION_MS - 500);
    const hideTimer = window.setTimeout(() => {
      setWishVisible(false);
      setWishFading(false);
    }, CELEBRATION_DURATION_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [wishVisible, burstRunId]);

  const startCelebration = useCallback(() => {
    setBurstRunId((id) => id + 1);
    setBurstActive(true);
    setWishFading(false);
    setWishVisible(true);
  }, []);

  // Auto-trigger 5-second celebration on landing (waiting until tab is actually visible!)
  useEffect(() => {
    if (!event || event.effect !== 'confetti' || reducedMotion || dismissed) return;
    if (!event.isPreview && autoPlayedInPageLoad.has(event.instanceKey)) return;

    let timer: number | null = null;

    const triggerWhenVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!event.isPreview && autoPlayedInPageLoad.has(event.instanceKey)) return;
      document.removeEventListener('visibilitychange', triggerWhenVisible);

      timer = window.setTimeout(() => {
        if (!event.isPreview) autoPlayedInPageLoad.add(event.instanceKey);
        startCelebration();
      }, 180);
    };

    if (document.visibilityState === 'visible') {
      triggerWhenVisible();
    } else {
      document.addEventListener('visibilitychange', triggerWhenVisible);
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', triggerWhenVisible);
    };
  }, [event, reducedMotion, dismissed, startCelebration]);

  const handleReplay = useCallback(() => {
    if (!event || event.effect !== 'confetti' || reducedMotion) return;
    startCelebration();
  }, [event, reducedMotion, startCelebration]);

  const handleDismiss = useCallback(() => {
    if (event && !event.isPreview) {
      writeSessionFlag(`vd_event_dismissed_${event.instanceKey}`);
    }
    setBannerState((prev) => ({ ...prev, dismissed: true }));
    setBurstActive(false);
    setWishVisible(false);
  }, [event]);

  const handleBurstComplete = useCallback(() => {
    setBurstActive(false);
  }, []);

  if (!event) return null;

  return (
    <>
      {!dismissed && (
        <SeasonalRibbon
          event={event}
          canReplay={event.effect === 'confetti' && !reducedMotion}
          onReplay={handleReplay}
          onDismiss={handleDismiss}
        />
      )}

      {/* Non-blocking 5-second celebratory wish pill during auto-burst & replay */}
      {wishVisible && !dismissed && (
        <div
          aria-live="polite"
          className={`pointer-events-none fixed inset-x-0 top-20 sm:top-24 z-[60] flex justify-center px-4 print:hidden transition-all duration-500 ${
            wishFading ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
          }`}
        >
          <div
            style={{ backgroundColor: '#161B2E' }}
            className="inline-flex items-center gap-3 px-4 sm:px-5 py-3 rounded-2xl bg-gradient-to-r from-[#161B2E] via-[#312E81] to-[#161B2E] text-white border border-amber-300/40 shadow-2xl"
          >
            <span className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Sparkles className={`w-4 h-4 ${event.theme.accentTextClassName}`} />
            </span>
            <div className="text-left">
              <p className="text-sm sm:text-base font-extrabold tracking-tight leading-tight text-white">
                {event.greeting}!
              </p>
              <p className="text-[11px] sm:text-xs text-indigo-100 leading-snug mt-0.5">
                {event.message}
              </p>
            </div>
          </div>
        </div>
      )}

      {burstActive && event.effect === 'confetti' && !reducedMotion && (
        <ConfettiBurst
          key={burstRunId}
          colors={event.theme.confettiColors}
          durationMs={CELEBRATION_DURATION_MS}
          onComplete={handleBurstComplete}
        />
      )}
    </>
  );
};
