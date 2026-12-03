"use client";

import { useEffect, useRef } from "react";
import { HOLD_DELAY_MS, repeatInterval } from "@/lib/hold-repeat";

/**
 * Props to spread on a plus or minus button so that holding it repeats the step.
 *
 * - A short press is untouched: the button's own `onClick` does the single step (so a keyboard, a screen reader or a quick tap behave as before).
 * - After `HOLD_DELAY_MS` the step repeats, faster and faster, until the finger lifts, slides off the button or the browser takes the touch
 *   over (a scroll). The click that follows a hold is swallowed, so a hold never adds one extra step.
 * - `step` returns false to stop (a limit was reached or the value became zero); `onEnd` runs once when a hold finishes, to save the result.
 */
export function useHoldRepeat(step: () => boolean, onEnd?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holding = useRef(false);
  const repeated = useRef(false);
  const count = useRef(0);
  const stepRef = useRef(step);
  const endRef = useRef(onEnd);
  // Always call the latest step and end (they close over the current quantity); set after each render, read only from timers and events.
  useEffect(() => {
    stepRef.current = step;
    endRef.current = onEnd;
  });

  const stop = (finished: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const wasRepeating = holding.current && repeated.current;
    holding.current = false;
    if (finished && wasRepeating) endRef.current?.();
  };
  useEffect(() => () => stop(false), []);

  const tick = () => {
    repeated.current = true;
    const more = stepRef.current();
    if (!more) return stop(true);
    timer.current = setTimeout(tick, repeatInterval(count.current++));
  };

  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      holding.current = true;
      repeated.current = false;
      count.current = 0;
      timer.current = setTimeout(tick, HOLD_DELAY_MS);
    },
    onPointerUp: () => stop(true),
    onPointerLeave: () => stop(true),
    onPointerCancel: () => stop(true),
    // A long press on a phone would open the system menu or select text.
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    /** Wrap the button's own click: returns true when the click ended a hold and must be ignored. */
    swallowClick: () => {
      if (!repeated.current) return false;
      repeated.current = false;
      return true;
    },
  };
}
