/**
 * The level file (design/level.json): its format, a checker that gives readable errors, and
 * the conversion into the timeline the game plays. Pure logic, no engine or browser
 * dependencies, so the level editor (scripts/level-editor.ts) uses it too.
 *
 * Format:
 *   {
 *     "sections": [                       // in play order: the first is played first
 *       {
 *         "name": "Flying lesson",
 *         "height": 912,                   // length of the section, px of scrolling
 *         "speed": 80, "guns": false, "randomAsteroids": false,
 *         "ease": 0.75,                    // optional: seconds to ease into this speed once the ship crosses the section's start
 *         "checkpoint": true,              // optional: a phase starts here; dying after the ship crosses it restarts here
 *         "things": [
 *           { "kind": "ring", "x": 180, "y": 192 },
 *           { "kind": "asteroid", "size": "big", "x": 60, "y": 48, "vx": -40, "vy": 0 },
 *           { "kind": "asteroid", "size": "small", "x": 120, "y": 96, "vx": 0, "vy": 0, "ore": true },
 *           { "kind": "target", "x": 180, "y": 300, "vx": 0, "vy": 0 }
 *         ]
 *       }
 *     ]
 *   }
 * A thing's `x` is its horizontal center (0–360). Its `y` is how far into the section it is,
 * px: it appears at the top of the screen once the world has scrolled that far past the
 * section's start.
 */
import { ASTEROID_SIZES, DEFAULT_SETTINGS, type AsteroidSize, type Level, type LevelEvent, type LevelSection, type Thing } from './level.ts'

export interface LevelFileThing {
  kind: 'asteroid' | 'ring' | 'target'
  x: number
  y: number
  size?: AsteroidSize
  vx?: number
  vy?: number
  /** Asteroids only: carries ore. */
  ore?: boolean
}

export interface LevelFileSection {
  name: string
  height: number
  speed: number
  /** Seconds to ease into this section's speed after the ship crosses its start. Default 0.75. */
  ease?: number
  /** A phase starts here: dying after the ship crosses this section's start restarts here. The first section always is one. */
  checkpoint?: boolean
  guns: boolean
  randomAsteroids: boolean
  things: LevelFileThing[]
}

export interface LevelFile {
  sections: LevelFileSection[]
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Check a parsed level file; throws an error naming the section and thing at fault. */
export function checkLevelFile(data: unknown): LevelFile {
  const fail = (msg: string): never => {
    throw new Error(`Level file: ${msg}`)
  }
  const file = data as LevelFile
  if (!file || !Array.isArray(file.sections)) fail('expected { "sections": [...] }')
  file.sections.forEach((s, i) => {
    const where = `section ${i + 1} ("${s?.name}")`
    if (typeof s.name !== 'string') fail(`${where}: name must be text`)
    if (!isNum(s.height) || s.height <= 0) fail(`${where}: height must be a positive number`)
    if (!isNum(s.speed) || s.speed <= 0) fail(`${where}: speed must be a positive number`)
    if (s.ease !== undefined && (!isNum(s.ease) || s.ease < 0)) fail(`${where}: ease must be 0 or more seconds`)
    if (s.checkpoint !== undefined && typeof s.checkpoint !== 'boolean') fail(`${where}: checkpoint must be true or false`)
    if (typeof s.guns !== 'boolean') fail(`${where}: guns must be true or false`)
    if (typeof s.randomAsteroids !== 'boolean') fail(`${where}: randomAsteroids must be true or false`)
    if (!Array.isArray(s.things)) fail(`${where}: things must be a list`)
    s.things.forEach((t, j) => {
      const what = `${where}, thing ${j + 1}`
      if (t.kind !== 'asteroid' && t.kind !== 'ring' && t.kind !== 'target') fail(`${what}: unknown kind "${t.kind}"`)
      if (!isNum(t.x) || !isNum(t.y)) fail(`${what}: x and y must be numbers`)
      if (t.kind === 'asteroid' && !(t.size && t.size in ASTEROID_SIZES)) {
        fail(`${what}: size must be one of ${Object.keys(ASTEROID_SIZES).join(', ')}`)
      }
      if (t.vx !== undefined && !isNum(t.vx)) fail(`${what}: vx must be a number`)
      if (t.vy !== undefined && !isNum(t.vy)) fail(`${what}: vy must be a number`)
      if (t.ore !== undefined && typeof t.ore !== 'boolean') fail(`${what}: ore must be true or false`)
    })
  })
  return file
}

function thingFor(t: LevelFileThing): Thing {
  if (t.kind === 'ring') return { kind: 'ring' }
  if (t.kind === 'target') return { kind: 'target', vx: t.vx ?? 0, vy: t.vy ?? 0 }
  return { kind: 'asteroid', size: t.size!, vx: t.vx ?? 0, vy: t.vy ?? 0, ore: t.ore === true }
}

/** Turn a level file into the distance-keyed timeline the game plays. */
export function levelFromFile(data: unknown): Level {
  const file = checkLevelFile(data)
  const events: LevelEvent[] = []
  const sections: LevelSection[] = []
  let start = 0
  for (const [i, s] of file.sections.entries()) {
    sections.push({ start, length: s.height })
    events.push({
      at: start,
      kind: 'section',
      name: s.name,
      settings: { speed: s.speed, ease: s.ease ?? DEFAULT_SETTINGS.ease, guns: s.guns, randomAsteroids: s.randomAsteroids },
      checkpoint: i === 0 || s.checkpoint === true,
    })
    for (const t of s.things) {
      events.push({ at: start + Math.max(0, t.y), kind: 'spawn', x: t.x, thing: thingFor(t) })
    }
    start += s.height
  }
  events.sort((a, b) => a.at - b.at)
  return { events, sections, length: start }
}
