import type { TapSource } from '../engine/index.ts'
import { sendToNative } from './bridge.ts'

declare global {
  interface Window {
    /** Called by the iOS shell once per tap, just before the frame tick. */
    starlightTap?: () => void
  }
}

/**
 * Taps caught by the iOS shell's native overlay instead of by the web page.
 *
 * Why: each touch the web view handles costs a frame on the app's main thread. The overlay
 * catches taps natively and the shell passes them in with the next frame tick. Capture is
 * only on while playing (see `setTouchCapture`), so HTML buttons keep working.
 */
export const nativeTapSource: TapSource = (onTap) => {
  window.starlightTap = onTap
  return () => {
    if (window.starlightTap === onTap) window.starlightTap = undefined
  }
}

/**
 * Turn the native tap overlay on or off. While on, it swallows every touch except those inside
 * `passThrough` elements (e.g. the Pause button), which reach the page as normal.
 */
export function setTouchCapture(enabled: boolean, passThrough: (Element | null)[] = []) {
  const rects = passThrough
    .filter((el): el is Element => el !== null)
    .map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    })
  sendToNative({ type: 'touchCapture', enabled, passThrough: rects })
}
