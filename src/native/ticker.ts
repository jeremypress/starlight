import type { Ticker } from '../engine/index.ts'

declare global {
  interface Window {
    /** Called by the iOS shell on every screen refresh (CADisplayLink), with its timestamp in ms. */
    starlightTick?: (nowMs: number) => void
  }
}

/**
 * Game loop driven by the iOS shell's display timer instead of `requestAnimationFrame`.
 *
 * Why: in Low Power Mode WebKit runs `requestAnimationFrame` off its own 30fps timer, and
 * touches knock that timer off rhythm (a ~57ms frame, then a short catch-up one). The native
 * `CADisplayLink` fires exactly in step with the screen, unaffected by touches.
 */
export const nativeTicker: Ticker = (onFrame) => {
  window.starlightTick = onFrame
  return () => {
    if (window.starlightTick === onFrame) window.starlightTick = undefined
  }
}
