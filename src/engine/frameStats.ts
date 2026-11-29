/**
 * Frame-time bookkeeping for the debug frame meter — pure logic, no canvas or browser.
 *
 * A "dropped frame" is when one frame takes noticeably longer than normal (the screen
 * shows the previous picture twice, which you see as a stutter). "Normal" is the median
 * frame time, so this works on both 60Hz (≈16.7ms) and 120Hz (≈8.3ms) phones.
 */

export interface FrameSample {
  /** How long this frame took, in milliseconds. */
  ms: number
  /** The player tapped during this frame. */
  tapped: boolean
}

export interface FrameSummary {
  fps: number
  /** Median frame time, ms — the phone's normal pace. */
  typicalMs: number
  /** Slowest frame in the window, ms. */
  worstMs: number
  /** Frames in the window that took over 1.5× the typical time. */
  drops: number
  /** How many of those drops happened on a frame with a tap. */
  dropsOnTap: number
  /** Frames in the window that had a tap. */
  taps: number
}

export const DROP_FACTOR = 1.5

/** Keeps the last `capacity` frame samples. */
export class FrameStats {
  readonly samples: FrameSample[] = []

  constructor(readonly capacity = 120) {}

  clear() {
    this.samples.length = 0
  }

  record(ms: number, tapped: boolean) {
    this.samples.push({ ms, tapped })
    if (this.samples.length > this.capacity) this.samples.shift()
  }

  summary(): FrameSummary {
    const n = this.samples.length
    if (n === 0) return { fps: 0, typicalMs: 0, worstMs: 0, drops: 0, dropsOnTap: 0, taps: 0 }
    const sorted = this.samples.map((s) => s.ms).sort((a, b) => a - b)
    const typicalMs = sorted[Math.floor(n / 2)]
    const total = sorted.reduce((sum, ms) => sum + ms, 0)
    let drops = 0
    let dropsOnTap = 0
    let taps = 0
    for (const s of this.samples) {
      if (s.tapped) taps++
      if (s.ms > typicalMs * DROP_FACTOR) {
        drops++
        if (s.tapped) dropsOnTap++
      }
    }
    return { fps: (n * 1000) / total, typicalMs, worstMs: sorted[n - 1], drops, dropsOnTap, taps }
  }
}
