/** Scroll speed at the start of a run and once difficulty has fully ramped up, px/s. */
export const START_SCROLL = 100
export const MAX_SCROLL = 400

/**
 * Difficulty parameters that ramp linearly over 5 minutes (300s), then cap.
 */
export function difficultyAt(elapsedSeconds: number) {
  const t = Math.min(elapsedSeconds, 300) / 300 // 0→1 over 5 minutes

  return {
    scrollSpeed: START_SCROLL + t * (MAX_SCROLL - START_SCROLL), // 100 → 400 px/s, automatic
    asteroidExtraSpeed: t * 250, // 0 → 250 px/s on top of scroll speed
  }
}
