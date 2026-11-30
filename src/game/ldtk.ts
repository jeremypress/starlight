/**
 * Loads a level designed in LDtk (https://ldtk.io) into the game's level timeline.
 * Pure logic, no engine or browser dependencies.
 *
 * How the LDtk project maps to the game:
 * - Each LDtk level is a section. Sections play from the bottom of the world upward, so the
 *   level placed lowest in LDtk's world view comes first, like flying up the screen.
 * - Level fields Speed, Guns and RandomAsteroids are the section's settings.
 * - Entities on the "Entities" layer are placed things: Asteroid (fields Size, Vx, Vy) and Ring.
 *   Each appears at the top of the screen when the world has scrolled far enough to reach it.
 */
import { DEFAULT_SETTINGS, type AsteroidSize, type Level, type LevelEvent, type Thing } from './level.ts'

// Just the parts of LDtk's JSON format we read
interface LdtkField {
  __identifier: string
  __value: unknown
}
interface LdtkEntity {
  __identifier: string
  __pivot: [number, number]
  px: [number, number]
  width: number
  height: number
  fieldInstances: LdtkField[]
}
interface LdtkLevel {
  identifier: string
  worldY: number
  pxHei: number
  fieldInstances: LdtkField[]
  layerInstances: { __identifier: string; __gridSize: number; entityInstances: LdtkEntity[] }[] | null
}
export interface LdtkProject {
  levels: LdtkLevel[]
}

function field<T>(fields: LdtkField[], name: string, fallback: T): T {
  const f = fields.find((x) => x.__identifier === name)
  return f && f.__value !== null && f.__value !== undefined ? (f.__value as T) : fallback
}

function thingFor(level: string, e: LdtkEntity): Thing {
  if (e.__identifier === 'Ring') return { kind: 'ring' }
  if (e.__identifier === 'Asteroid') {
    return {
      kind: 'asteroid',
      size: field(e.fieldInstances, 'Size', 'Medium').toLowerCase() as AsteroidSize,
      vx: field(e.fieldInstances, 'Vx', 0),
      vy: field(e.fieldInstances, 'Vy', 0),
    }
  }
  throw new Error(`LDtk level "${level}": the game doesn't know entity "${e.__identifier}" yet`)
}

export function levelFromLdtk(project: LdtkProject): Level {
  const events: LevelEvent[] = []
  // Bottom of the world first
  const levels = [...project.levels].sort((a, b) => b.worldY + b.pxHei - (a.worldY + a.pxHei))
  let start = 0
  for (const l of levels) {
    events.push({
      at: start,
      kind: 'section',
      name: l.identifier,
      settings: {
        speed: field(l.fieldInstances, 'Speed', DEFAULT_SETTINGS.speed),
        guns: field(l.fieldInstances, 'Guns', DEFAULT_SETTINGS.guns),
        randomAsteroids: field(l.fieldInstances, 'RandomAsteroids', DEFAULT_SETTINGS.randomAsteroids),
      },
    })
    const layer = l.layerInstances?.find((x) => x.__identifier === 'Entities')
    for (const e of layer?.entityInstances ?? []) {
      // px is the entity's pivot point; work out its center
      const x = e.px[0] + (0.5 - e.__pivot[0]) * e.width
      const y = e.px[1] + (0.5 - e.__pivot[1]) * e.height
      // Distance up from the level's bottom edge. A thing in the bottom grid cell appears
      // right as the section starts.
      const fromBottom = Math.max(0, l.pxHei - y - layer!.__gridSize / 2)
      events.push({ at: start + fromBottom, kind: 'spawn', x, thing: thingFor(l.identifier, e) })
    }
    start += l.pxHei
  }
  events.sort((a, b) => a.at - b.at)
  return { events, length: start }
}
