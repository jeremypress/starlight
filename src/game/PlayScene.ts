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
import { PALETTE } from '../../design/palette.ts'
import { ASTEROID_SIZES, DEFAULT_SETTINGS, eventsReached, type AsteroidThing, type SectionSettings } from './level.ts'
import { levelFromLdtk, type LdtkProject } from './ldtk.ts'
import ldtkProject from '../../design/starlight.ldtk?raw'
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

/** The level, designed in LDtk: design/starlight.ldtk */
const LEVEL = levelFromLdtk(JSON.parse(ldtkProject) as LdtkProject)

const SHIP_START_X = 180
const SHIP_START_FROM_BOTTOM = 140 // ship starts this far above the bottom edge
const FALLBACK_SHIP_SIZE = 40 // red square used if ship.png is missing

const MAX_TILT_X = 30 // degrees of left/right tilt for full sideways speed
const MAX_TILT_FORWARD = 12 // degrees of forward tilt for full upward speed (tilting away is awkward, so less)
const MAX_TILT_BACK = 15 // degrees of back tilt for full downward speed
const MAX_SIDE_SPEED = 300 // px/s
const MAX_VERTICAL_SPEED = 420 // px/s — faster, because the screen is about twice as tall as it is wide
const MAX_BANK = degToRad(25)
const SPEED_CHANGE = 60 // px/s per second: how quickly scroll speed eases to a new section's speed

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
  /** Velocity relative to the scrolling world, px/s. */
  vx: number
  vy: number
}

function randomRockColor(): string {
  return randomInt(0, 1) === 0 ? PALETTE.rockMid : PALETTE.rockLight
}

/** Wrap a horizontal position so something `w` wide that leaves one side re-enters on the other. */
function wrapAround(x: number, w: number): number {
  const span = WIDTH + w
  return wrap(x + w / 2, span) - w / 2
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
  /** The current level section's settings (speed, guns, random asteroids). */
  private settings: SectionSettings = DEFAULT_SETTINGS
  /** Distance the level script has been run up to. Starts below 0 so events at 0 fire. */
  private levelDistance = -1
  /** Seconds since the level ended and the endless run began (drives its difficulty ramp). */
  private endlessTime = 0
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
    this.settings = DEFAULT_SETTINGS
    this.levelDistance = -1
    this.endlessTime = 0
    this.ammo = fullAmmo()
    this.distanceTraveled = 0
    this.timeSinceLastSpawn = 0
    this.scrollSpeed = START_SCROLL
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
    if (this.dead || !this.gunsOn()) return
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

    // The world scrolls on its own: at the level section's speed, then faster and faster
    // once the level is over and the endless run begins
    const endless = this.distanceTraveled >= LEVEL.length
    if (endless) this.endlessTime += dt
    const ramp = difficultyAt(this.endlessTime)
    const targetSpeed = endless ? ramp.scrollSpeed : this.settings.speed
    // Ease toward the target speed instead of jumping, so section changes feel smooth
    this.scrollSpeed += clamp(targetSpeed - this.scrollSpeed, -SPEED_CHANGE * dt, SPEED_CHANGE * dt)
    this.distanceTraveled += this.scrollSpeed * dt

    // Level script: place whatever the level has for the distance we just covered
    for (const event of eventsReached(LEVEL, this.levelDistance, this.distanceTraveled)) {
      if (event.kind === 'section') this.settings = event.settings
      else if (event.thing.kind === 'ring') this.rings.push(newRing(event.x, -RING_RY))
      else this.spawnLevelAsteroid(event.x, event.thing)
    }
    this.levelDistance = this.distanceTraveled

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

    // Random asteroids (if the section wants them, and always in the endless run),
    // spawning faster the further into the endless run you get
    if (endless || this.settings.randomAsteroids) this.timeSinceLastSpawn += dt * 1000
    const endlessDistance = Math.max(0, this.distanceTraveled - LEVEL.length)
    if (this.timeSinceLastSpawn >= spawnIntervalMs(endlessDistance)) {
      this.timeSinceLastSpawn = 0
      this.spawnAsteroid(ramp.asteroidExtraSpeed)
    }

    // Move asteroids and drop ones that left the screen
    // (drifting off one side brings them back on the other)
    for (const a of this.asteroids) {
      a.y += (this.scrollSpeed + a.vy) * dt
      a.x = wrapAround(a.x + parallaxX + a.vx * dt, a.w)
    }
    this.asteroids = this.asteroids.filter((a) => a.y <= this.height + 60 && a.y >= -300)

    // Bolts that hit an asteroid destroy it (and are used up). This runs before the ship
    // check, so shooting an asteroid in the nick of time saves you.
    const { remaining, hitTargets } = resolveBoltHits(this.bolts, this.asteroids.map(asteroidRect), dt)
    this.bolts = remaining
    if (hitTargets.size > 0) {
      let nearest = Infinity
      for (const i of hitTargets) {
        const a = this.asteroids[i]
        const vx = -this.shipVelocityX * 0.3 + a.vx
        const vy = this.scrollSpeed + a.vy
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
    if (this.gunsOn()) this.drawAmmo(ctx)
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

  /** Guns follow the section's setting, and are always on in the endless run. */
  private gunsOn(): boolean {
    return this.settings.guns || this.distanceTraveled >= LEVEL.length
  }

  /** A random asteroid near the player, falling `extraSpeed` px/s faster than the world. */
  private spawnAsteroid(extraSpeed: number) {
    const { w, h } = randomAsteroidSize()
    this.asteroids.push({
      x: spawnXNearPlayer(this.shipX),
      y: -h,
      w,
      h,
      color: randomRockColor(),
      vx: randomInt(-30, 30),
      vy: extraSpeed,
    })
  }

  /** An asteroid placed by the level map, entering at the top of the screen. */
  private spawnLevelAsteroid(x: number, thing: AsteroidThing) {
    const { w, h } = ASTEROID_SIZES[thing.size]
    this.asteroids.push({ x, y: -h / 2, w, h, color: randomRockColor(), vx: thing.vx, vy: thing.vy })
  }

  private die() {
    this.dead = true
    this.shipVelocityX = 0
    this.onGameOver?.(Math.floor(this.distanceTraveled / 100)) // score in "meters"
  }
}
