/**
 * Ore — pure logic, no engine or browser dependencies.
 *
 * Some asteroids (ticked "ore" in the level editor) carry ore. Shooting one bursts it into a
 * few ore chunks that fly apart, slow down, and then drift with the world like everything
 * else. Fly into a chunk to add it to your stash. Chunks you miss scroll away.
 */
import { ORE } from '../../design/tuning.ts'
import type { AsteroidSize } from './level.ts'

export interface OreChunk {
  /** Center position. */
  x: number
  y: number
  /** Scatter velocity relative to the scrolling world, px/s. Drag slows it to 0. */
  vx: number
  vy: number
}

/** How many chunks an ore asteroid of this size holds. */
export function oreChunksFor(size: AsteroidSize): number {
  return ORE.chunksPerAsteroid[size]
}

/**
 * `count` chunks bursting out from (x, y), spread evenly around a circle (with a little
 * randomness) so they don't overlap. `random` is injectable for repeatable tests.
 */
export function spawnOreChunks(x: number, y: number, count: number, random: () => number = Math.random): OreChunk[] {
  const start = random() * Math.PI * 2
  return Array.from({ length: count }, (_, i) => {
    const angle = start + (i / count) * Math.PI * 2 + (random() - 0.5) * 0.6
    const speed = ORE.scatterSpeed * (0.6 + random() * 0.4)
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
  })
}

/**
 * Move chunks: their own motion, plus the world's scroll and sideways parallax shift
 * (`worldShiftX` px this frame) like asteroids. Drops chunks below the screen.
 *
 * Their own motion is the scatter from the burst, slowed by drag, plus a light magnet pull
 * toward the ship (at `shipX`, `shipY`) once they're within `magnetRadius` of it: strongest
 * right by the ship, fading to nothing at the edge. Drag also caps how fast the pull can get
 * them moving, so they drift toward you rather than snapping.
 */
export function updateOreChunks(
  chunks: OreChunk[],
  dt: number,
  scrollSpeed: number,
  worldShiftX: number,
  screenHeight: number,
  shipX: number,
  shipY: number,
): OreChunk[] {
  const keep = Math.max(0, 1 - ORE.scatterDrag * dt)
  return chunks
    .map((c) => {
      const pull = magnetPull(shipX - c.x, shipY - c.y)
      const vx = (c.vx + pull.ax * dt) * keep
      const vy = (c.vy + pull.ay * dt) * keep
      return { x: c.x + vx * dt + worldShiftX, y: c.y + (scrollSpeed + vy) * dt, vx, vy }
    })
    .filter((c) => c.y <= screenHeight + 10)
}

/** The magnet's pull (acceleration, px/s²) on a chunk `dx`, `dy` px away from the ship. */
export function magnetPull(dx: number, dy: number): { ax: number; ay: number } {
  const d = Math.hypot(dx, dy)
  if (d === 0 || d >= ORE.magnetRadius) return { ax: 0, ay: 0 }
  const a = ORE.magnetStrength * (1 - d / ORE.magnetRadius)
  return { ax: (dx / d) * a, ay: (dy / d) * a }
}

/** Collect every chunk within `pickupRadius` of the ship's center. */
export function collectOre(chunks: OreChunk[], shipX: number, shipY: number): { remaining: OreChunk[]; collected: number } {
  const remaining = chunks.filter((c) => Math.hypot(c.x - shipX, c.y - shipY) > ORE.pickupRadius)
  return { remaining, collected: chunks.length - remaining.length }
}

/**
 * Where to draw ore flecks on an ore asteroid `w`×`h`: `count` spots (offsets from its center)
 * kept clear of the edges. Picked once when the asteroid appears, so they don't jump around.
 */
export function oreFlecks(w: number, h: number, count: number, random: () => number = Math.random): { dx: number; dy: number }[] {
  const s = ORE.fleckSize
  return Array.from({ length: count }, () => ({
    dx: Math.round((random() - 0.5) * (w - s * 2)),
    dy: Math.round((random() - 0.5) * (h - s * 2)),
  }))
}
