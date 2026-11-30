/**
 * `pnpm palette`: a local page for editing src/game/palette.ts with color pickers.
 * Serves scripts/palette-editor.html and saves edits straight back into palette.ts.
 * If `pnpm dev` is running, Vite hot-reloads the change into the game.
 */
import { createServer, type IncomingMessage } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { exec } from 'node:child_process'
import path from 'node:path'
import { parsePalette, serializePalette, validatePalette, type PaletteGroup } from './palette-format.ts'

const PALETTE_PATH = path.join(import.meta.dirname, '..', 'src', 'game', 'palette.ts')
const HTML_PATH = path.join(import.meta.dirname, 'palette-editor.html')
const PORT = 5174

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf-8')
}

const server = createServer(async (req, res) => {
  const send = (status: number, body: unknown, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': type })
    res.end(type === 'application/json' ? JSON.stringify(body) : String(body))
  }
  try {
    if (req.method === 'GET' && req.url === '/') {
      return send(200, await readFile(HTML_PATH, 'utf-8'), 'text/html; charset=utf-8')
    }
    if (req.method === 'GET' && req.url === '/api/palette') {
      return send(200, { groups: parsePalette(await readFile(PALETTE_PATH, 'utf-8')) })
    }
    if (req.method === 'PUT' && req.url === '/api/palette') {
      const { groups } = JSON.parse(await readBody(req)) as { groups: PaletteGroup[] }
      const problems = validatePalette(groups)
      if (problems.length) return send(400, { error: problems.join('\n') })
      const source = await readFile(PALETTE_PATH, 'utf-8')
      await writeFile(PALETTE_PATH, serializePalette(source, groups))
      console.log(`  Saved ${groups.reduce((n, g) => n + g.colors.length, 0)} colors to src/game/palette.ts`)
      return send(200, { ok: true })
    }
    send(404, { error: 'Not found' })
  } catch (err) {
    send(500, { error: err instanceof Error ? err.message : String(err) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`
  console.log(`\n  Palette editor: ${url}\n  Editing ${path.relative(process.cwd(), PALETTE_PATH)}. Ctrl+C to stop.\n`)
  if (!process.env.PALETTE_NO_OPEN) exec(`open ${url}`)
})
