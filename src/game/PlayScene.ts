import {
  clamp,
  degToRad,
  drawImage,
  drawRect,
  drawText,
  loadImage,
  randomFloat,
  randomInt,
  wrap,
  type Scene,
} from '../engine/index.ts'
import { spawnIntervalMs, randomAsteroidSize, spawnXNearPlayer } from './asteroids.ts'
import { difficultyAt } from './difficulty.ts'
import { triangleRectOverlap } from './collision.ts'
import { DEFAULT_GRAVITY, onGravity } from '../input/tilt.ts'
import { relativeTilt } from '../input/relativeTilt.ts'
import type { Vec3 } from '../input/gravityToTilt.ts'

const WIDTH = 360
const HEIGHT = 640

const SHIP_START_X = 180
const SHIP_Y = 500 // the ship stays at this height; the world scrolls past it
const FALLBACK_SHIP_SIZE = 40 // red square used if ship.png is missing

const MAX_TILT_X = 30 // degrees of left/right tilt for full sideways speed
const MAX_TILT_Y = 10 // degrees of forward/back tilt for full throttle/brake
const MAX_SIDE_SPEED = 300 // px/s
const SCROLL_ACCEL = 150 // px/s²
const MAX_BANK = degToRad(25)

// HUD layout
const TILT_TRACK_X = 345 // vertical tilt indicator on the right edge
const TILT_TRACK_Y = 320
const TILT_TRACK_H = 100
const SPEED_BAR_X = 10 // speedometer in the bottom-left corner
const SPEED_BAR_Y = 620
const SPEED_BAR_W = 80

interface Star {
  x: number
  y: number
  size: number
  alpha: number
}

interface Asteroid {
  /** Center position. */
  x: number
  y: number
  w: number
  h: number
  color: string
  /** Small sideways float, px/s. */
  driftX: number
}

/** The main game scene: the ship, asteroids, starfield and HUD. */
export class PlayScene implements Scene {
  private stars: Star[] = []
  private asteroids: Asteroid[] = []
  private shipImage: HTMLImageElement | null = null
  private unsubscribeGravity: () => void

  /** Latest gravity reading from the phone. */
  private gravity: Vec3 = DEFAULT_GRAVITY

  private shipX = SHIP_START_X
  private shipVelocityX = 0
  private shipRotation = 0
  private shipScaleY = 1
  private scrollSpeed = 100 // px/s, controlled by forward/back tilt
  private distanceTraveled = 0
  private timeSinceLastSpawn = 0 // ms
  private elapsedTime = 0 // s
  private dead = false
  /** Last forward/back tilt, -1 (forward) .. 1 (back), for the tilt indicator. */
  private normY = 0
  /** Current scroll speed range from difficulty, for the speedometer. */
  private minScroll = 0
  private maxScroll = 1

  /** `reference` is the gravity reading captured at calibration — the "neutral" pose. */
  constructor(private reference: Vec3, private onGameOver?: (distance: number) => void) {
    for (let i = 0; i < 60; i++) {
      this.stars.push({
        x: randomInt(0, WIDTH),
        y: randomInt(0, HEIGHT),
        size: randomInt(1, 3),
        alpha: randomFloat(0.4, 1),
      })
    }
    loadImage('sprites/ship.png').then((img) => (this.shipImage = img))
    this.unsubscribeGravity = onGravity((gravity) => (this.gravity = gravity))
  }

  setReference(reference: Vec3) {
    this.reference = reference
  }

  /** Reset for a fresh run (called on restart). */
  restart() {
    this.asteroids = []
    this.distanceTraveled = 0
    this.timeSinceLastSpawn = 0
    this.scrollSpeed = 100
    this.elapsedTime = 0
    this.shipX = SHIP_START_X
    this.shipVelocityX = 0
    this.dead = false
  }

  destroy() {
    this.unsubscribeGravity()
  }

  update(dt: number) {
    if (this.dead) return

    // Tilt away from the calibrated pose: gamma = left/right, beta = forward/back
    const tilt = relativeTilt(this.reference, this.gravity)
    const normX = clamp(tilt.gamma, -MAX_TILT_X, MAX_TILT_X) / MAX_TILT_X // -1..1
    const normY = clamp(tilt.beta, -MAX_TILT_Y, MAX_TILT_Y) / MAX_TILT_Y // -1 = forward (fast), +1 = back (slow)

    // Sideways: tilt maps directly to velocity — instant direction change. Stay on screen.
    this.shipVelocityX = normX * MAX_SIDE_SPEED
    const halfW = this.shipWidth() / 2
    this.shipX = clamp(this.shipX + this.shipVelocityX * dt, halfW, WIDTH - halfW)

    // Forward/back tilt speeds up or slows down the scroll
    this.elapsedTime += dt
    const { minScroll, maxScroll, asteroidExtraSpeed } = difficultyAt(this.elapsedTime)
    this.normY = normY
    this.minScroll = minScroll
    this.maxScroll = maxScroll
    this.scrollSpeed = clamp(this.scrollSpeed - normY * SCROLL_ACCEL * dt, minScroll, maxScroll)
    this.distanceTraveled += this.scrollSpeed * dt

    // Bank the ship with left/right tilt; stretch it with forward/back tilt to suggest pitching
    this.shipRotation = normX * MAX_BANK
    this.shipScaleY = 1 + normY * 0.15

    // Stars scroll down with the world; sideways parallax opposite to the ship's motion
    const parallaxX = -this.shipVelocityX * 0.3 * dt
    for (const star of this.stars) {
      star.y = wrap(star.y + this.scrollSpeed * dt, HEIGHT)
      star.x = wrap(star.x + parallaxX, WIDTH)
    }

    // Spawn asteroids faster the further you've gone
    this.timeSinceLastSpawn += dt * 1000
    if (this.timeSinceLastSpawn >= spawnIntervalMs(this.distanceTraveled)) {
      this.timeSinceLastSpawn = 0
      this.spawnAsteroid()
    }

    // Move asteroids, drop ones that left the screen, check for a hit
    const shipTri = this.shipTriangle()
    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i]
      a.y += (this.scrollSpeed + asteroidExtraSpeed) * dt
      a.x += parallaxX + a.driftX * dt
      if (a.x < -30) a.x += 420
      if (a.x > 390) a.x -= 420

      if (a.y > 700) {
        this.asteroids.splice(i, 1)
        continue
      }

      if (triangleRectOverlap(shipTri, { x: a.x - a.w / 2, y: a.y - a.h / 2, w: a.w, h: a.h })) {
        this.die()
        return
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const star of this.stars) {
      drawRect(ctx, star.x, star.y, star.size, star.size, '#ffffff', star.alpha)
    }
    for (const a of this.asteroids) {
      drawRect(ctx, a.x, a.y, a.w, a.h, a.color)
    }

    const alpha = this.dead ? 0.4 : 1
    if (this.shipImage) {
      drawImage(ctx, this.shipImage, this.shipX, SHIP_Y, {
        rotation: this.shipRotation,
        scaleY: this.shipScaleY,
        alpha,
      })
    } else {
      drawRect(ctx, this.shipX, SHIP_Y, FALLBACK_SHIP_SIZE, FALLBACK_SHIP_SIZE, '#ff0000', alpha)
    }

    this.drawHud(ctx)
  }

  /** The HUD ("heads-up display"): info drawn on top of the game world. */
  private drawHud(ctx: CanvasRenderingContext2D) {
    drawText(ctx, 'Tilt to move!', WIDTH / 2, 50, {
      size: 18,
      color: '#ffffff',
      font: 'sans-serif',
      align: 'center',
      baseline: 'middle',
    })

    // Tilt indicator: the pip moves up when tilting forward (green, speeding up)
    // and down when tilting back (red, slowing down)
    drawRect(ctx, TILT_TRACK_X, TILT_TRACK_Y, 4, TILT_TRACK_H, '#444444')
    const pipColor = this.normY < 0 ? '#00ff00' : '#ff4444'
    drawRect(ctx, TILT_TRACK_X, TILT_TRACK_Y + this.normY * 50, 8, 8, pipColor)

    // Speedometer: bar fills with speed, shifting white → yellow → red
    const speedRatio = clamp((this.scrollSpeed - this.minScroll) / (this.maxScroll - this.minScroll), 0, 1)
    const barColor = speedRatio < 0.5 ? '#ffffff' : speedRatio < 0.8 ? '#ffff00' : '#ff4444'
    const barW = speedRatio * SPEED_BAR_W
    drawText(ctx, 'SPD', SPEED_BAR_X, SPEED_BAR_Y - 14, { size: 10, color: '#888888' })
    drawRect(ctx, SPEED_BAR_X + SPEED_BAR_W / 2, SPEED_BAR_Y + 4, SPEED_BAR_W, 6, '#444444')
    drawRect(ctx, SPEED_BAR_X + barW / 2, SPEED_BAR_Y + 4, barW, 6, barColor)
    drawText(ctx, this.scrollSpeed.toFixed(0), SPEED_BAR_X + SPEED_BAR_W + 4, SPEED_BAR_Y - 2, {
      size: 10,
      color: '#ffffff',
    })
  }

  private shipWidth(): number {
    return this.shipImage?.width ?? FALLBACK_SHIP_SIZE
  }

  private shipHeight(): number {
    return (this.shipImage?.height ?? FALLBACK_SHIP_SIZE) * this.shipScaleY
  }

  /** The ship's hitbox: a triangle matching the drawn ship (nose up). */
  private shipTriangle(): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
    const halfW = this.shipWidth() / 2
    const halfH = this.shipHeight() / 2
    return [
      { x: this.shipX, y: SHIP_Y - halfH }, // nose
      { x: this.shipX - halfW, y: SHIP_Y + halfH }, // bottom-left
      { x: this.shipX + halfW, y: SHIP_Y + halfH }, // bottom-right
    ]
  }

  private spawnAsteroid() {
    const { w, h } = randomAsteroidSize()
    const grey = randomInt(0x55, 0x99).toString(16)
    this.asteroids.push({
      x: spawnXNearPlayer(this.shipX),
      y: -h,
      w,
      h,
      color: `#${grey}${grey}${grey}`,
      driftX: randomInt(-30, 30),
    })
  }

  private die() {
    this.dead = true
    this.shipVelocityX = 0
    this.onGameOver?.(Math.floor(this.distanceTraveled / 100)) // score in "meters"
  }
}
