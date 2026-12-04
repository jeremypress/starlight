/**
 * Laser bolts — pure logic, no engine or browser dependencies.
 *
 * A bolt is a projectile: a small object that's created at the ship's nose and then
 * moves on its own every frame until it leaves the screen (or, later, hits something).
 */
import { rectsOverlap, type Rect } from './collision.ts'
import { GUNS } from '../../design/tuning.ts'

export const BOLT_W = GUNS.boltWidth
export const BOLT_H = GUNS.boltHeight
export const BOLT_SPEED = GUNS.boltSpeed // px/s, upward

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

/**
 * The area a bolt swept through this frame: its current box stretched down to where it was
 * last frame. Testing this instead of just the current box stops fast bolts "tunneling" —
 * jumping clean over a thin asteroid between two frames without ever overlapping it.
 */
export function boltSweptRect(bolt: Bolt, dt: number): Rect {
  const travel = BOLT_SPEED * dt
  return { x: bolt.x - BOLT_W / 2, y: bolt.y - BOLT_H / 2, w: BOLT_W, h: BOLT_H + travel }
}

/**
 * Match bolts against targets. Each bolt hits at most one target — the lowest one it touches,
 * since it's flying up and reaches that one first — and each target can only be hit once.
 * Returns the bolts that missed, and the indices of the targets that were hit, each with
 * the bolt that hit it.
 */
export function resolveBoltHits(
  bolts: Bolt[],
  targets: Rect[],
  dt: number,
): { remaining: Bolt[]; hitTargets: Map<number, Bolt> } {
  const hitTargets = new Map<number, Bolt>()
  const remaining: Bolt[] = []
  for (const bolt of bolts) {
    const swept = boltSweptRect(bolt, dt)
    let hit = -1
    targets.forEach((t, i) => {
      if (hitTargets.has(i) || !rectsOverlap(swept, t)) return
      if (hit === -1 || t.y + t.h > targets[hit].y + targets[hit].h) hit = i
    })
    if (hit === -1) remaining.push(bolt)
    else hitTargets.set(hit, bolt)
  }
  return { remaining, hitTargets }
}
