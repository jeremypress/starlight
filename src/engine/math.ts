/** Small math helpers. Plain functions, no canvas or browser dependencies. */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Random integer from `min` to `max`, both included. */
export function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}

/** Random decimal number from `min` up to (not including) `max`. */
export function randomFloat(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

/** Keep `value` inside 0..size by wrapping around (going off one edge brings you back on the other). */
export function wrap(value: number, size: number): number {
  return ((value % size) + size) % size
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180
}
