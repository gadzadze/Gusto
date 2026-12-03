/**
 * Press-and-hold for a plus or minus button. A tap still works as it always did (the click). Holding past `HOLD_DELAY_MS` starts to repeat,
 * a little faster each step, so a big quantity does not take fifty taps. Pure timing lives here so it can be tested; the browser wiring is
 * in `components/ui/use-hold-repeat.ts`.
 */
export const HOLD_DELAY_MS = 400;
const FIRST_INTERVAL_MS = 180;
const FASTEST_INTERVAL_MS = 45;

/** Milliseconds to wait before repeat number `n` (0 is the first repeat after the hold delay). */
export function repeatInterval(n: number): number {
  return Math.max(FASTEST_INTERVAL_MS, FIRST_INTERVAL_MS - n * 14);
}
