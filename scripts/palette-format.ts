/**
 * Reads and writes the `PALETTE` object in src/game/palette.ts as plain data, so the
 * palette editor can round-trip it. Only the lines between `export const PALETTE = {`
 * and `} as const` are touched; the rest of the file is kept as-is.
 */

export interface PaletteEntry {
  key: string
  hex: string
  note: string
}

export interface PaletteGroup {
  name: string
  colors: PaletteEntry[]
}

const START = 'export const PALETTE = {'
const END = '} as const'
const GROUP_LINE = /^\s*\/\/ == (.+?) ==\s*$/
const COLOR_LINE = /^\s*([A-Za-z_$][\w$]*):\s*'(#[0-9a-fA-F]{6})',\s*(?:\/\/\s*(.*?))?\s*$/
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/
const HEX = /^#[0-9a-f]{6}$/

function findBody(source: string): { before: string; body: string; after: string } {
  const start = source.indexOf(START)
  const end = source.indexOf(END, start)
  if (start === -1 || end === -1) throw new Error(`Couldn't find "${START}" … "${END}" in palette.ts`)
  const bodyStart = start + START.length
  return { before: source.slice(0, bodyStart), body: source.slice(bodyStart, end), after: source.slice(end) }
}

export function parsePalette(source: string): PaletteGroup[] {
  const groups: PaletteGroup[] = []
  const lines = findBody(source).body.split('\n')
  lines.forEach((line, i) => {
    if (line.trim() === '') return
    const group = GROUP_LINE.exec(line)
    if (group) {
      groups.push({ name: group[1], colors: [] })
      return
    }
    const color = COLOR_LINE.exec(line)
    if (!color) throw new Error(`palette.ts: can't read line ${i + 1} of PALETTE: ${line.trim()}`)
    if (groups.length === 0) groups.push({ name: 'Ungrouped', colors: [] })
    groups[groups.length - 1].colors.push({ key: color[1], hex: color[2].toLowerCase(), note: color[3] ?? '' })
  })
  return groups
}

/** Returns a list of problems; empty means the palette can be written. */
export function validatePalette(groups: PaletteGroup[]): string[] {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const g of groups) {
    if (!g.name.trim() || /[\n=]/.test(g.name)) problems.push(`Bad group name: "${g.name}"`)
    for (const c of g.colors) {
      if (!IDENTIFIER.test(c.key)) problems.push(`Bad color name: "${c.key}" (letters, digits, _ only; can't start with a digit)`)
      else if (seen.has(c.key)) problems.push(`Duplicate color name: "${c.key}"`)
      seen.add(c.key)
      if (!HEX.test(c.hex)) problems.push(`Bad hex for ${c.key}: "${c.hex}"`)
      if (/\n/.test(c.note)) problems.push(`Note for ${c.key} can't contain a line break`)
    }
  }
  return problems
}

export function serializePalette(source: string, groups: PaletteGroup[]): string {
  const { before, after } = findBody(source)
  const blocks = groups.map((g) =>
    [`  // == ${g.name.trim()} ==`, ...g.colors.map((c) => `  ${c.key}: '${c.hex}',${c.note.trim() ? ` // ${c.note.trim()}` : ''}`)].join('\n'),
  )
  return `${before}\n${blocks.join('\n\n')}\n${after}`
}
