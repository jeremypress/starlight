/**
 * A scene is one "screen" of the game (the level, a menu, a cutscene...).
 * The Game calls these every frame: first `update`, then `draw`.
 */
export interface Scene {
  /** Advance the simulation by `dt` seconds. Not called while the game is paused. */
  update(dt: number): void
  /** Draw the current state. The screen has already been cleared. */
  draw(ctx: CanvasRenderingContext2D): void
  /** Optional cleanup (remove event listeners, etc.) when the game is destroyed. */
  destroy?(): void
}
