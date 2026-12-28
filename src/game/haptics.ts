/**
 * Haptic logic: builds patterns that depend on what's happening, from the values in
 * design/haptics.ts. See src/engine/haptics.ts for what the pattern fields mean.
 */
import type { HapticPattern } from '../engine/index.ts'
import { EXPLOSION_HAPTIC as E } from '../../design/haptics.ts'

export { FIRE_HAPTIC, ORE_HAPTIC, RING_HAPTIC, SHIELD_POP_HAPTIC } from '../../design/haptics.ts'

/** 1 for explosions right by the ship, down to `farStrength` for far ones. */
export function explosionCloseness(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - E.nearDistance) / (E.farDistance - E.nearDistance)))
  return 1 - t * (1 - E.farStrength)
}

/** An asteroid exploding `distance` px from the ship: crack, then a rumble that dies away. */
export function explosionHaptic(distance: number): HapticPattern {
  const c = explosionCloseness(distance) // 1 near … farStrength far
  return [
    { time: 0, intensity: c, sharpness: E.crackSharpness }, // crack
    {
      time: 0.01,
      intensity: E.rumbleStrength * c,
      sharpness: E.rumbleSharpnessNear + (1 - c) * E.rumbleSharpnessFarExtra,
      duration: E.rumbleDurationFar + E.rumbleDurationNearExtra * c,
      fadeOut: true,
    },
  ]
}
