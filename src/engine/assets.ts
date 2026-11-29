/**
 * Load an image (e.g. a sprite PNG). Resolves to `null` if the file is missing,
 * so the game can fall back to drawing a placeholder shape instead.
 */
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}
