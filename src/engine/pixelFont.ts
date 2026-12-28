/**
 * A tiny pixel-art font for numbers on the HUD: 5×7 digits drawn as pixel maps, so they stay
 * crisp like the rest of the art (regular canvas text is anti-aliased, i.e. soft-edged).
 */
import { drawPixelMap, type PixelMap } from './draw.ts'

const DIGITS: Record<string, PixelMap> = {
  '0': ['.XXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  '1': ['..X..', '.XX..', '..X..', '..X..', '..X..', '..X..', '.XXX.'],
  '2': ['.XXX.', 'X...X', '....X', '...X.', '..X..', '.X...', 'XXXXX'],
  '3': ['XXXXX', '...X.', '..X..', '...X.', '....X', 'X...X', '.XXX.'],
  '4': ['...X.', '..XX.', '.X.X.', 'X..X.', 'XXXXX', '...X.', '...X.'],
  '5': ['XXXXX', 'X....', 'XXXX.', '....X', '....X', 'X...X', '.XXX.'],
  '6': ['..XX.', '.X...', 'X....', 'XXXX.', 'X...X', 'X...X', '.XXX.'],
  '7': ['XXXXX', '....X', '...X.', '..X..', '.X...', '.X...', '.X...'],
  '8': ['.XXX.', 'X...X', 'X...X', '.XXX.', 'X...X', 'X...X', '.XXX.'],
  '9': ['.XXX.', 'X...X', 'X...X', '.XXXX', '....X', '...X.', '.XX..'],
}
const GLYPH_W = 5
const GLYPH_H = 7
const GAP = 1

/** Height of the pixel font, px. */
export const PIXEL_DIGIT_HEIGHT = GLYPH_H

/** Width of `text` in the pixel font, px. */
export function pixelDigitsWidth(text: string): number {
  return text.length === 0 ? 0 : text.length * (GLYPH_W + GAP) - GAP
}

/** Draw digits with their top-left corner at (left, top). Characters other than 0–9 leave a gap. */
export function drawPixelDigits(ctx: CanvasRenderingContext2D, text: string, left: number, top: number, color: string) {
  ;[...text].forEach((ch, i) => {
    const glyph = DIGITS[ch]
    if (glyph) drawPixelMap(ctx, left + i * (GLYPH_W + GAP) + GLYPH_W / 2, top + GLYPH_H / 2, glyph, color)
  })
}
