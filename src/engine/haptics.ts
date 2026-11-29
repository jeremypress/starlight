/**
 * Haptics: buzzes from the phone's vibration motor, used as "feel" feedback.
 *
 * A haptic is described as a pattern of events in a platform-neutral way, so each native
 * shell can play it with its best equivalent (Core Haptics on iOS, VibrationEffect on Android):
 * - intensity (0–1): how strong.
 * - sharpness (0–1): the character — 0 is a round, deep thud; 1 is a crisp, tight click.
 * - duration: none = a single instant tap ("transient"); seconds = a sustained buzz
 *   ("continuous"), optionally fading out to nothing over its length.
 */
export interface HapticEvent {
  /** Seconds after the pattern starts. */
  time: number
  intensity: number
  sharpness: number
  /** Seconds. Omit for an instant tap. */
  duration?: number
  /** For sustained buzzes: fade from full intensity to zero over the duration. */
  fadeOut?: boolean
}

export type HapticPattern = HapticEvent[]

/** Plays a haptic pattern. Platforms without haptics (e.g. iPhone Safari) use `noHaptics`. */
export type Haptics = (pattern: HapticPattern) => void

export const noHaptics: Haptics = () => {}
