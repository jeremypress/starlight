/**
 * The level timeline: what the game plays, whatever tool the level was designed in.
 * Pure logic, no engine or browser dependencies.
 *
 * A level is a list of events keyed by distance (px the world has scrolled): "a section
 * starts here", "put an asteroid at the top of the screen here". Keying by distance rather
 * than time keeps spacing on screen the same even when the scroll speed changes.
 * Levels are designed in LDtk; src/game/ldtk.ts turns the LDtk file into a `Level`.
 */

// ---- Things that can be placed --------------------------------------------------------

export type AsteroidSize = 'small' | 'medium' | 'big'

/** Width × height of each asteroid size, px. */
export const ASTEROID_SIZES: Record<AsteroidSize, { w: number; h: number }> = {
  small: { w: 24, h: 20 },
  medium: { w: 40, h: 32 },
  big: { w: 58, h: 44 },
}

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

export type Thing = AsteroidThing | RingThing

// ---- Sections and the timeline --------------------------------------------------------

export interface SectionSettings {
  /** Scroll speed, px/s. The game eases to it rather than jumping. */
  speed: number
  /** Whether tapping fires. Off hides the ammo dots too. */
  guns: boolean
  /** Whether random asteroids keep falling, on top of the placed ones. */
  randomAsteroids: boolean
}

/** Used before the first section starts, and for any setting a level doesn't specify. */
export const DEFAULT_SETTINGS: SectionSettings = { speed: 80, guns: true, randomAsteroids: false }

export type LevelEvent =
  /** Place `thing` at the top of the screen, centered at horizontal position `x`. */
  | { at: number; kind: 'spawn'; x: number; thing: Thing }
  /** A section starts: switch to its settings. */
  | { at: number; kind: 'section'; name: string; settings: SectionSettings }

export interface Level {
  /** Sorted by `at`: the distance scrolled, px, when the event happens. */
  events: LevelEvent[]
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
