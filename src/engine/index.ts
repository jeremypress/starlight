/** The Starlight engine: a canvas, a game loop, and a few helpers. Import from here. */
export { Game, type GameOptions } from './Game.ts'
export type { SafeArea, Scene } from './Scene.ts'
export { loadImage } from './assets.ts'
export { drawCircleOutline, drawImage, drawLine, drawRect, drawRectOutline, drawText, type TextStyle } from './draw.ts'
export { clamp, degToRad, randomFloat, randomInt, wrap } from './math.ts'
