/**
 * Drawing helpers. Positions are the *center* of the shape, and coordinates are
 * rounded to whole pixels so nothing lands between pixels and smears.
 */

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
  ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h))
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
  ctx.translate(Math.round(x), Math.round(y)) // move the origin to the image's center...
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
  const cx = Math.round(x)
  const cy = Math.round(y)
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
  const cx = Math.round(x)
  const cy = Math.round(y)
  const r = Math.round(radius)
  for (let dy = -r; dy <= r; dy++) {
    // The +0.5 rounds the edge so small circles look round instead of diamond-shaped
    const half = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy))
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1)
  }
  ctx.globalAlpha = 1
}
