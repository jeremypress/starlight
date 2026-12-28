/**
 * The ship's shield — pure logic, no engine or browser dependencies.
 *
 * The ship starts each run (and each checkpoint retry) with one shield. The first hit pops it
 * and the ship is briefly invincible, so whatever hit it (or the rock right behind it) can't
 * kill it a moment later. Any hit after that, once the invincibility has worn off, is fatal.
 *
 * Brief invincibility after being hit ("i-frames", short for invincibility frames) is a
 * classic arcade convention; the ship blinks while it lasts so the player can see it.
 */
import { SHIELD } from '../../design/tuning.ts'

export interface Shield {
  /** Whether the shield is still up. */
  up: boolean
  /** Seconds of invincibility left after the shield popped. 0 = vulnerable. */
  invincible: number
}

export function fullShield(): Shield {
  return { up: true, invincible: 0 }
}

/** What a hit did: popped the shield, killed the ship, or nothing (still invincible). */
export type HitResult = 'popped' | 'dead' | 'ignored'

/** The ship was hit. Returns the new shield and what happened. */
export function hitShip(shield: Shield): { shield: Shield; result: HitResult } {
  if (shield.invincible > 0) return { shield, result: 'ignored' }
  if (shield.up) return { shield: { up: false, invincible: SHIELD.invincibleTime }, result: 'popped' }
  return { shield, result: 'dead' }
}

/** Count invincibility down by `dt` seconds. */
export function updateShield(shield: Shield, dt: number): Shield {
  if (shield.invincible === 0) return shield
  return { ...shield, invincible: Math.max(0, shield.invincible - dt) }
}

/** While invincible the ship blinks: hidden for every other `blinkInterval`. */
export function shipVisible(shield: Shield): boolean {
  if (shield.invincible === 0) return true
  return Math.floor(shield.invincible / SHIELD.blinkInterval) % 2 === 0
}
