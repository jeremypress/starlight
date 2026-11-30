/**
 * The level script — pure data plus a tiny runner, no engine or browser dependencies.
 *
 * A designed level is a timeline: "when the world has scrolled this far, do this". Events
 * are keyed by distance (px scrolled), not time, so spacing on screen stays the same even
 * if the scroll speed changes. Edit `TECH_PREVIEW` to rearrange the level.
 */

export type LevelEvent =
  /** A ring to fly through, appearing at the top of the screen at horizontal position `x`. */
  | { at: number; kind: 'ring'; x: number }
  /** Random asteroids start falling from here on. */
  | { at: number; kind: 'asteroids' }

/**
 * The tech preview level. For reference: the world scrolls about 80 px/s at the start, and
 * a ring takes about 6 seconds to fall from the top of the screen to the ship.
 * The screen is 360 px wide; the ship starts at x = 180.
 */
export const TECH_PREVIEW: LevelEvent[] = [
  // Flying lesson: one ring right in front of you, so you see what a ring is
  { at: 100, kind: 'ring', x: 180 },
  // Another, off to the left: you have to steer to make it
  { at: 300, kind: 'ring', x: 100 },
  // Two close together, right then left
  { at: 520, kind: 'ring', x: 270 },
  { at: 600, kind: 'ring', x: 90 },
  // Then the old endless asteroid run takes over
  { at: 900, kind: 'asteroids' },
]

/**
 * Events whose distance was reached during this frame: after `from`, up to and including `to`.
 * Call it every frame with last frame's distance and this frame's.
 */
export function eventsReached(level: LevelEvent[], from: number, to: number): LevelEvent[] {
  return level.filter((e) => e.at > from && e.at <= to)
}
