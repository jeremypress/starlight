/**
 * `pnpm levels`: a local level editor for design/level.json.
 * Serves scripts/level-editor.html, hands it the game's colors and sizes, and saves edits
 * straight back into the level file (checked first, so a broken level is never written).
 */
import { createServer, type IncomingMessage } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { exec } from 'node:child_process'
import path from 'node:path'
import { checkLevelFile } from '../src/game/levelFile.ts'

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
  const { ASTEROID_SIZES, RINGS, SHIP } = await import(path.join(ROOT, 'design', 'tuning.ts') + bust)
  return { palette: PALETTE, asteroidSizes: ASTEROID_SIZES, ring: RINGS, shipStartFromBottom: SHIP.startFromBottom }
}

/** One thing per line keeps the file short and its git diffs readable. */
function formatLevel(level: unknown): string {
  const text = JSON.stringify(level, null, 2).replace(
    /\{\s+("kind"[^{}]*?)\s+\}/g,
    (_m, body: string) => '{ ' + body.replace(/\s*\n\s*/g, ' ') + ' }',
  )
  return text + '\n'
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
    send(404, { error: 'Not found' })
  } catch (err) {
    send(400, { error: err instanceof Error ? err.message : String(err) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`
  console.log(`\n  Level editor: ${url}\n  Editing ${path.relative(process.cwd(), LEVEL_PATH)}. Ctrl+C to stop.\n`)
  if (!process.env.LEVELS_NO_OPEN) exec(`open ${url}`)
})
