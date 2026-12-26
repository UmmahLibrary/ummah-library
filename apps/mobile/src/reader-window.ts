/**
 * Which slice of a long sūrah the verse list draws (pure, so it is tested
 * without a device). A list can only scroll to rows it has drawn, and their
 * heights vary, so a far jump starts the list at the target instead. Earlier
 * āyāt are added back as the reader scrolls up.
 */

/** A jump further than this many āyāt redraws the list at the target. */
const FAR = 20;
/** Near the opening, draw from the first āyah so the sūrah's header is there. */
const NEAR_TOP = 10;
/** Always draw this many, so the list can be scrolled near the sūrah's end. */
const LEAST = 8;
/** How many earlier āyāt each step upwards adds. */
const STEP = 10;

/**
 * Where to start the list for a jump to the āyah at `index`, or null when the
 * list as drawn can simply scroll there.
 */
export function windowForJump(
  index: number,
  start: number,
  topIndex: number,
  total: number,
): number | null {
  if (index >= start && Math.abs(index - topIndex) <= FAR) return null;
  return index < NEAR_TOP ? 0 : Math.max(0, Math.min(index, total - LEAST));
}

export function earlierStart(start: number): number {
  return Math.max(0, start - STEP);
}
