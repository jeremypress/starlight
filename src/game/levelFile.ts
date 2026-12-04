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
 *         "type": "transition"             // optional: no speed; blends from the section before to the one after
 *         "things": [
 *           { "kind": "ring", "x": 180, "y": 192 },
 *           { "kind": "asteroid", "size": "big", "x": 60, "y": 48, "vx": -40, "vy": 0 },
 *           { "kind": "target", "x": 180, "y": 300, "vx": 0, "vy": 0 }
 *         ]
 *       }
 *     ]
 *   }
 * A thing's `x` is its horizontal center (0–360). Its `y` is how far into the section it is,
 * px: it appears at the top of the screen once the world has scrolled that far past the
 * section's start.
 */
import { ASTEROID_SIZES, type AsteroidSize, type Level, type LevelEvent, type LevelSection, type Thing } from './level.ts'

export interface LevelFileThing {
  kind: 'asteroid' | 'ring' | 'target'
  x: number
  y: number
  size?: AsteroidSize
  vx?: number
  vy?: number
}

export interface LevelFileSection {
  name: string
  height: number
  /** Required unless this is a transition section. */
  speed?: number
  /** "transition": speed blends from the section before to the one after. Missing = a normal section. */
  type?: 'transition'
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
    if (s.type !== undefined && s.type !== 'transition') fail(`${where}: type must be "transition" or left out`)
    if (s.type !== 'transition' && (!isNum(s.speed) || s.speed <= 0)) fail(`${where}: speed must be a positive number`)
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
    })
  })
  return file
}

function thingFor(t: LevelFileThing): Thing {
  if (t.kind === 'ring') return { kind: 'ring' }
  if (t.kind === 'target') return { kind: 'target', vx: t.vx ?? 0, vy: t.vy ?? 0 }
  return { kind: 'asteroid', size: t.size!, vx: t.vx ?? 0, vy: t.vy ?? 0 }
}

/** Turn a level file into the distance-keyed timeline the game plays. */
export function levelFromFile(data: unknown): Level {
  const file = checkLevelFile(data)
  const events: LevelEvent[] = []
  const sections: LevelSection[] = []
  let start = 0
  file.sections.forEach((s, i) => {
    const isTransition = s.type === 'transition'
    sections.push({ start, length: s.height, speed: s.speed ?? 0, isTransition })
    // A transition uses the next normal section's guns and random asteroids, so they switch
    // as you enter the transition (or the previous one's if nothing normal comes after it)
    const rest = file.sections.slice(i + 1)
    const before = file.sections.slice(0, i).reverse()
    const own = isTransition ? (rest.find((x) => x.type !== 'transition') ?? before.find((x) => x.type !== 'transition') ?? s) : s
    events.push({
      at: start,
      kind: 'section',
      name: s.name,
      settings: { speed: s.speed ?? 0, guns: own.guns, randomAsteroids: own.randomAsteroids },
    })
    for (const t of s.things) {
      events.push({ at: start + Math.max(0, t.y), kind: 'spawn', x: t.x, thing: thingFor(t) })
    }
    start += s.height
  })
  events.sort((a, b) => a.at - b.at)
  return { events, sections, length: start }
}
