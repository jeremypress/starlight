/**
 * Ammo and reloading — pure logic, no engine or browser dependencies.
 *
 * The ship holds a small clip of shots. After you stop firing, a short pause passes and
 * then the missing shots come back one at a time:
 * - Partly spent clip: the pause is short, and you can keep firing (which restarts it).
 * - Empty clip: the pause is long, and you can't fire until the clip is full again,
 *   so emptying it is a commitment.
 */

export const CLIP_SIZE = 3
/** Seconds after the last shot before an empty clip starts refilling. */
export const EMPTY_RELOAD_PAUSE = 3
/** Seconds after the last shot before a partly spent clip starts refilling. */
export const PARTIAL_RELOAD_PAUSE = 1.5
/** Seconds between each shot coming back during a reload. */
export const RELOAD_STEP = 0.15

export interface Ammo {
  /** Shots ready to fire, 0..CLIP_SIZE. */
  shots: number
  /** Seconds since the last shot while the clip isn't full, or null when it's full. */
  sinceShot: number | null
  /** Shots left right after the last shot; refilled shots are added on top of this. */
  shotsAfterLastFire: number
  /** True when the clip was emptied: no firing until it's full again. */
  locked: boolean
}

export function fullAmmo(): Ammo {
  return { shots: CLIP_SIZE, sinceShot: null, shotsAfterLastFire: CLIP_SIZE, locked: false }
}

function reloadPause(ammo: Ammo): number {
  return ammo.locked ? EMPTY_RELOAD_PAUSE : PARTIAL_RELOAD_PAUSE
}

/** Try to fire one shot. Returns the new ammo state and whether a shot actually fired. */
export function fire(ammo: Ammo): { ammo: Ammo; fired: boolean } {
  if (ammo.locked || ammo.shots === 0) return { ammo, fired: false }
  const shots = ammo.shots - 1
  return { ammo: { shots, sinceShot: 0, shotsAfterLastFire: shots, locked: shots === 0 }, fired: true }
}

/** Advance the reload by `dt` seconds. After the pause, shots return one by one. */
export function updateAmmo(ammo: Ammo, dt: number): Ammo {
  if (ammo.sinceShot === null) return ammo
  const sinceShot = ammo.sinceShot + dt
  const refilled = Math.max(0, Math.floor((sinceShot - reloadPause(ammo)) / RELOAD_STEP) + 1)
  const shots = Math.min(CLIP_SIZE, ammo.shotsAfterLastFire + refilled)
  if (shots === CLIP_SIZE) return fullAmmo()
  return { ...ammo, shots, sinceShot }
}
