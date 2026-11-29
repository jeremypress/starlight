import type { Scene } from './Scene.ts'

export interface GameOptions {
  /** The fixed "logical" resolution the game is drawn at, in game pixels. */
  width: number
  height: number
  /** Color the screen is cleared to at the start of every frame. */
  background: string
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
 * The canvas is always `width` × `height` pixels inside, then stretched with CSS to fill the
 * screen (keeping its shape). `image-rendering: pixelated` makes that stretch blocky, not blurry.
 */
export class Game {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly resizeObserver: ResizeObserver
  private rafId = 0
  private lastTime: number | null = null
  private paused = false

  constructor(
    private readonly parent: HTMLElement,
    private readonly scene: Scene,
    private readonly options: GameOptions,
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = options.width
    this.canvas.height = options.height
    this.canvas.style.imageRendering = 'pixelated'
    this.canvas.style.display = 'block'
    this.canvas.style.position = 'absolute'
    parent.appendChild(this.canvas)

    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not supported')
    this.ctx = ctx
    this.ctx.imageSmoothingEnabled = false // keep scaled sprites crisp

    this.resizeObserver = new ResizeObserver(() => this.fitToParent())
    this.resizeObserver.observe(parent)
    this.fitToParent()

    this.rafId = requestAnimationFrame(this.frame)
  }

  /** Stop calling `update` (the scene freezes) but keep drawing. */
  pause() {
    this.paused = true
  }

  resume() {
    this.paused = false
    this.lastTime = null // don't count the paused time as one giant frame
  }

  destroy() {
    cancelAnimationFrame(this.rafId)
    this.resizeObserver.disconnect()
    this.canvas.remove()
    this.scene.destroy?.()
  }

  private frame = (now: number) => {
    // Cap dt so a hiccup (or switching apps) doesn't teleport things across the screen.
    const dt = this.lastTime === null ? 0 : Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now

    if (!this.paused) this.scene.update(dt)

    this.ctx.fillStyle = this.options.background
    this.ctx.fillRect(0, 0, this.options.width, this.options.height)
    this.scene.draw(this.ctx)

    this.rafId = requestAnimationFrame(this.frame)
  }

  /** Scale the canvas as large as fits in the parent without changing its shape, centered. */
  private fitToParent() {
    const { clientWidth, clientHeight } = this.parent
    const scale = Math.min(clientWidth / this.options.width, clientHeight / this.options.height)
    const w = this.options.width * scale
    const h = this.options.height * scale
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.canvas.style.left = `${(clientWidth - w) / 2}px`
    this.canvas.style.top = `${(clientHeight - h) / 2}px`
  }
}
