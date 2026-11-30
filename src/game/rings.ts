/**
 * Rings — pure logic, no engine or browser dependencies.
 *
 * A ring floats in space, seen from above at a slant, so it's drawn as a wide, flat oval. You
 * "fly through" it when it scrolls past the ship's position while the ship is inside its
 * opening.
 */

import { RINGS } from '../../design/tuning.ts'

/** Half-width and half-height of the ring's oval, px. */
export const RING_RX = RINGS.width / 2
export const RING_RY = RINGS.height / 2
/** The ship's center must be within this far (sideways) of the ring's center to count as through. */
export const RING_CATCH = RINGS.catchDistance
/** How long the "got it" pop animation lasts, s. */
export const RING_POP_TIME = RINGS.popTime

export type RingState = 'ahead' | 'passed'

export interface Ring {
  /** Center position. */
  x: number
  y: number
  state: RingState
  /** Seconds since it was passed (drives the pop animation). */
  popTimer: number
}

export function newRing(x: number, y: number): Ring {
  return { x, y, state: 'ahead', popTimer: 0 }
}

/**
 * Check a ring that hasn't been collected yet. It's collected on any frame where it crosses
 * the ship's height, in either direction, while the ship is inside its opening. Missing it
 * doesn't use it up: you can circle back and fly through it from above or below.
 * Measured relative to the ship (`prevRingY` and `prevShipY` are last frame's).
 */
export function judgeRing(
  ring: Ring,
  prevRingY: number,
  prevShipY: number,
  shipX: number,
  shipY: number,
): RingState {
  if (ring.state !== 'ahead') return ring.state
  const before = prevRingY - prevShipY
  const now = ring.y - shipY
  const crossed = (before < 0 && now >= 0) || (before > 0 && now <= 0)
  return crossed && Math.abs(shipX - ring.x) <= RING_CATCH ? 'passed' : 'ahead'
}
