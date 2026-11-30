import {
  clamp,
  degToRad,
  drawCircle,
  drawCircleOutline,
  drawEllipseOutline,
  drawImage,
  drawLine,
  drawRect,
  drawRectOutline,
  loadImage,
  randomFloat,
  randomInt,
  wrap,
  type SafeArea,
  noHaptics,
  type Haptics,
  type Scene,
} from '../engine/index.ts'
import { spawnIntervalMs, randomAsteroidSize, spawnXNearPlayer } from './asteroids.ts'
import { difficultyAt, START_SCROLL } from './difficulty.ts'
import { PALETTE } from './palette.ts'
import { eventsReached, TECH_PREVIEW } from './level.ts'
import { judgeRing, newRing, RING_POP_TIME, RING_RX, RING_RY, type Ring } from './rings.ts'
import { triangleRectOverlap, type Rect } from './collision.ts'
import { tiltToStick } from './controls.ts'
import { BOLT_H, BOLT_W, resolveBoltHits, updateBolts, type Bolt } from './bolts.ts'
import { CLIP_SIZE, fire, fullAmmo, updateAmmo, type Ammo } from './ammo.ts'
import { explosionHaptic, FIRE_HAPTIC, RING_HAPTIC } from './haptics.ts'
import { particleAlpha, spawnExplosion, updateParticles, type Particle } from './particles.ts'
import { DEFAULT_GRAVITY, onGravity } from '../input/tilt.ts'
import { relativeTilt } from '../input/relativeTilt.ts'
import type { Vec3 } from '../input/gravityToTilt.ts'

const WIDTH = 360

const SHIP_START_X = 180
const SHIP_START_FROM_BOTTOM = 140 // ship starts this far above the bottom edge
const FALLBACK_SHIP_SIZE = 40 // red square used if ship.png is missing

const MAX_TILT_X = 30 // degrees of left/right tilt for full sideways speed
const MAX_TILT_FORWARD = 12 // degrees of forward tilt for full upward speed (tilting away is awkward, so less)
const MAX_TILT_BACK = 15 // degrees of back tilt for full downward speed
const MAX_SIDE_SPEED = 300 // px/s
const MAX_VERTICAL_SPEED = 420 // px/s — faster, because the screen is about twice as tall as it is wide
const MAX_BANK = degToRad(25)

// HUD layout
const TILT_PAD_SIZE = 44 // tilt pad in the top-right corner
const TILT_PAD_MARGIN = 6 // gap from the screen edge (beyond the safe area)
const TILT_PAD_RING = 4 // radius of the center ring the dot sits in when level
const TILT_DOT_SIZE = 3
const TILT_PAD_COLOR = PALETTE.ship // red: it shows what your ship is doing
const AMMO_DOT_RADIUS = 3 // ammo dots, in a row in the top-left corner
const AMMO_DOT_GAP = 4
const AMMO_MARGIN = 6 // gap from the screen edge (beyond the safe area)
const AMMO_COLOR = PALETTE.bolt // same as the bolts

interface Star {
  x: number
  y: number
  size: number
  color: string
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

/** An asteroid's box by its top-left corner (asteroids store their center). */
function asteroidRect(a: Asteroid): Rect {
  return { x: a.x - a.w / 2, y: a.y - a.h / 2, w: a.w, h: a.h }
}

/** The main game scene: the ship, asteroids, starfield and HUD. */
export class PlayScene implements Scene {
  private stars: Star[] = []
  private asteroids: Asteroid[] = []
  private bolts: Bolt[] = []
  private particles: Particle[] = []
  private rings: Ring[] = []
  /** Random asteroids only start once the level script says so. */
  private asteroidsOn = false
  private ammo: Ammo = fullAmmo()
  private shipImage: HTMLImageElement | null = null
  private unsubscribeGravity: () => void

  /** Latest gravity reading from the phone. */
  private gravity: Vec3 = DEFAULT_GRAVITY

  private shipX = SHIP_START_X
  private shipY = 640 - SHIP_START_FROM_BOTTOM
  private shipVelocityX = 0
  private shipRotation = 0
  private shipScaleY = 1
  private scrollSpeed = START_SCROLL // px/s, ramps up automatically over time
  private distanceTraveled = 0
  private timeSinceLastSpawn = 0 // ms
  private elapsedTime = 0 // s
  private dead = false
  /** Canvas height in game pixels — 640 or taller, depending on the phone's shape. */
  private height = 640
  private safeArea: SafeArea = { top: 0, right: 0, bottom: 0, left: 0 }
  /** Last tilt, -1..1 on each axis, for the tilt pad. */
  private normX = 0
  private normY = 0

  /** `reference` is the gravity reading captured at calibration — the "neutral" pose. */
  constructor(
    private reference: Vec3,
    private onGameOver?: (distance: number) => void,
    private haptic: Haptics = noHaptics,
  ) {
    for (let i = 0; i < 60; i++) {
      this.stars.push({
        x: randomInt(0, WIDTH),
        y: randomInt(0, this.height),
        size: randomInt(1, 3),
        color: randomFloat(0, 1) < 0.3 ? PALETTE.starBright : PALETTE.star, // flat colors, no see-through
      })
    }
    loadImage('sprites/ship.png').then((img) => (this.shipImage = img))
    this.unsubscribeGravity = onGravity((gravity) => (this.gravity = gravity))
  }

  resize(_width: number, height: number, safeArea: SafeArea) {
    const grew = height !== this.height
    this.height = height
    this.safeArea = safeArea
    if (grew) {
      for (const star of this.stars) star.y = randomInt(0, height) // spread stars over the new size
      this.shipY = clamp(this.shipY, 0, height)
    }
  }

  setReference(reference: Vec3) {
    this.reference = reference
  }

  /** Reset for a fresh run (called on restart). */
  restart() {
    this.asteroids = []
    this.bolts = []
    this.particles = []
    this.rings = []
    this.asteroidsOn = false
    this.ammo = fullAmmo()
    this.distanceTraveled = 0
    this.timeSinceLastSpawn = 0
    this.scrollSpeed = START_SCROLL
    this.elapsedTime = 0
    this.shipX = SHIP_START_X
    this.shipY = this.height - SHIP_START_FROM_BOTTOM
    this.shipVelocityX = 0
    this.dead = false
  }

  destroy() {
    this.unsubscribeGravity()
  }

  /** Tap to fire a laser bolt from the ship's nose. */
  onTap() {
    if (this.dead) return
    const { ammo, fired } = fire(this.ammo)
    this.ammo = ammo
    if (!fired) return // clip empty, reloading
    this.bolts.push({ x: this.shipX, y: this.shipY - this.shipHeight() / 2 })
    this.haptic(FIRE_HAPTIC)
  }

  update(dt: number) {
    if (this.dead) return

    // Tilt away from the calibrated pose: gamma = left/right, beta = forward/back
    const tilt = relativeTilt(this.reference, this.gravity)
    const normX = clamp(tilt.gamma, -MAX_TILT_X, MAX_TILT_X) / MAX_TILT_X // -1..1
    const normY = tiltToStick(tilt.beta, MAX_TILT_FORWARD, MAX_TILT_BACK) // -1 = forward (up), +1 = back (down)
    this.normX = normX
    this.normY = normY

    // Tilt maps directly to velocity, like an arcade joystick: tilt more to fly faster,
    // hold level to stop. The ship can fly anywhere but can't leave the screen.
    this.shipVelocityX = normX * MAX_SIDE_SPEED
    const shipVelocityY = normY * MAX_VERTICAL_SPEED
    const halfW = this.shipWidth() / 2
    const halfH = this.shipHeight() / 2
    const prevShipY = this.shipY
    this.shipX = clamp(this.shipX + this.shipVelocityX * dt, halfW, WIDTH - halfW)
    this.shipY = clamp(this.shipY + shipVelocityY * dt, halfH, this.height - halfH)

    // The world scrolls on its own, faster the longer you survive
    this.elapsedTime += dt
    const { scrollSpeed, asteroidExtraSpeed } = difficultyAt(this.elapsedTime)
    this.scrollSpeed = scrollSpeed
    const prevDistance = this.distanceTraveled
    this.distanceTraveled += this.scrollSpeed * dt

    // Level script: start whatever the level has scheduled for the distance we just covered
    for (const event of eventsReached(TECH_PREVIEW, prevDistance, this.distanceTraveled)) {
      if (event.kind === 'ring') this.rings.push(newRing(event.x, -RING_RY))
      if (event.kind === 'asteroids') this.asteroidsOn = true
    }

    // Bank the ship with left/right tilt; stretch it with forward/back tilt to suggest pitching
    this.shipRotation = normX * MAX_BANK
    this.shipScaleY = 1 + normY * 0.15

    // Stars scroll down with the world; sideways parallax opposite to the ship's motion
    const parallaxX = -this.shipVelocityX * 0.3 * dt
    for (const star of this.stars) {
      star.y = wrap(star.y + this.scrollSpeed * dt, this.height)
      star.x = wrap(star.x + parallaxX, WIDTH)
    }

    this.bolts = updateBolts(this.bolts, dt)
    this.ammo = updateAmmo(this.ammo, dt)

    // Spawn asteroids faster the further you've gone
    if (this.asteroidsOn) this.timeSinceLastSpawn += dt * 1000
    if (this.timeSinceLastSpawn >= spawnIntervalMs(this.distanceTraveled)) {
      this.timeSinceLastSpawn = 0
      this.spawnAsteroid()
    }

    // Move asteroids and drop ones that left the screen
    for (const a of this.asteroids) {
      a.y += (this.scrollSpeed + asteroidExtraSpeed) * dt
      a.x += parallaxX + a.driftX * dt
      if (a.x < -30) a.x += 420
      if (a.x > 390) a.x -= 420
    }
    this.asteroids = this.asteroids.filter((a) => a.y <= this.height + 60)

    // Bolts that hit an asteroid destroy it (and are used up). This runs before the ship
    // check, so shooting an asteroid in the nick of time saves you.
    const { remaining, hitTargets } = resolveBoltHits(this.bolts, this.asteroids.map(asteroidRect), dt)
    this.bolts = remaining
    if (hitTargets.size > 0) {
      let nearest = Infinity
      for (const i of hitTargets) {
        const a = this.asteroids[i]
        const vx = -this.shipVelocityX * 0.3 + a.driftX
        const vy = this.scrollSpeed + asteroidExtraSpeed
        this.particles.push(...spawnExplosion(a.x, a.y, a.w, a.h, a.color, vx, vy))
        nearest = Math.min(nearest, Math.hypot(a.x - this.shipX, a.y - this.shipY))
      }
      this.asteroids = this.asteroids.filter((_, i) => !hitTargets.has(i))
      // One haptic per frame, even if two asteroids blew up at once — sized to the nearest
      this.haptic(explosionHaptic(nearest))
    }
    this.particles = updateParticles(this.particles, dt, this.scrollSpeed)

    // Rings scroll down with the world and are judged as they pass the ship
    for (const ring of this.rings) {
      const prevRingY = ring.y
      ring.y += this.scrollSpeed * dt
      ring.x += parallaxX // shift sideways with the world, like stars and asteroids
      if (ring.state === 'passed') ring.popTimer += dt
      const state = judgeRing(ring, prevRingY, prevShipY, this.shipX, this.shipY)
      if (state === 'passed' && ring.state === 'ahead') this.haptic(RING_HAPTIC)
      ring.state = state
    }
    this.rings = this.rings.filter(
      (r) => r.y <= this.height + RING_RY && !(r.state === 'passed' && r.popTimer >= RING_POP_TIME),
    )

    // Did an asteroid hit the ship?
    const shipTri = this.shipTriangle()
    if (this.asteroids.some((a) => triangleRectOverlap(shipTri, asteroidRect(a)))) this.die()
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const star of this.stars) {
      drawRect(ctx, star.x, star.y, star.size, star.size, star.color)
    }
    this.drawRings(ctx, 'back') // far half behind the ship...
    for (const a of this.asteroids) {
      drawRect(ctx, a.x, a.y, a.w, a.h, a.color)
    }
    for (const p of this.particles) {
      drawRect(ctx, p.x, p.y, p.size, p.size, p.color, particleAlpha(p))
    }
    for (const b of this.bolts) {
      drawRect(ctx, b.x, b.y, BOLT_W, BOLT_H, PALETTE.bolt)
    }

    const alpha = this.dead ? 0.4 : 1
    if (this.shipImage) {
      drawImage(ctx, this.shipImage, this.shipX, this.shipY, {
        rotation: this.shipRotation,
        scaleY: this.shipScaleY,
        alpha,
      })
    } else {
      drawRect(ctx, this.shipX, this.shipY, FALLBACK_SHIP_SIZE, FALLBACK_SHIP_SIZE, PALETTE.ship, alpha)
    }

    this.drawRings(ctx, 'front') // ...near half in front, so the ship flies *through*

    this.drawHud(ctx)
  }

  /** Rings: bright until you fly through, then a white pop that grows and vanishes. */
  private drawRings(ctx: CanvasRenderingContext2D, part: 'back' | 'front') {
    for (const r of this.rings) {
      const grow = r.state === 'passed' ? 1 + (r.popTimer / RING_POP_TIME) * 0.6 : 1
      const color = r.state === 'passed' ? PALETTE.fireWhite : PALETTE.ring
      drawEllipseOutline(ctx, r.x, r.y, RING_RX * grow, RING_RY * grow, color, { thickness: 2, part })
    }
  }

  /** The HUD ("heads-up display"): info drawn on top of the game world. */
  private drawHud(ctx: CanvasRenderingContext2D) {
    this.drawTiltPad(ctx)
    this.drawAmmo(ctx)
  }

  /** Ammo: one dot per shot in the top-left corner. Spent shots show as outlines. */
  private drawAmmo(ctx: CanvasRenderingContext2D) {
    const size = AMMO_DOT_RADIUS * 2 + 1
    const left = this.safeArea.left + AMMO_MARGIN
    const y = this.safeArea.top + AMMO_MARGIN + AMMO_DOT_RADIUS
    for (let i = 0; i < CLIP_SIZE; i++) {
      // Shots are spent from the right, so the row empties right to left and refills left to right
      const x = left + AMMO_DOT_RADIUS + i * (size + AMMO_DOT_GAP)
      if (i < this.ammo.shots) drawCircle(ctx, x, y, AMMO_DOT_RADIUS, AMMO_COLOR)
      else drawCircleOutline(ctx, x, y, AMMO_DOT_RADIUS, AMMO_COLOR, 0.5)
    }
  }

  /**
   * Tilt pad: a box with a ring in the middle. The dot shows how the phone is tilted —
   * it sits in the ring when the phone is level and slides toward the edge as you tilt.
   */
  private drawTiltPad(ctx: CanvasRenderingContext2D) {
    const half = TILT_PAD_SIZE / 2
    const padX = WIDTH - this.safeArea.right - TILT_PAD_MARGIN - half
    const padY = this.safeArea.top + TILT_PAD_MARGIN + half
    drawRectOutline(ctx, padX, padY, TILT_PAD_SIZE, TILT_PAD_SIZE, TILT_PAD_COLOR)
    drawCircleOutline(ctx, padX, padY, TILT_PAD_RING, TILT_PAD_COLOR)

    // Diagonals from each corner toward the ring, stopping short of it
    const gap = TILT_PAD_RING + 3
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      drawLine(
        ctx,
        padX + sx * (half - 1),
        padY + sy * (half - 1),
        padX + sx * gap * Math.SQRT1_2,
        padY + sy * gap * Math.SQRT1_2,
        TILT_PAD_COLOR,
        0.6,
      )
    }

    // Full tilt puts the dot just inside the box edge
    const reach = half - TILT_DOT_SIZE
    drawRect(ctx, padX + this.normX * reach, padY + this.normY * reach, TILT_DOT_SIZE, TILT_DOT_SIZE, TILT_PAD_COLOR)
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
      { x: this.shipX, y: this.shipY - halfH }, // nose
      { x: this.shipX - halfW, y: this.shipY + halfH }, // bottom-left
      { x: this.shipX + halfW, y: this.shipY + halfH }, // bottom-right
    ]
  }

  private spawnAsteroid() {
    const { w, h } = randomAsteroidSize()
    this.asteroids.push({
      x: spawnXNearPlayer(this.shipX),
      y: -h,
      w,
      h,
      color: randomInt(0, 1) === 0 ? PALETTE.rockMid : PALETTE.rockLight,
      driftX: randomInt(-30, 30),
    })
  }

  private die() {
    this.dead = true
    this.shipVelocityX = 0
    this.onGameOver?.(Math.floor(this.distanceTraveled / 100)) // score in "meters"
  }
}
