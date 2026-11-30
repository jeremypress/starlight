/**
 * The game's haptic patterns — how each moment *feels*. Tweak the numbers here.
 * See src/engine/haptics.ts for what intensity / sharpness / duration mean.
 */
import type { HapticPattern } from '../engine/index.ts'

/** Firing a bolt: one soft, medium-crisp tick. Kept light since you fire a lot. */
export const FIRE_HAPTIC: HapticPattern = [{ time: 0, intensity: 0.5, sharpness: 0.5 }]

/** Explosions this close to the ship (px) feel full strength... */
const NEAR_DISTANCE = 80
/** ...fading to their weakest at this distance and beyond (about the screen's height). */
const FAR_DISTANCE = 600
/** How strong the farthest explosions still feel (0–1), so distant hits aren't silent. */
const FAR_STRENGTH = 0.3

/** 1 for explosions right by the ship, down to `FAR_STRENGTH` for far ones. */
export function explosionCloseness(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - NEAR_DISTANCE) / (FAR_DISTANCE - NEAR_DISTANCE)))
  return 1 - t * (1 - FAR_STRENGTH)
}

/**
 * An asteroid exploding `distance` px from the ship: a sharp crack, then a short low rumble
 * that dies away. Closer explosions are stronger, deeper and rumble longer; far ones are a
 * light, crisper tap — your brain reads that difference as near vs far.
 */
export function explosionHaptic(distance: number): HapticPattern {
  const c = explosionCloseness(distance) // 1 near … 0.3 far
  return [
    { time: 0, intensity: c, sharpness: 0.8 }, // crack
    {
      time: 0.01,
      intensity: 0.7 * c,
      sharpness: 0.15 + (1 - c) * 0.3, // far rumbles are a little crisper (less "boom")
      duration: 0.08 + 0.1 * c, // 0.18s near … ~0.11s far
      fadeOut: true,
    },
  ]
}

/** Flying through a ring: two quick bright taps, a little "ding-ding" reward. */
export const RING_HAPTIC: HapticPattern = [
  { time: 0, intensity: 0.6, sharpness: 0.9 },
  { time: 0.07, intensity: 0.9, sharpness: 1 },
]
