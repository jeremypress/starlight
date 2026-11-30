import type { SafeArea, Scene } from './Scene.ts'
import { DROP_FACTOR, FrameStats, type FrameSummary } from './frameStats.ts'
import { drawRect, drawText, setSubpixels } from './draw.ts'
import { animationFrameTicker, type Ticker } from './ticker.ts'
import { touchTapSource, type TapSource } from './taps.ts'

export interface GameOptions {
  /** The "logical" resolution the game is drawn at, in game pixels. Width is fixed; */
  width: number
  /** height is a minimum — on screens taller than width:height it grows to fill them. */
  height: number
  /** Color the screen is cleared to at the start of every frame. */
  background: string
  /** What drives the game loop. Defaults to `requestAnimationFrame`. */
  ticker?: Ticker
  /** Where taps come from. Defaults to touches on the canvas. */
  tapSource?: TapSource
  /** Debug: draw a frame-time graph and stats in the top-left corner. */
  showFrameMeter?: boolean
  /** Debug: called about once a second with frame stats for that second (while not paused). */
  onFrameStats?: (summary: FrameSummary, timing: WorkTiming) => void
}

/** Where frame time goes: our own JavaScript, as opposed to the browser/iOS. */
export interface WorkTiming {
  /** Slowest `update` + `draw` this second, ms. */
  worstWorkMs: number
  /** Slowest touch handler this second, ms. */
  worstTouchMs: number
}

/**
 * Owns the canvas and the game loop.
 *
 * The game loop: about 60 times a second the browser calls `frame()`, which
 *   1. measures how much time passed since the last frame (`dt`, in seconds),
 *   2. asks the scene to `update(dt)` — move things, check collisions,
 *   3. clears the screen and asks the scene to `draw()` everything in its new position.
 * Multiplying speeds by `dt` keeps movement the same speed whether the phone runs at 60 or 120 fps.
 *
 * The game is `width` game pixels wide, and at least `height` tall — on taller screens
 * (most phones) it gets taller so it fills the whole display edge to edge, with no black bars.
 * The canvas itself matches the screen's real resolution and draws everything scaled up, with
 * smoothing off so sprites stay blocky, not blurry.
 */
export class Game {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly resizeObserver: ResizeObserver
  private stopTicker: () => void
  private stopTaps: () => void
  /** `performance.now()` when the previous frame actually started running, for the stats. */
  private lastArrival: number | null = null
  private lastTime: number | null = null
  private paused = false
  private readonly frameStats = new FrameStats()
  /** The current one-second window for `onFrameStats`. */
  private readonly reportStats = new FrameStats(Infinity)
  private reportElapsedMs = 0
  private worstWorkMs = 0
  private worstTouchMs = 0
  private tappedThisFrame = false
  private safeAreaTop = 0
  /** Logical size in game pixels (the canvas itself is bigger: one canvas pixel per screen pixel). */
  private width: number
  private height: number
  /** Invisible element padded by the CSS safe-area insets, so we can measure them. */
  private readonly safeAreaProbe: HTMLDivElement

  constructor(
    private readonly parent: HTMLElement,
    private readonly scene: Scene,
    private readonly options: GameOptions,
  ) {
    this.width = options.width
    this.height = options.height
    this.canvas = document.createElement('canvas')
    this.canvas.width = options.width
    this.canvas.height = options.height
    this.canvas.style.imageRendering = 'pixelated'
    this.canvas.style.display = 'block'
    this.canvas.style.position = 'absolute'
    this.canvas.style.touchAction = 'none' // no scrolling/zooming gestures on the game
    this.stopTaps = (options.tapSource ?? touchTapSource(this.canvas))(this.handleTap)
    parent.appendChild(this.canvas)

    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not supported')
    this.ctx = ctx

    this.safeAreaProbe = document.createElement('div')
    Object.assign(this.safeAreaProbe.style, {
      position: 'absolute',
      visibility: 'hidden',
      pointerEvents: 'none',
      paddingTop: 'env(safe-area-inset-top)',
      paddingRight: 'env(safe-area-inset-right)',
      paddingBottom: 'env(safe-area-inset-bottom)',
      paddingLeft: 'env(safe-area-inset-left)',
    })
    parent.appendChild(this.safeAreaProbe)

    this.resizeObserver = new ResizeObserver(() => this.fitToParent())
    this.resizeObserver.observe(parent)
    this.fitToParent()

    this.stopTicker = (options.ticker ?? animationFrameTicker)(this.frame)
  }

  /** Stop calling `update` (the scene freezes) but keep drawing. */
  pause() {
    this.paused = true
  }

  resume() {
    this.paused = false
    this.lastArrival = null
    this.lastTime = null // don't count the paused time as one giant frame
  }

  destroy() {
    this.stopTicker()
    this.resizeObserver.disconnect()
    this.stopTaps()
    this.canvas.remove()
    this.safeAreaProbe.remove()
    this.scene.destroy?.()
  }

  /** The player tapped the screen. */
  private handleTap = () => {
    const start = performance.now()
    this.tappedThisFrame = true
    if (!this.paused) this.scene.onTap?.()
    this.worstTouchMs = Math.max(this.worstTouchMs, performance.now() - start)
  }

  private frame = (now: number) => {
    // Cap dt so a hiccup (or switching apps) doesn't teleport things across the screen.
    const rawMs = this.lastTime === null ? 0 : now - this.lastTime
    const dt = Math.min(rawMs / 1000, 0.1)
    this.lastTime = now

    // Stats use when the frame *actually ran*, so they catch any delay in the ticker itself.
    const arrival = performance.now()
    if (this.lastArrival !== null && !this.paused) this.recordFrame(arrival - this.lastArrival)
    this.lastArrival = arrival
    this.tappedThisFrame = false

    const workStart = performance.now()
    if (!this.paused) this.scene.update(dt)

    this.ctx.fillStyle = this.options.background
    this.ctx.fillRect(0, 0, this.width, this.height)
    this.scene.draw(this.ctx)
    if (this.options.showFrameMeter) this.drawFrameMeter()
    this.worstWorkMs = Math.max(this.worstWorkMs, performance.now() - workStart)
  }

  /**
   * Size the canvas to the parent: fixed width, height stretched to match the screen's shape
   * (but never shorter than `options.height`), then scaled up as large as fits, centered.
   */
  private fitToParent() {
    const { clientWidth, clientHeight } = this.parent
    if (clientWidth === 0 || clientHeight === 0) return
    const width = this.options.width
    const height = Math.max(this.options.height, Math.round((width * clientHeight) / clientWidth))
    this.width = width
    this.height = height

    const scale = Math.min(clientWidth / width, clientHeight / height)
    const w = width * scale
    const h = height * scale

    // The canvas has one pixel per *screen* pixel (about 3 per game pixel), and everything is
    // drawn scaled up by `k`. Art stays blocky, but things can move in screen-pixel steps
    // instead of jumping a whole game pixel at a time, so slow motion looks smooth.
    const screenW = Math.round(w * devicePixelRatio)
    const screenH = Math.round(h * devicePixelRatio)
    if (this.canvas.width !== screenW || this.canvas.height !== screenH) {
      this.canvas.width = screenW
      this.canvas.height = screenH
    }
    const k = screenW / width
    this.ctx.setTransform(k, 0, 0, k, 0, 0)
    this.ctx.imageSmoothingEnabled = false // keep scaled sprites crisp (resizing resets this)
    setSubpixels(k)
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.canvas.style.left = `${(clientWidth - w) / 2}px`
    this.canvas.style.top = `${(clientHeight - h) / 2}px`

    // Convert the safe-area insets from screen points to game pixels
    const css = getComputedStyle(this.safeAreaProbe)
    const toGame = (v: string) => Math.ceil((parseFloat(v) || 0) / scale)
    const safeArea: SafeArea = {
      top: toGame(css.paddingTop),
      right: toGame(css.paddingRight),
      bottom: toGame(css.paddingBottom),
      left: toGame(css.paddingLeft),
    }
    this.safeAreaTop = safeArea.top
    this.scene.resize?.(width, height, safeArea)
  }

  private recordFrame(ms: number) {
    this.frameStats.record(ms, this.tappedThisFrame)
    if (!this.options.onFrameStats) return
    this.reportStats.record(ms, this.tappedThisFrame)
    this.reportElapsedMs += ms
    if (this.reportElapsedMs >= 1000) {
      this.options.onFrameStats(this.reportStats.summary(), {
        worstWorkMs: this.worstWorkMs,
        worstTouchMs: this.worstTouchMs,
      })
      this.reportStats.clear()
      this.worstWorkMs = 0
      this.worstTouchMs = 0
      this.reportElapsedMs = 0
    }
  }

  /**
   * Debug overlay: one bar per recent frame (taller = slower). Grey = normal, red = dropped,
   * yellow = dropped on a frame where you tapped. Text: fps, typical/worst ms, drop counts.
   */
  private drawFrameMeter() {
    const { samples } = this.frameStats
    const summary = this.frameStats.summary()
    const left = 4
    const top = this.safeAreaTop + 4
    const graphH = 30
    const msPerPx = Math.max(summary.typicalMs * 3, 1) / graphH // 3× typical fills the graph

    drawRect(this.ctx, left + samples.length / 2, top + graphH / 2, this.frameStats.capacity, graphH, '#000000', 0.6)
    samples.forEach((s, i) => {
      const h = Math.max(1, Math.min(graphH, Math.round(s.ms / msPerPx)))
      const dropped = s.ms > summary.typicalMs * DROP_FACTOR
      const color = dropped ? (s.tapped ? '#ffff00' : '#ff3333') : s.tapped ? '#00ffff' : '#888888'
      drawRect(this.ctx, left + i + 0.5, top + graphH - h / 2, 1, h, color)
    })

    const style = { size: 10, color: '#ffffff', font: 'monospace' }
    drawText(this.ctx, `${summary.fps.toFixed(0)}fps ${summary.typicalMs.toFixed(1)}/${summary.worstMs.toFixed(0)}ms`, left, top + graphH + 10, style)
    drawText(this.ctx, `drops ${summary.drops} (tap ${summary.dropsOnTap})`, left, top + graphH + 22, style)
  }
}
