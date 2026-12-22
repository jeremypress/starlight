/**
 * Pure functions for asteroid spawn logic — no Phaser dependencies.
 */

/**
 * Returns the number of milliseconds between asteroid spawns
 * based on how far the player has traveled (in pixels).
 *
 * Starts slow (~2s between spawns) and ramps up to fast (~400ms)
 * as distance increases.
 */
export function spawnIntervalMs(distanceTraveled: number): number {
  const startInterval = 800
  const minInterval = 150
  // Every 3000px of distance, interval drops by half (exponential ramp)
  const decay = Math.pow(0.5, distanceTraveled / 3000)
  return minInterval + (startInterval - minInterval) * decay
}

/**
 * Generates a random asteroid size (width, height) in pixels.
 * Pixel-art style: blocky rectangles with integer sizes.
 * Used as a fallback when sprite textures are missing.
 */
export function randomAsteroidSize(): { w: number; h: number } {
  const w = 20 + Math.floor(Math.random() * 40) // 20–59
  const h = 16 + Math.floor(Math.random() * 30) // 16–45
  return { w, h }
}

export const ASTEROID_SPRITE_KEYS = ['asteroid-a', 'asteroid-b', 'asteroid-c'] as const
export type AsteroidSpriteKey = (typeof ASTEROID_SPRITE_KEYS)[number]

/** Picks one of the available asteroid sprite keys at random. */
export function pickAsteroidKey(
  available: readonly string[] = ASTEROID_SPRITE_KEYS,
  rand = Math.random,
): string {
  if (available.length === 0) {
    return ASTEROID_SPRITE_KEYS[0]
  }
  return available[Math.floor(rand() * available.length)]
}

/**
 * Scale for a 32×32 sprite so on-screen size stays in the old ~20–60px range.
 */
export function randomAsteroidScale(rand = Math.random): number {
  const scales = [0.75, 1, 1.25, 1.5, 2]
  return scales[Math.floor(rand() * scales.length)]
}

/**
 * Picks a random horizontal x-position for spawning,
 * biased toward the player's current x so they have to dodge.
 * Spread widens slightly so some asteroids still appear at the edges.
 */
export function spawnXNearPlayer(playerX: number, gameWidth = 360): number {
  // 30% chance: fully random position anywhere on screen
  if (Math.random() < 0.3) {
    return Math.floor(Math.random() * gameWidth)
  }
  // 70% chance: biased toward player with wider spread
  const spread = 160
  const offset = (Math.random() + Math.random() - 1) * spread
  return Math.max(0, Math.min(gameWidth, Math.floor(playerX + offset)))
}
