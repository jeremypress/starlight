/**
 * A tap source calls `onTap()` whenever the player taps the screen, until the returned
 * `stop()` is called. Like a `Ticker`, it lets the platform decide where input comes from.
 */
export type TapSource = (onTap: () => void) => () => void

/** The browser's standard tap source: a `touchstart` on the given element. */
export function touchTapSource(element: HTMLElement): TapSource {
  return (onTap) => {
    // passive: we never block the touch, so the browser doesn't wait on the page to deliver it
    // (scrolling/zooming are already off via touch-action, so there's nothing to prevent)
    element.addEventListener('touchstart', onTap, { passive: true })
    return () => element.removeEventListener('touchstart', onTap)
  }
}
