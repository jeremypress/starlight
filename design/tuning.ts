/**
 * How the game plays. Design file: values only.
 *
 * Units: distances and sizes are game pixels (the screen is 360 wide), speeds are game
 * pixels per second, times are seconds, angles are degrees.
 *
 * Per-section settings (scroll speed, guns, random asteroids) live in the LDtk level,
 * not here.
 */

/** Development helpers. Turn off for a real build. */
export const DEBUG = {
  /** Draw each section's start line in blue in the game, so you can see where speed and guns change. */
  showSectionLines: true,
}

/** The player's ship and how tilting the phone steers it. */
export const SHIP = {
  /** Fastest sideways speed, reached at full left/right tilt. */
  sideSpeed: 300,
  /** Fastest up/down speed. Higher than sideways because the screen is about twice as tall as wide. */
  verticalSpeed: 420,
  /** Degrees of left/right tilt for full sideways speed. Lower = more sensitive. */
  tiltForFullSide: 30,
  /** Degrees of forward tilt (top away from you) for full upward speed. Kept low since tilting away is awkward. */
  tiltForFullForward: 12,
  /** Degrees of back tilt for full downward speed. */
  tiltForFullBack: 15,
  /** How far the ship banks (rotates) at full sideways tilt, degrees. */
  bankAngle: 25,
  /** How much the ship stretches at full forward/back tilt, to suggest pitching (0.15 = 15%). */
  pitchStretch: 0.15,
  /** Where the ship starts: this far above the bottom of the screen. */
  startFromBottom: 140,
}

/** The ship's shield: one free hit. The first hit pops it; the next one is fatal. */
export const SHIELD = {
  /** After the shield pops, the ship can't be hurt for this many seconds (it blinks meanwhile). */
  invincibleTime: 1.5,
  /** How fast the ship blinks while invincible: seconds shown, then seconds hidden. */
  blinkInterval: 0.08,
}

/** The scrolling world. */
export const WORLD = {
  /**
   * When you steer sideways, the world (stars, asteroids, rings) slides the other way at this
   * fraction of your speed. It makes the ship feel like it's moving through space.
   */
  parallax: 0.3,
}

/** The endless asteroid run that starts after the level's last section. */
export const ENDLESS = {
  /** Seconds the speed takes to ease from the last section's into the endless run's. */
  ease: 0.75,
  /** Scroll speed when the endless run starts… */
  startSpeed: 80,
  /** …rising steadily to this… */
  maxSpeed: 320,
  /** …over this many seconds, then staying there. */
  rampTime: 300,
  /** Random asteroids also fall faster than the scroll, rising from 0 to this over the same ramp. */
  maxAsteroidExtraSpeed: 250,
  /** Time between random asteroids at the start, ms… */
  spawnIntervalStart: 800,
  /** …shrinking toward this… */
  spawnIntervalMin: 150,
  /** …halving the gap between them every this many px scrolled. */
  spawnHalvingDistance: 3000,
  /** Random asteroid size range, px. */
  asteroidWidth: { min: 20, max: 59 },
  asteroidHeight: { min: 16, max: 45 },
  /** Random asteroids drift sideways at up to this speed, either way. */
  asteroidMaxDrift: 30,
  /** Chance a random asteroid spawns anywhere; otherwise it spawns near the ship so you have to dodge. */
  anywhereChance: 0.3,
  /** How far from the ship the "near the ship" ones can spawn, sideways. */
  nearShipSpread: 160,
}

/** Shooting. */
export const GUNS = {
  /** Shots in a full clip. */
  clipSize: 3,
  /** After emptying the clip: seconds before it starts refilling (you can't fire until it's full). */
  emptyReloadPause: 3,
  /** After a partly spent clip: seconds after your last shot before it starts refilling. */
  partialReloadPause: 1.5,
  /** Seconds between each shot coming back during a reload. */
  reloadStep: 0.15,
  /** Bolt speed, upward. */
  boltSpeed: 700,
  /** Bolt size, px. */
  boltWidth: 3,
  boltHeight: 12,
}

/** Asteroids placed in the level, by their size in the level editor: width × height, px. */
export const ASTEROID_SIZES = {
  small: { w: 24, h: 20 },
  medium: { w: 40, h: 32 },
  big: { w: 58, h: 44 },
}

/**
 * Ore: some asteroids (ticked "ore" in the level editor) carry it. Shoot one and it bursts into
 * ore chunks; fly into them to add them to your stash (counted on the HUD, top left).
 */
export const ORE = {
  /** Chunks an ore asteroid bursts into, by its size. */
  chunksPerAsteroid: { small: 1, medium: 2, big: 3 },
  /** How fast chunks fly apart when the asteroid bursts… */
  scatterSpeed: 70,
  /** …and how quickly that slows (per second) until they just drift with the world. */
  scatterDrag: 2.5,
  /** Size of the ore flecks that mark an ore asteroid, px. */
  fleckSize: 4,
  /** Fly within this distance of a chunk (ship's center to chunk's center) to collect it, px. */
  pickupRadius: 22,
  /** Chunks closer than this to the ship drift toward it, px… */
  magnetRadius: 70,
  /** …pulled this hard right by the ship (px/s²), fading to nothing at magnetRadius. Higher = stronger magnet. */
  magnetStrength: 350,
}

/** Targets to shoot. Hitting the bullseye (a bolt passing through its middle) gets a bigger explosion. */
export const TARGETS = {
  /** Diameter of a target, px. */
  size: 54,
  /** Diameter of the bullseye in the middle, px. A bolt whose center passes within it scores a bullseye. */
  bullseyeSize: 15,
  /** How much bigger the bullseye explosion is than a normal hit (2 = twice the size). */
  bullseyeExplosion: 2.5,
}

/** Rings to fly through. */
export const RINGS = {
  /** Width and height of the ring's oval, px. */
  width: 72,
  height: 18,
  /** Your ship's center must be within this far (sideways) of the ring's center to count. */
  catchDistance: 28,
  /** How long the "got it" pop animation lasts. */
  popTime: 0.25,
}
