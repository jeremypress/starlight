/**
 * Pure functions for asteroid spawn logic — no engine or browser dependencies.
 */
import { ENDLESS } from '../../design/tuning.ts'

/**
 * Milliseconds between random asteroid spawns, `distanceTraveled` px into the endless run.
 * Starts at `spawnIntervalStart` and shrinks toward `spawnIntervalMin`, the gap above the
 * minimum halving every `spawnHalvingDistance` px.
 */
export function spawnIntervalMs(distanceTraveled: number): number {
  const decay = Math.pow(0.5, distanceTraveled / ENDLESS.spawnHalvingDistance)
  return ENDLESS.spawnIntervalMin + (ENDLESS.spawnIntervalStart - ENDLESS.spawnIntervalMin) * decay
}

/**
 * Generates a random asteroid size (width, height) in pixels.
 * Pixel-art style: blocky rectangles with integer sizes.
 */
export function randomAsteroidSize(): { w: number; h: number } {
  const { asteroidWidth: w, asteroidHeight: h } = ENDLESS
  return {
    w: w.min + Math.floor(Math.random() * (w.max - w.min + 1)),
    h: h.min + Math.floor(Math.random() * (h.max - h.min + 1)),
  }
}

/**
 * Picks a random horizontal x-position for spawning,
 * biased toward the player's current x so they have to dodge.
 * Spread widens slightly so some asteroids still appear at the edges.
 */
export function spawnXNearPlayer(playerX: number, gameWidth = 360): number {
  // Some chance: fully random position anywhere on screen
  if (Math.random() < ENDLESS.anywhereChance) {
    return Math.floor(Math.random() * gameWidth)
  }
  // Otherwise: biased toward the player
  const spread = ENDLESS.nearShipSpread
  const offset = (Math.random() + Math.random() - 1) * spread
  return Math.max(0, Math.min(gameWidth, Math.floor(playerX + offset)))
}
