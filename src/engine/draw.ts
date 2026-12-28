/**
 * Drawing helpers. Positions are the *center* of the shape.
 *
 * Shapes are whole game pixels in size, but moving things are placed to the nearest *screen*
 * pixel (there are about 3 per game pixel). Snapping positions to whole game pixels made slow
 * movement visibly stutter: at 80 px/s and 60 fps things moved 1, 1, then 2 game pixels a frame.
 */

/** Screen pixels per game pixel, set by `Game` when the screen size is known. */
let subpixels = 1

export function setSubpixels(perGamePixel: number) {
  subpixels = perGamePixel
}

/** Round a game-pixel position to the nearest screen pixel. */
function snap(v: number): number {
  return Math.round(v * subpixels) / subpixels
}

/** A flat-colored rectangle centered on (x, y). */
export function drawRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha = 1,
) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.fillRect(snap(x - w / 2), snap(y - h / 2), Math.round(w), Math.round(h))
  ctx.globalAlpha = 1
}

/**
 * Draw an image centered on (x, y), optionally rotated (radians, clockwise) and stretched
 * (`scaleX` / `scaleY`, 1 = original size).
 */
export function drawImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  { rotation = 0, scaleX = 1, scaleY = 1, alpha = 1 } = {},
) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(snap(x), snap(y)) // move the origin to the image's center...
  ctx.rotate(rotation) // ...so rotating and scaling happen around that center
  ctx.scale(scaleX, scaleY)
  ctx.drawImage(img, -img.width / 2, -img.height / 2)
  ctx.restore()
}

export interface TextStyle {
  /** Font size in game pixels. */
  size: number
  color: string
  font?: string
  /** Which point (x, y) refers to horizontally: the text's left edge, center or right edge. */
  align?: CanvasTextAlign
  /** Which point (x, y) refers to vertically: the text's top or middle. */
  baseline?: CanvasTextBaseline
}

/** Draw a line of text. By default (x, y) is the text's top-left corner. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  { size, color, font = 'monospace', align = 'left', baseline = 'top' }: TextStyle,
) {
  ctx.font = `${size}px ${font}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.fillText(text, Math.round(x), Math.round(y))
}

/**
 * A 1-pixel-wide straight line from (x0, y0) to (x1, y1), drawn pixel by pixel
 * (Bresenham's algorithm) so it stays crisp instead of anti-aliased.
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  alpha = 1,
) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  let x = Math.round(x0)
  let y = Math.round(y0)
  const endX = Math.round(x1)
  const endY = Math.round(y1)
  const dx = Math.abs(endX - x)
  const dy = -Math.abs(endY - y)
  const stepX = x < endX ? 1 : -1
  const stepY = y < endY ? 1 : -1
  let err = dx + dy
  for (;;) {
    ctx.fillRect(x, y, 1, 1)
    if (x === endX && y === endY) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += stepX
    }
    if (e2 <= dx) {
      err += dx
      y += stepY
    }
  }
  ctx.globalAlpha = 1
}

/** A 1-pixel-wide rectangle outline centered on (x, y). */
export function drawRectOutline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha = 1,
) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  const left = Math.round(x - w / 2)
  const top = Math.round(y - h / 2)
  const width = Math.round(w)
  const height = Math.round(h)
  ctx.fillRect(left, top, width, 1)
  ctx.fillRect(left, top + height - 1, width, 1)
  ctx.fillRect(left, top, 1, height)
  ctx.fillRect(left + width - 1, top, 1, height)
  ctx.globalAlpha = 1
}

/**
 * A 1-pixel-wide circle outline centered on (x, y), built from whole pixels
 * (the midpoint circle algorithm) so it looks like pixel art, not a smooth curve.
 */
export function drawCircleOutline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 1,
) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  const cx = snap(x)
  const cy = snap(y)
  let px = Math.round(radius)
  let py = 0
  let err = 1 - px
  while (px >= py) {
    // Each step finds one point on the circle; symmetry gives the other seven
    for (const [ox, oy] of [
      [px, py], [py, px], [-py, px], [-px, py],
      [-px, -py], [-py, -px], [py, -px], [px, -py],
    ]) {
      ctx.fillRect(cx + ox, cy + oy, 1, 1)
    }
    py++
    if (err < 0) {
      err += 2 * py + 1
    } else {
      px--
      err += 2 * (py - px) + 1
    }
  }
  ctx.globalAlpha = 1
}

/**
 * Filled pixel-art circle centered at (x, y): stacked 1px-tall rows, no anti-aliasing.
 */
export function drawCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 1,
) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  const cx = snap(x)
  const cy = snap(y)
  const r = Math.round(radius)
  for (let dy = -r; dy <= r; dy++) {
    // The +0.5 rounds the edge so small circles look round instead of diamond-shaped
    const half = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy))
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1)
  }
  ctx.globalAlpha = 1
}

/** Ellipse outlines already drawn, as small images, so each shape is only built once. */
const ellipseCache = new Map<string, HTMLCanvasElement>()

/**
 * A pixel-art ellipse outline centered on (x, y), `thickness` pixels wide.
 * `part` draws only the far ('back', top) or near ('front', bottom) half. Drawing the back
 * half before a sprite and the front half after it makes the sprite look like it's
 * passing *through* the ring.
 *
 * The outline is hundreds of single pixels, so it's built once into a small offscreen image
 * per size/color and then drawn as one image each frame.
 */
export function drawEllipseOutline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  { thickness = 1, part = 'all' }: { thickness?: number; part?: 'all' | 'back' | 'front' } = {},
) {
  const a = Math.round(rx)
  const b = Math.round(ry)
  const key = `${a},${b},${color},${thickness},${part}`
  let image = ellipseCache.get(key)
  if (!image) {
    if (ellipseCache.size > 64) ellipseCache.clear() // growing animations make many sizes
    image = buildEllipseOutline(a, b, color, thickness, part)
    ellipseCache.set(key, image)
  }
  ctx.drawImage(image, snap(x) - a, snap(y) - b)
}

function buildEllipseOutline(
  rx: number,
  ry: number,
  color: string,
  thickness: number,
  part: 'all' | 'back' | 'front',
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = rx * 2 + 1
  canvas.height = ry * 2 + 1
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = color
  const plot = (ox: number, oy: number) => {
    if ((part === 'back' && oy >= 0) || (part === 'front' && oy < 0)) return
    ctx.fillRect(rx + ox, ry + oy, 1, 1)
  }
  for (let t = 0; t < thickness; t++) {
    const a = rx - t
    const b = ry - t
    if (a <= 0 || b <= 0) break
    // Step along x for the flat top/bottom and along y for the steep sides, so there are no gaps
    for (let ox = -a; ox <= a; ox++) {
      const oy = Math.round(b * Math.sqrt(1 - (ox / a) ** 2))
      plot(ox, oy)
      plot(ox, -oy)
    }
    for (let oy = -b; oy <= b; oy++) {
      const ox = Math.round(a * Math.sqrt(1 - (oy / b) ** 2))
      plot(ox, oy)
      plot(-ox, oy)
    }
  }
  return canvas
}

/**
 * A pixel map: one string per row, `X` for a filled pixel and anything else (e.g. `.`) for
 * empty. A handy way to draw small pixel-art icons in code.
 */
export type PixelMap = readonly string[]

/** The edge of a pixel map: filled pixels that touch an empty pixel or the map's border. */
export function pixelMapOutline(map: PixelMap): PixelMap {
  const filled = (x: number, y: number) => map[y]?.[x] === 'X'
  return map.map((row, y) =>
    [...row]
      .map((_, x) =>
        filled(x, y) && !(filled(x - 1, y) && filled(x + 1, y) && filled(x, y - 1) && filled(x, y + 1)) ? 'X' : '.',
      )
      .join(''),
  )
}

/**
 * Draw a pixel map centered on (x, y), one game pixel per map pixel. Each row's runs of
 * filled pixels are drawn as single rectangles, so an icon costs a few dozen draws at most.
 */
export function drawPixelMap(ctx: CanvasRenderingContext2D, x: number, y: number, map: PixelMap, color: string, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  const width = Math.max(...map.map((row) => row.length))
  const left = snap(x - width / 2)
  const top = snap(y - map.length / 2)
  map.forEach((row, dy) => {
    let start = -1
    for (let dx = 0; dx <= row.length; dx++) {
      const on = row[dx] === 'X'
      if (on && start === -1) start = dx
      if (!on && start !== -1) {
        ctx.fillRect(left + start, top + dy, dx - start, 1)
        start = -1
      }
    }
  })
  ctx.globalAlpha = 1
}
