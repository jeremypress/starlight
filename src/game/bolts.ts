/**
 * Laser bolts — pure logic, no engine or browser dependencies.
 *
 * A bolt is a projectile: a small object that's created at the ship's nose and then
 * moves on its own every frame until it leaves the screen (or, later, hits something).
 */

export const BOLT_W = 3
export const BOLT_H = 12
export const BOLT_SPEED = 700 // px/s, upward

export interface Bolt {
  /** Center position. */
  x: number
  y: number
}

/**
 * Move every bolt up by `BOLT_SPEED * dt` and drop the ones that have flown off the top.
 * Multiplying by `dt` (seconds since last frame) keeps the speed the same at any frame rate.
 */
export function updateBolts(bolts: Bolt[], dt: number): Bolt[] {
  return bolts
    .map((b) => ({ x: b.x, y: b.y - BOLT_SPEED * dt }))
    .filter((b) => b.y + BOLT_H / 2 > 0)
}
