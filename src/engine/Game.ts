import type { SafeArea, Scene } from './Scene.ts'

export interface GameOptions {
  /** The "logical" resolution the game is drawn at, in game pixels. Width is fixed; */
  width: number
  /** height is a minimum — on screens taller than width:height it grows to fill them. */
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
 * The canvas is `width` pixels wide inside, and at least `height` tall — on taller screens
 * (most phones) it gets taller so it fills the whole display edge to edge, with no black bars.
 * It's then stretched with CSS to fill the screen. `image-rendering: pixelated` makes that
 * stretch blocky, not blurry.
 */
export class Game {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly resizeObserver: ResizeObserver
  private rafId = 0
  private lastTime: number | null = null
  private paused = false
  /** Invisible element padded by the CSS safe-area insets, so we can measure them. */
  private readonly safeAreaProbe: HTMLDivElement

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
    this.canvas.style.touchAction = 'none' // no scrolling/zooming gestures on the game
    this.canvas.addEventListener('pointerdown', this.handlePointerDown)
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
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown)
    this.canvas.remove()
    this.safeAreaProbe.remove()
    this.scene.destroy?.()
  }

  /** A finger touched the canvas (fires right away, unlike `click`). */
  private handlePointerDown = () => {
    if (!this.paused) this.scene.onTap?.()
  }

  private frame = (now: number) => {
    // Cap dt so a hiccup (or switching apps) doesn't teleport things across the screen.
    const dt = this.lastTime === null ? 0 : Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now

    if (!this.paused) this.scene.update(dt)

    this.ctx.fillStyle = this.options.background
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    this.scene.draw(this.ctx)

    this.rafId = requestAnimationFrame(this.frame)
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
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    this.ctx.imageSmoothingEnabled = false // keep scaled sprites crisp (resizing resets this)

    const scale = Math.min(clientWidth / width, clientHeight / height)
    const w = width * scale
    const h = height * scale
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
    this.scene.resize?.(width, height, safeArea)
  }
}
