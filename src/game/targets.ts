/**
 * Targets — pure logic, no engine or browser dependencies.
 *
 * A target is a square of concentric rings floating in space. Any bolt that hits it destroys
 * it; a bolt whose center passes through the bullseye (the middle column, `bullseyeSize`
 * wide) scores a bullseye. Bolts fly straight up, so only the horizontal offset matters.
 */
import { TARGETS } from '../../design/tuning.ts'

export interface Target {
  /** Center position. */
  x: number
  y: number
  /** Velocity relative to the scrolling world, px/s. */
  vx: number
  vy: number
}

export type TargetHit = 'bullseye' | 'hit'

/** Was this a bullseye? `boltX` is the bolt's center when it hit. */
export function targetHitKind(boltX: number, target: Target): TargetHit {
  return Math.abs(boltX - target.x) <= TARGETS.bullseyeSize / 2 ? 'bullseye' : 'hit'
}
