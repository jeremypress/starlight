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
