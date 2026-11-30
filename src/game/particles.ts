/**
 * Particles — pure logic, no engine or browser dependencies.
 *
 * A particle is a tiny short-lived square with its own velocity. An explosion is just a
 * burst of them flying outward from one spot, slowing down and fading until they vanish.
 * Lots of simple pieces moving independently reads as "debris" to the eye.
 */

import { PALETTE } from '../../design/palette.ts'

export interface Particle {
  x: number
  y: number
  /** Velocity, px/s. */
  vx: number
  vy: number
  size: number
  color: string
  /** Seconds left to live, and how long it lived in total (for fading). */
  life: number
  maxLife: number
}

const FIRE_COLORS = [PALETTE.fireYellow, PALETTE.fireOrange, PALETTE.fireWhite]
const DRAG = 3 // per second: how quickly debris slows down

/**
 * A burst of debris for a destroyed box of size `w`×`h` centered at (x, y), colored `color`.
 * `baseVx`/`baseVy` is the velocity the asteroid was moving at, so debris keeps drifting
 * with the world instead of stopping dead. Bigger asteroids make more pieces.
 * `random` is injectable so results can be made repeatable in tests.
 */
export function spawnExplosion(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  baseVx: number,
  baseVy: number,
  random: () => number = Math.random,
): Particle[] {
  const count = 8 + Math.round(((w * h) / (59 * 45)) * 8) // 8 (tiny) .. 16 (biggest)
  const particles: Particle[] = []
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const speed = 60 + random() * 160
    const life = 0.35 + random() * 0.4
    // About a third of the pieces are fire, the rest rock
    const isFire = random() < 0.35
    particles.push({
      x: x + (random() - 0.5) * w * 0.6,
      y: y + (random() - 0.5) * h * 0.6,
      vx: baseVx + Math.cos(angle) * speed,
      vy: baseVy + Math.sin(angle) * speed,
      size: isFire ? 2 : 2 + Math.floor(random() * 3), // 2..4 px squares
      color: isFire ? FIRE_COLORS[Math.floor(random() * FIRE_COLORS.length)] : color,
      life,
      maxLife: life,
    })
  }
  return particles
}

/**
 * Move every particle, slow its outward motion with drag, age it, and drop dead ones.
 * `baseVy` is the world's scroll speed: drag pulls velocity toward it (debris settles into
 * drifting with the background) rather than toward a dead stop.
 */
export function updateParticles(particles: Particle[], dt: number, baseVy: number): Particle[] {
  const keep = Math.max(0, 1 - DRAG * dt)
  return particles
    .map((p) => ({
      ...p,
      x: p.x + p.vx * dt,
      y: p.y + p.vy * dt,
      vx: p.vx * keep,
      vy: baseVy + (p.vy - baseVy) * keep,
      life: p.life - dt,
    }))
    .filter((p) => p.life > 0)
}

/** 1 when fresh, fading to 0 as it dies. */
export function particleAlpha(p: Particle): number {
  return Math.max(0, p.life / p.maxLife)
}
