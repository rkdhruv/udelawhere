import { useCallback, useEffect, useState } from 'react';

/** Fast start, gentle landing: how a count-up should feel. */
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Eased 0-1 progress of a step that starts at `startMs` and lasts `durationMs`. */
export function stepProgress(elapsedMs: number, startMs: number, durationMs: number): number {
  const t = (elapsedMs - startMs) / durationMs;
  return easeOutCubic(Math.min(1, Math.max(0, t)));
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A running animation clock, and a way to jump it to the end. */
export interface AnimationClock {
  /** Milliseconds since mount, capped at the end. */
  elapsedMs: number;
  /** True once the player has skipped to the end. */
  skipped: boolean;
  /** Jumps to the end, such as when the player taps to skip. */
  skip: () => void;
}

/**
 * Milliseconds since mount, updated every frame until `endMs`. With reduced motion it starts at
 * `endMs`, so everything driven by it renders in its final state.
 */
export function useAnimationClock(endMs: number): AnimationClock {
  const [reduced] = useState(prefersReducedMotion);
  const [skipped, setSkipped] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(reduced ? endMs : 0);

  useEffect(() => {
    if (reduced || skipped) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = Math.min(now - start, endMs);
      setElapsedMs(elapsed);
      if (elapsed < endMs) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [endMs, reduced, skipped]);

  const skip = useCallback(() => setSkipped(true), []);
  return { elapsedMs: skipped ? endMs : elapsedMs, skipped, skip };
}
