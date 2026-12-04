/**
 * The level timeline: what the game plays, whatever tool the level was designed in.
 * Pure logic, no engine or browser dependencies.
 *
 * A level is a list of events keyed by distance (px the world has scrolled): "a section
 * starts here", "put an asteroid at the top of the screen here". Keying by distance rather
 * than time keeps spacing on screen the same even when the scroll speed changes.
 * Levels are designed in the level editor (`pnpm levels`); src/game/levelFile.ts turns
 * design/level.json into a `Level`.
 */

// ---- Things that can be placed --------------------------------------------------------

import { ASTEROID_SIZES, ENDLESS } from '../../design/tuning.ts'

export { ASTEROID_SIZES }
export type AsteroidSize = keyof typeof ASTEROID_SIZES

export interface AsteroidThing {
  kind: 'asteroid'
  size: AsteroidSize
  /** Sideways speed, px/s. Negative drifts left, positive drifts right. */
  vx: number
  /** Speed relative to the scrolling world, px/s. Positive falls toward you faster than the scroll; negative lags behind it. */
  vy: number
}

export interface RingThing {
  kind: 'ring'
}

export interface TargetThing {
  kind: 'target'
  /** Same as an asteroid's: sideways speed, and speed relative to the scrolling world, px/s. */
  vx: number
  vy: number
}

export type Thing = AsteroidThing | RingThing | TargetThing

// ---- Sections and the timeline --------------------------------------------------------

export interface SectionSettings {
  /** Scroll speed, px/s. */
  speed: number
  /** Seconds the speed takes to ease from the previous section's to this one's, once the ship crosses the section's start. 0 = instant. */
  ease: number
  /** Whether tapping fires. Off hides the ammo dots too. */
  guns: boolean
  /** Whether random asteroids keep falling, on top of the placed ones. */
  randomAsteroids: boolean
}

/** Used before the first section starts, and for any setting a level doesn't specify. */
export const DEFAULT_SETTINGS: SectionSettings = { speed: ENDLESS.startSpeed, ease: 0.75, guns: true, randomAsteroids: false }

export type LevelEvent =
  /** Place `thing` at the top of the screen, centered at horizontal position `x`. */
  | { at: number; kind: 'spawn'; x: number; thing: Thing }
  /** A section starts: switch to its settings. */
  | { at: number; kind: 'section'; name: string; settings: SectionSettings }

/** Where a section is in the level. */
export interface LevelSection {
  /** Distance into the level where the section starts, px. */
  start: number
  length: number
}

export interface Level {
  /** Sorted by `at`: the distance scrolled, px, when the event happens. */
  events: LevelEvent[]
  /** In play order. */
  sections: LevelSection[]
  /** Total distance of all sections, px. After this the endless asteroid run takes over. */
  length: number
}

/**
 * Events whose distance was reached during this frame: after `from`, up to and including `to`.
 * Call it every frame with last frame's distance and this frame's. (Events at distance 0 are
 * included when `from` is below 0, so start a run with `from = -1`.)
 */
export function eventsReached(level: Level, from: number, to: number): LevelEvent[] {
  return level.events.filter((e) => e.at > from && e.at <= to)
}
