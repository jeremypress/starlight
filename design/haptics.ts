/**
 * How moments *feel* — the game's haptic patterns. Design file: values only.
 *
 * A pattern is a list of events, each at `time` seconds from the start:
 *   intensity  0–1, how strong
 *   sharpness  0–1, dull thud (0) to crisp click (1)
 *   duration   seconds; leave it out for a single tap
 *   fadeOut    true = the buzz dies away over its duration instead of stopping dead
 */
import type { HapticPattern } from '../src/engine/index.ts'

/** Firing a bolt: one soft, medium-crisp tick. Kept light since you fire a lot. */
export const FIRE_HAPTIC: HapticPattern = [{ time: 0, intensity: 0.5, sharpness: 0.5 }]

/** The shield popping: a heavy thump and a crackle, a warning that the next hit is fatal. */
export const SHIELD_POP_HAPTIC: HapticPattern = [
  { time: 0, intensity: 1, sharpness: 0.3 },
  { time: 0.01, intensity: 0.8, sharpness: 0.9, duration: 0.25, fadeOut: true },
]

/** Collecting an ore chunk: one tiny bright tick, like picking up a coin. */
export const ORE_HAPTIC: HapticPattern = [{ time: 0, intensity: 0.5, sharpness: 1 }]

/** Flying through a ring: two quick bright taps, a little "ding-ding" reward. */
export const RING_HAPTIC: HapticPattern = [
  { time: 0, intensity: 0.6, sharpness: 0.9 },
  { time: 0.07, intensity: 0.9, sharpness: 1 },
]

/** Shooting a target, off-center: a solid knock. */
export const TARGET_HIT_HAPTIC: HapticPattern = [
  { time: 0, intensity: 0.8, sharpness: 0.6 },
  { time: 0.01, intensity: 0.5, sharpness: 0.3, duration: 0.1, fadeOut: true },
]

/** Bullseye! A hard crack, a second crack, and a long deep rumble. */
export const BULLSEYE_HAPTIC: HapticPattern = [
  { time: 0, intensity: 1, sharpness: 1 },
  { time: 0.06, intensity: 1, sharpness: 0.7 },
  { time: 0.07, intensity: 1, sharpness: 0.1, duration: 0.35, fadeOut: true },
]

/**
 * An asteroid exploding: a sharp crack, then a short low rumble that dies away. Closer
 * explosions are stronger, deeper and rumble longer; far ones are a light, crisper tap.
 */
export const EXPLOSION_HAPTIC = {
  /** Explosions this close to the ship (px) feel full strength… */
  nearDistance: 80,
  /** …fading to their weakest at this distance and beyond (about the screen's height). */
  farDistance: 600,
  /** How strong the farthest explosions still feel (0–1), so distant hits aren't silent. */
  farStrength: 0.3,
  /** The crack's sharpness. Its intensity is the explosion's strength. */
  crackSharpness: 0.8,
  /** The rumble's strength, as a fraction of the crack's. */
  rumbleStrength: 0.7,
  /** The rumble's sharpness right by the ship… */
  rumbleSharpnessNear: 0.15,
  /** …and how much crisper (less "boom") it gets as explosions get farther away. */
  rumbleSharpnessFarExtra: 0.3,
  /** Rumble length for the farthest explosions, s… */
  rumbleDurationFar: 0.08,
  /** …plus this much more for the nearest. */
  rumbleDurationNearExtra: 0.1,
}
