/**
 * `pnpm levels`: a local level editor for design/level.json.
 * Serves scripts/level-editor.html, hands it the game's colors and sizes, and saves edits
 * straight back into the level file (checked first, so a broken level is never written).
 *
 * `pnpm levels` runs this with `tsx watch`, so the server restarts by itself when its code
 * changes. Changes to level-editor.html need only a page reload.
 */
import { createServer, type IncomingMessage } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { exec, spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkLevelFile, type LevelFile } from '../src/game/levelFile.ts'

const ROOT = path.join(import.meta.dirname, '..')
const LEVEL_PATH = path.join(ROOT, 'design', 'level.json')
const HTML_PATH = path.join(import.meta.dirname, 'level-editor.html')
const PORT = 5175

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf-8')
}

/** Colors and sizes from design/, read fresh each time so palette/tuning edits show up on reload. */
async function gameInfo() {
  const bust = `?t=${Date.now()}`
  const { PALETTE } = await import(path.join(ROOT, 'design', 'palette.ts') + bust)
  const { ASTEROID_SIZES, ORE, RINGS, SHIP, TARGETS } = await import(path.join(ROOT, 'design', 'tuning.ts') + bust)
  return { palette: PALETTE, asteroidSizes: ASTEROID_SIZES, ore: ORE, ring: RINGS, target: TARGETS, shipStartFromBottom: SHIP.startFromBottom }
}

/** One thing per line keeps the file short and its git diffs readable. */
function formatLevel(level: LevelFile): string {
  // Settings first, then things, in a fixed order
  const ordered = {
    // (Every section field must be listed here, or saving drops it. Unset ones are left out.)
    sections: level.sections.map(({ name, checkpoint, height, speed, ease, guns, randomAsteroids, things }) =>
      ({ name, checkpoint: checkpoint || undefined, height, speed, ease, guns, randomAsteroids, things })),
  }
  const text = JSON.stringify(ordered, null, 2).replace(
    /\{\s+("kind"[^{}]*?)\s+\}/g,
    (_m, body: string) => '{ ' + body.replace(/\s*\n\s*/g, ' ') + ' }',
  )
  return text + '\n'
}

/**
 * Runs `pnpm ios:install` (build + install + launch on the phone). One at a time.
 * `startSection` (0 = first) makes the build start at that section ("Play from here").
 */
let installing = false
function installOnPhone(startSection?: number): Promise<{ ok: boolean; message: string }> {
  installing = true
  console.log(startSection === undefined ? '  Installing on the phone…' : `  Installing on the phone, starting at section ${startSection + 1}…`)
  const env = { ...process.env, VITE_START_SECTION: startSection === undefined ? '' : String(startSection) }
  return new Promise((resolve) => {
    const child = spawn('pnpm', ['ios:install'], { cwd: ROOT, env })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    child.on('close', (code) => {
      installing = false
      const lines = output.trim().split('\n')
      // On failure, show the friendliest line the install script printed (or the last few)
      const hint = lines.find((l) => l.startsWith('Could not')) ?? lines.slice(-4).join('\n')
      const result = code === 0 ? { ok: true, message: 'Running on your phone' } : { ok: false, message: hint }
      console.log(`  ${result.ok ? '✓' : '✗'} ${result.message}`)
      resolve(result)
    })
  })
}

const server = createServer(async (req, res) => {
  const send = (status: number, body: unknown, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
    res.end(type === 'application/json' ? JSON.stringify(body) : String(body))
  }
  try {
    if (req.method === 'GET' && req.url === '/') {
      return send(200, await readFile(HTML_PATH, 'utf-8'), 'text/html; charset=utf-8')
    }
    if (req.method === 'GET' && req.url === '/api/level') {
      const level = checkLevelFile(JSON.parse(await readFile(LEVEL_PATH, 'utf-8')))
      return send(200, { level, info: await gameInfo() })
    }
    if (req.method === 'PUT' && req.url === '/api/level') {
      const level = checkLevelFile(JSON.parse(await readBody(req)))
      await writeFile(LEVEL_PATH, formatLevel(level))
      return send(200, { ok: true })
    }
    if (req.method === 'POST' && req.url === '/api/install') {
      if (installing) return send(409, { error: 'Already installing' })
      const { section } = JSON.parse((await readBody(req)) || '{}') as { section?: unknown }
      if (section !== undefined && !(Number.isInteger(section) && (section as number) >= 0)) {
        return send(400, { error: 'section must be a section number (0 = first)' })
      }
      const result = await installOnPhone(section as number | undefined)
      return send(result.ok ? 200 : 500, result.ok ? result : { error: result.message })
    }
    send(404, { error: 'Not found' })
  } catch (err) {
    send(400, { error: err instanceof Error ? err.message : String(err) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`
  console.log(`\n  Level editor: ${url}\n  Editing ${path.relative(process.cwd(), LEVEL_PATH)}. Ctrl+C to stop.\n`)
  if (!process.env.LEVELS_NO_OPEN && firstStart()) exec(`open ${url}`)
})

/**
 * Whether this is the first start of this `pnpm levels`, rather than a `tsx watch` restart
 * after a code change. Restarts shouldn't open another browser tab. The watcher (our parent
 * process) stays the same across restarts, so a marker file named after it tells them apart.
 */
function firstStart(): boolean {
  const marker = path.join(os.tmpdir(), `starlight-levels-${process.ppid}`)
  if (existsSync(marker)) return false
  writeFileSync(marker, '')
  return true
}
