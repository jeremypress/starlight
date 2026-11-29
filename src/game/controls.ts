/**
 * Pure tilt → "joystick" conversion, no browser dependencies.
 */

/**
 * Map a tilt angle (degrees from the calibrated pose) to a -1..1 stick value, with a
 * different range on each side. Negative angles reach -1 at `negativeMax` degrees,
 * positive angles reach +1 at `positiveMax` degrees.
 *
 * Used for forward/back tilt: tilting the phone away from you is more awkward than tilting
 * it toward you, so the forward side needs less tilt for full speed.
 */
export function tiltToStick(angle: number, negativeMax: number, positiveMax: number): number {
  if (angle < 0) return Math.max(angle / negativeMax, -1)
  return Math.min(angle / positiveMax, 1)
}
