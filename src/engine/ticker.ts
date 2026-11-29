/**
 * A ticker decides *when* the game loop runs: it calls `onFrame(nowMs)` once per frame
 * until the returned `stop()` is called. `nowMs` is a timestamp in milliseconds, used to
 * work out `dt` — it only needs to be consistent with itself, not with any other clock.
 */
export type Ticker = (onFrame: (nowMs: number) => void) => () => void

/** The browser's standard ticker: `requestAnimationFrame`, once per screen refresh. */
export const animationFrameTicker: Ticker = (onFrame) => {
  let id = 0
  const loop = (now: number) => {
    onFrame(now)
    id = requestAnimationFrame(loop)
  }
  id = requestAnimationFrame(loop)
  return () => cancelAnimationFrame(id)
}
