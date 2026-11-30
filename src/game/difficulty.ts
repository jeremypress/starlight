import { ENDLESS } from '../../design/tuning.ts'

/** Endless-run difficulty `elapsedSeconds` into it: ramps linearly over `ENDLESS.rampTime`, then caps. */
export function difficultyAt(elapsedSeconds: number) {
  const t = Math.min(elapsedSeconds, ENDLESS.rampTime) / ENDLESS.rampTime // 0→1

  return {
    scrollSpeed: ENDLESS.startSpeed + t * (ENDLESS.maxSpeed - ENDLESS.startSpeed),
    asteroidExtraSpeed: t * ENDLESS.maxAsteroidExtraSpeed, // on top of scroll speed
  }
}
