/** The Starlight engine: a canvas, a game loop, and a few helpers. Import from here. */
export { Game, type GameOptions } from './Game.ts'
export type { Scene } from './Scene.ts'
export { loadImage } from './assets.ts'
export { drawImage, drawRect, drawText, type TextStyle } from './draw.ts'
export { clamp, degToRad, randomFloat, randomInt, wrap } from './math.ts'
