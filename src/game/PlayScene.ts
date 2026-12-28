import {
  clamp,
  degToRad,
  drawCircle,
  drawCircleOutline,
  drawEllipseOutline,
  drawImage,
  drawLine,
  drawPixelDigits,
  drawPixelMap,
  drawRect,
  drawRectOutline,
  loadImage,
  randomFloat,
  randomInt,
  pixelMapOutline,
  wrap,
  type PixelMap,
  type SafeArea,
  noHaptics,
  type Haptics,
  type Scene,
} from '../engine/index.ts'
import { spawnIntervalMs, randomAsteroidSize, spawnXNearPlayer } from './asteroids.ts'
import { difficultyAt } from './difficulty.ts'
import { DEBUG, ENDLESS, ORE, SHIP, TARGETS, WORLD } from '../../design/tuning.ts'
import { PALETTE } from '../../design/palette.ts'
import { ASTEROID_SIZES, checkpointAt, DEFAULT_SETTINGS, eventsReached, playFromSection, type AsteroidThing, type SectionEvent, type SectionSettings, type TargetThing } from './level.ts'
import { levelFromFile } from './levelFile.ts'
import levelJson from '../../design/level.json?raw'
import { judgeRing, newRing, RING_POP_TIME, RING_RX, RING_RY, type Ring } from './rings.ts'
import { triangleRectOverlap, type Rect } from './collision.ts'
import { tiltToStick } from './controls.ts'
import { BOLT_H, BOLT_W, resolveBoltHits, updateBolts, type Bolt } from './bolts.ts'
import { CLIP_SIZE, fire, fullAmmo, updateAmmo, type Ammo } from './ammo.ts'
import { explosionHaptic, FIRE_HAPTIC, ORE_HAPTIC, RING_HAPTIC, SHIELD_POP_HAPTIC } from './haptics.ts'
import { collectOre, oreChunksFor, oreFlecks, spawnOreChunks, updateOreChunks, type OreChunk } from './ore.ts'
import { fullShield, hitShip, shipVisible, updateShield, type Shield } from './shield.ts'
import { BULLSEYE_HAPTIC, TARGET_HIT_HAPTIC } from '../../design/haptics.ts'
import { targetHitKind, type Target } from './targets.ts'
import { particleAlpha, spawnExplosion, updateParticles, type Particle } from './particles.ts'
import { DEFAULT_GRAVITY, onGravity } from '../input/tilt.ts'
import { relativeTilt } from '../input/relativeTilt.ts'
import type { Vec3 } from '../input/gravityToTilt.ts'

const WIDTH = 360

/**
 * The level, designed with `pnpm levels`: design/level.json. A build made with the editor's
 * "Play from here" button (VITE_START_SECTION) starts at that section instead of the beginning,
 * and treats it as a checkpoint.
 */
const { level: LEVEL, start: PLAY_FROM } = playFromSection(
  levelFromFile(JSON.parse(levelJson)),
  import.meta.env.VITE_START_SECTION ? Number(import.meta.env.VITE_START_SECTION) : -1,
)

const SHIP_START_X = 180
const SHIP_START_FROM_BOTTOM = SHIP.startFromBottom
const FALLBACK_SHIP_SIZE = 40 // red square used if ship.png is missing

const MAX_TILT_X = SHIP.tiltForFullSide
const MAX_TILT_FORWARD = SHIP.tiltForFullForward
const MAX_TILT_BACK = SHIP.tiltForFullBack
const MAX_SIDE_SPEED = SHIP.sideSpeed
const MAX_VERTICAL_SPEED = SHIP.verticalSpeed
const MAX_BANK = degToRad(SHIP.bankAngle)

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
const SHIELD_ICON_GAP = 6 // shield icon, under the tilt pad

/** The shield icon: a pixel-art crest. Drawn filled while the shield is up, as an outline once it's gone. */
const SHIELD_ICON: PixelMap = [
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  '.XXXXXXXXXXX.',
  '.XXXXXXXXXXX.',
  '..XXXXXXXXX..',
  '...XXXXXXX...',
  '....XXXXX....',
  '.....XXX.....',
  '......X......',
]
const SHIELD_ICON_OUTLINE = pixelMapOutline(SHIELD_ICON)

/** The stash icon on the HUD: a small ore nugget. */
const ORE_NUGGET: PixelMap = ['..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..']
/** An ore chunk floating in space: a lumpy gold nugget, with a shine drawn on top in a lighter gold. */
const ORE_CHUNK: PixelMap = [
  '...XXXX....',
  '..XXXXXXX..',
  '.XXXXXXXXX.',
  'XXXXXXXXXXX',
  'XXXXXXXXXXX',
  'XXXXXXXXXXX',
  '.XXXXXXXXXX',
  '.XXXXXXXXX.',
  '..XXXXXXX..',
  '....XXX....',
]
const ORE_CHUNK_SHINE: PixelMap = [
  '...........',
  '...XX......',
  '..XX.......',
  '..X........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
]
const STASH_GAP = 6 // gap between the ammo row and the stash row, top left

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
  /** Ore chunks it bursts into when destroyed (0 = an ordinary rock). */
  ore: number
  /** Where its ore flecks are drawn, as offsets from its center. */
  flecks: { dx: number; dy: number }[]
}

/** The first section's settings: in effect from the moment a run starts. */
function levelStartSettings(): SectionSettings {
  const first = LEVEL.events.find((e) => e.kind === 'section')
  return first?.kind === 'section' ? first.settings : DEFAULT_SETTINGS
}

/** Where to restart after dying: a checkpoint section, or the very start of the level. */
export type RestartPoint = 'checkpoint' | 'start'

function randomRockColor(): string {
  return randomInt(0, 1) === 0 ? PALETTE.rockMid : PALETTE.rockLight
}

/** Wrap a horizontal position so something `w` wide that leaves one side re-enters on the other. */
function wrapAround(x: number, w: number): number {
  const span = WIDTH + w
  return wrap(x + w / 2, span) - w / 2
}

/** A target's box by its top-left corner (targets store their center). */
function targetRect(t: Target): Rect {
  return { x: t.x - TARGETS.size / 2, y: t.y - TARGETS.size / 2, w: TARGETS.size, h: TARGETS.size }
}

/** An asteroid's box by its top-left corner (asteroids store their center). */
function asteroidRect(a: Asteroid): Rect {
  return { x: a.x - a.w / 2, y: a.y - a.h / 2, w: a.w, h: a.h }
}

/** The main game scene: the ship, asteroids, starfield and HUD. */
export class PlayScene implements Scene {
  private stars: Star[] = []
  private asteroids: Asteroid[] = []
  private targets: Target[] = []
  private bolts: Bolt[] = []
  private particles: Particle[] = []
  private rings: Ring[] = []
  private oreChunks: OreChunk[] = []
  /** Ore collected so far. */
  private stash = 0
  /** The stash as it was when the ship crossed each checkpoint (by distance), so Retry restores it. */
  private stashAtCheckpoint = new Map<number, number>()
  /**
   * Settings of the section the *ship* is in (speed, guns). A section starts for the ship when
   * its bottom edge scrolls down to the ship, not when it first appears at the top of the screen.
   */
  private settings: SectionSettings = levelStartSettings()
  /** Settings of the section at the *top of the screen*, where things appear (random asteroids). */
  private spawnSettings: SectionSettings = levelStartSettings()
  /** How far the ship's section timeline has run (distance scrolled minus the view ahead of the ship). */
  private shipLevelDistance = 0
  /** Distance the level script has been run up to. Starts below 0 so events at 0 fire. */
  private levelDistance = -1
  /** Seconds since the level ended and the endless run began (drives its difficulty ramp). */
  private endlessTime = 0
  private ammo: Ammo = fullAmmo()
  private shield: Shield = fullShield()
  private shipImage: HTMLImageElement | null = null
  private unsubscribeGravity: () => void

  /** Latest gravity reading from the phone. */
  private gravity: Vec3 = DEFAULT_GRAVITY

  private shipX = SHIP_START_X
  private shipY = 640 - SHIP_START_FROM_BOTTOM
  private shipVelocityX = 0
  private shipRotation = 0
  private shipScaleY = 1
  private scrollSpeed = levelStartSettings().speed // px/s
  /** Speed when the current ease began, and seconds since (see `update`). */
  private easeFrom = levelStartSettings().speed
  private easeTime = 0
  private distanceTraveled = 0
  private timeSinceLastSpawn = 0 // ms
  private dead = false
  /** The checkpoint section the ship died after (set on death; Retry restarts there). */
  private checkpoint: SectionEvent | undefined
  /** Canvas height in game pixels — 640 or taller, depending on the phone's shape. */
  private height = 640
  private safeArea: SafeArea = { top: 0, right: 0, bottom: 0, left: 0 }
  /** Last tilt, -1..1 on each axis, for the tilt pad. */
  private normX = 0
  private normY = 0

  /** `reference` is the gravity reading captured at calibration — the "neutral" pose. */
  constructor(
    private reference: Vec3,
    private onGameOver?: (distance: number, checkpoint: { name: string; isLevelStart: boolean }) => void,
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
    if (PLAY_FROM) this.startAt(PLAY_FROM)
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

  /**
   * Reset for a fresh run: from the very start of the level, or from the checkpoint section the
   * ship last crossed before dying. Starting at a checkpoint works just like starting the level:
   * the section's start line is at the top of an empty screen, its speed and guns are already in
   * effect, and its things scroll in from the top.
   */
  restart(from: RestartPoint = 'start') {
    this.startAt(from === 'checkpoint' ? this.checkpoint : undefined)
  }

  /** Reset everything and start at the beginning of section `at` (or of the level). */
  private startAt(at: SectionEvent | undefined) {
    const settings = at?.settings ?? levelStartSettings()
    const distance = at?.at ?? 0
    this.asteroids = []
    this.targets = []
    this.bolts = []
    this.particles = []
    this.rings = []
    this.oreChunks = []
    if (!at || at.at === 0) this.stashAtCheckpoint.clear() // starting over: nothing collected yet
    this.stash = at ? (this.stashAtCheckpoint.get(at.at) ?? 0) : 0
    this.stashAtCheckpoint.set(at?.at ?? 0, this.stash)
    this.settings = settings
    this.spawnSettings = settings
    this.shipLevelDistance = distance // the section's own start event is already applied
    this.levelDistance = distance - 1 // so events right at the section's start still fire
    this.endlessTime = 0
    this.ammo = fullAmmo()
    this.shield = fullShield()
    this.distanceTraveled = distance
    this.timeSinceLastSpawn = 0
    this.scrollSpeed = settings.speed
    this.easeFrom = this.scrollSpeed
    this.easeTime = 0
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
    this.shield = updateShield(this.shield, dt)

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

    // The world scrolls on its own at the speed of the section the ship is in. When the ship
    // crosses into a new section, speed eases from where it was to the new section's over
    // `ease` seconds. After the last section the endless run eases in, then keeps speeding up.
    const endless = this.inEndlessRun()
    if (endless && this.endlessTime === 0) this.easeFrom = this.scrollSpeed // just entered it
    if (endless) this.endlessTime += dt
    else this.easeTime += dt
    const ramp = difficultyAt(this.endlessTime)
    const ease = endless ? ENDLESS.ease : this.settings.ease
    const target = endless ? ramp.scrollSpeed : this.settings.speed
    const t = ease > 0 ? Math.min(1, (endless ? this.endlessTime : this.easeTime) / ease) : 1
    this.scrollSpeed = this.easeFrom + (target - this.easeFrom) * t
    this.distanceTraveled += this.scrollSpeed * dt

    // Level script: place whatever the level has for the distance we just covered
    for (const event of eventsReached(LEVEL, this.levelDistance, this.distanceTraveled)) {
      if (event.kind === 'section') this.spawnSettings = event.settings
      else if (event.thing.kind === 'ring') this.rings.push(newRing(event.x, -RING_RY))
      else if (event.thing.kind === 'target') this.spawnTarget(event.x, event.thing)
      else this.spawnLevelAsteroid(event.x, event.thing)
    }
    this.levelDistance = this.distanceTraveled
    // ...and switch speed and guns when a section's start reaches the ship
    const shipDistance = this.shipDistance()
    for (const event of eventsReached(LEVEL, this.shipLevelDistance, shipDistance)) {
      if (event.kind !== 'section') continue
      if (event.checkpoint) this.stashAtCheckpoint.set(event.at, this.stash)
      this.settings = event.settings
      this.easeFrom = this.scrollSpeed // start easing toward the new section's speed
      this.easeTime = 0
    }
    this.shipLevelDistance = Math.max(this.shipLevelDistance, shipDistance)

    // Bank the ship with left/right tilt; stretch it with forward/back tilt to suggest pitching
    this.shipRotation = normX * MAX_BANK
    this.shipScaleY = 1 + normY * SHIP.pitchStretch

    // Stars scroll down with the world; sideways parallax opposite to the ship's motion
    const parallaxX = -this.shipVelocityX * WORLD.parallax * dt
    for (const star of this.stars) {
      star.y = wrap(star.y + this.scrollSpeed * dt, this.height)
      star.x = wrap(star.x + parallaxX, WIDTH)
    }

    this.bolts = updateBolts(this.bolts, dt)
    this.ammo = updateAmmo(this.ammo, dt)

    // Random asteroids (if the section wants them, and always in the endless run),
    // spawning faster the further into the endless run you get
    const endlessAtTop = this.distanceTraveled >= LEVEL.length
    if (endlessAtTop || this.spawnSettings.randomAsteroids) this.timeSinceLastSpawn += dt * 1000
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
    for (const t of this.targets) {
      t.y += (this.scrollSpeed + t.vy) * dt
      t.x = wrapAround(t.x + parallaxX + t.vx * dt, TARGETS.size)
    }
    this.targets = this.targets.filter((t) => t.y <= this.height + TARGETS.size && t.y >= -300)

    // Bolts that hit an asteroid or target destroy it (and are used up). This runs before the
    // ship check, so shooting an asteroid in the nick of time saves you. Asteroids and targets
    // are checked together so each bolt hits whichever it reaches first.
    const rects = [...this.asteroids.map(asteroidRect), ...this.targets.map(targetRect)]
    const { remaining, hitTargets } = resolveBoltHits(this.bolts, rects, dt)
    this.bolts = remaining
    if (hitTargets.size > 0) {
      let nearest = Infinity
      let best: 'bullseye' | 'hit' | null = null // the biggest target hit this frame picks the haptic
      for (const [i, bolt] of hitTargets) {
        if (i < this.asteroids.length) {
          const a = this.asteroids[i]
          const vx = -this.shipVelocityX * WORLD.parallax + a.vx
          const vy = this.scrollSpeed + a.vy
          this.particles.push(...spawnExplosion(a.x, a.y, a.w, a.h, a.color, vx, vy))
          if (a.ore > 0) this.oreChunks.push(...spawnOreChunks(a.x, a.y, a.ore))
          nearest = Math.min(nearest, Math.hypot(a.x - this.shipX, a.y - this.shipY))
        } else {
          const t = this.targets[i - this.asteroids.length]
          const kind = targetHitKind(bolt.x, t)
          this.explodeTarget(t, kind)
          if (best !== 'bullseye') best = kind
        }
      }
      const asteroidCount = this.asteroids.length // targets come after asteroids in `rects`
      this.asteroids = this.asteroids.filter((_, i) => !hitTargets.has(i))
      this.targets = this.targets.filter((_, i) => !hitTargets.has(asteroidCount + i))
      // One haptic per frame: a bullseye beats a target hit beats an asteroid
      if (best === 'bullseye') this.haptic(BULLSEYE_HAPTIC)
      else if (best === 'hit') this.haptic(TARGET_HIT_HAPTIC)
      else this.haptic(explosionHaptic(nearest))
    }
    this.particles = updateParticles(this.particles, dt, this.scrollSpeed)

    // Ore chunks drift with the world (and toward the ship when close); flying into one adds it to the stash
    this.oreChunks = updateOreChunks(this.oreChunks, dt, this.scrollSpeed, parallaxX, this.height, this.shipX, this.shipY)
    const { remaining: oreLeft, collected } = collectOre(this.oreChunks, this.shipX, this.shipY)
    this.oreChunks = oreLeft
    if (collected > 0) {
      this.stash += collected
      this.haptic(ORE_HAPTIC)
    }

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

    // Did an asteroid hit the ship? The first hit pops the shield (and smashes the asteroid);
    // a hit with the shield gone is fatal. Right after the pop the ship is briefly invincible.
    const shipTri = this.shipTriangle()
    const hitIndex = this.asteroids.findIndex((a) => triangleRectOverlap(shipTri, asteroidRect(a)))
    if (hitIndex !== -1) {
      const { shield, result } = hitShip(this.shield)
      this.shield = shield
      if (result === 'popped') this.popShield(this.asteroids.splice(hitIndex, 1)[0])
      else if (result === 'dead') this.die()
    }
  }

  /** The shield takes a hit: the asteroid that hit it explodes. */
  private popShield(a: Asteroid) {
    const vx = -this.shipVelocityX * WORLD.parallax + a.vx
    this.particles.push(...spawnExplosion(a.x, a.y, a.w, a.h, a.color, vx, this.scrollSpeed + a.vy))
    if (a.ore > 0) this.oreChunks.push(...spawnOreChunks(a.x, a.y, a.ore))
    this.haptic(SHIELD_POP_HAPTIC)
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const star of this.stars) {
      drawRect(ctx, star.x, star.y, star.size, star.size, star.color)
    }
    if (DEBUG.showSectionLines) this.drawSectionLines(ctx)
    this.drawRings(ctx, 'back') // far half behind the ship...
    for (const a of this.asteroids) {
      drawRect(ctx, a.x, a.y, a.w, a.h, a.color)
      for (const f of a.flecks) drawRect(ctx, a.x + f.dx, a.y + f.dy, ORE.fleckSize, ORE.fleckSize, PALETTE.ore)
    }
    for (const c of this.oreChunks) {
      drawPixelMap(ctx, c.x, c.y, ORE_CHUNK, PALETTE.ore)
      drawPixelMap(ctx, c.x, c.y, ORE_CHUNK_SHINE, PALETTE.oreLight)
    }
    for (const t of this.targets) this.drawTarget(ctx, t)
    for (const p of this.particles) {
      drawRect(ctx, p.x, p.y, p.size, p.size, p.color, particleAlpha(p))
    }
    for (const b of this.bolts) {
      drawRect(ctx, b.x, b.y, BOLT_W, BOLT_H, PALETTE.bolt)
    }

    const alpha = this.dead ? 0.4 : 1
    // While invincible after the shield pops, the ship blinks
    if (this.dead || shipVisible(this.shield)) {
      if (this.shipImage) {
        drawImage(ctx, this.shipImage, this.shipX, this.shipY, {
          rotation: this.shipRotation,
          scaleY: this.shipScaleY,
          alpha,
        })
      } else {
        drawRect(ctx, this.shipX, this.shipY, FALLBACK_SHIP_SIZE, FALLBACK_SHIP_SIZE, PALETTE.ship, alpha)
      }
    }

    this.drawRings(ctx, 'front') // ...near half in front, so the ship flies *through*

    this.drawHud(ctx)
  }

  /**
   * Debug: a blue line where each section starts (and where the level ends), scrolling with
   * the world. A point `d` px into the level is `distanceTraveled - d` px down the screen.
   */
  private drawSectionLines(ctx: CanvasRenderingContext2D) {
    for (const d of [...LEVEL.sections.slice(1).map((sec) => sec.start), LEVEL.length]) {
      const y = this.distanceTraveled - d
      if (y >= 0 && y <= this.height) drawRect(ctx, WIDTH / 2, y, WIDTH, 2, PALETTE.debugSectionLine)
    }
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
    this.drawShieldIcon(ctx)
    if (this.gunsOn()) this.drawAmmo(ctx)
    if (this.stash > 0) this.drawStash(ctx)
  }

  /** Ore stash: a nugget and the count, top left under the ammo. Hidden until you collect some. */
  private drawStash(ctx: CanvasRenderingContext2D) {
    const left = this.safeArea.left + AMMO_MARGIN
    const top = this.safeArea.top + AMMO_MARGIN + AMMO_DOT_RADIUS * 2 + 1 + STASH_GAP
    const nuggetW = ORE_NUGGET[0].length
    drawPixelMap(ctx, left + nuggetW / 2, top + ORE_NUGGET.length / 2, ORE_NUGGET, PALETTE.ore)
    drawPixelDigits(ctx, String(this.stash), left + nuggetW + 3, top, PALETTE.ui)
  }

  /** Shield: a crest under the tilt pad, filled while the shield is up, a dim outline once it's gone. */
  private drawShieldIcon(ctx: CanvasRenderingContext2D) {
    const x = WIDTH - this.safeArea.right - TILT_PAD_MARGIN - TILT_PAD_SIZE / 2 // centered under the pad
    const y = this.safeArea.top + TILT_PAD_MARGIN + TILT_PAD_SIZE + SHIELD_ICON_GAP + SHIELD_ICON.length / 2
    if (this.shield.up) drawPixelMap(ctx, x, y, SHIELD_ICON, PALETTE.shield)
    else drawPixelMap(ctx, x, y, SHIELD_ICON_OUTLINE, PALETTE.uiDim)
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
    return this.settings.guns || this.inEndlessRun()
  }

  /**
   * How far into the level the ship is. A point `d` px into the level is at the top of the
   * screen when the world has scrolled `d`, and `distanceTraveled - d` px down the screen
   * after that, so the ship (wherever it's flown to) is at `distanceTraveled - shipY`.
   */
  private shipDistance(): number {
    return this.distanceTraveled - this.shipY
  }

  /** The ship has passed the level's last section. */
  private inEndlessRun(): boolean {
    return this.shipDistance() >= LEVEL.length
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
      vx: randomInt(-ENDLESS.asteroidMaxDrift, ENDLESS.asteroidMaxDrift),
      vy: extraSpeed,
      ore: 0,
      flecks: [],
    })
  }

  /** A target placed by the level, entering at the top of the screen. */
  private spawnTarget(x: number, thing: TargetThing) {
    this.targets.push({ x, y: -TARGETS.size / 2, vx: thing.vx, vy: thing.vy })
  }

  /** A shot target bursts into debris; a bullseye bursts much bigger, with an orange core. */
  private explodeTarget(t: Target, kind: 'bullseye' | 'hit') {
    const vx = -this.shipVelocityX * WORLD.parallax + t.vx
    const vy = this.scrollSpeed + t.vy
    const s = TARGETS.size * (kind === 'bullseye' ? TARGETS.bullseyeExplosion : 1)
    this.particles.push(...spawnExplosion(t.x, t.y, s, s, PALETTE.targetFace, vx, vy))
    if (kind === 'bullseye') this.particles.push(...spawnExplosion(t.x, t.y, s, s, PALETTE.bullseye, vx, vy))
  }

  /** A target: light and dark pixel-art circles, with the bullseye in the middle. */
  private drawTarget(ctx: CanvasRenderingContext2D, t: Target) {
    const r = TARGETS.size / 2
    const band = (r - TARGETS.bullseyeSize / 2) / 3 // three rings around the bullseye
    drawCircle(ctx, t.x, t.y, r, PALETTE.targetRing) // outline
    drawCircle(ctx, t.x, t.y, r - 1, PALETTE.targetFace)
    drawCircle(ctx, t.x, t.y, r - band, PALETTE.targetRing)
    drawCircle(ctx, t.x, t.y, r - band * 2, PALETTE.targetFace)
    drawCircle(ctx, t.x, t.y, TARGETS.bullseyeSize / 2, PALETTE.bullseye)
  }

  /** An asteroid placed by the level map, entering at the top of the screen. */
  private spawnLevelAsteroid(x: number, thing: AsteroidThing) {
    const { w, h } = ASTEROID_SIZES[thing.size]
    const ore = thing.ore ? oreChunksFor(thing.size) : 0
    const flecks = ore > 0 ? oreFlecks(w, h, ore + 1) : []
    this.asteroids.push({ x, y: -h / 2, w, h, color: randomRockColor(), vx: thing.vx, vy: thing.vy, ore, flecks })
  }

  private die() {
    this.dead = true
    this.shipVelocityX = 0
    this.checkpoint = checkpointAt(LEVEL, this.shipDistance())
    const isLevelStart = !this.checkpoint || this.checkpoint.at === 0
    this.onGameOver?.(Math.floor(this.distanceTraveled / 100), { name: this.checkpoint?.name ?? '', isLevelStart }) // score in "meters"
  }
}
