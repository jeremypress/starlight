/** Game pixels hidden behind the phone's notch / rounded corners / home indicator at each edge. */
export interface SafeArea {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * A scene is one "screen" of the game (the level, a menu, a cutscene...).
 * The Game calls these every frame: first `update`, then `draw`.
 */
export interface Scene {
  /** Advance the simulation by `dt` seconds. Not called while the game is paused. */
  update(dt: number): void
  /** Draw the current state. The screen has already been cleared. */
  draw(ctx: CanvasRenderingContext2D): void
  /**
   * Optional: called when the canvas size changes (and once at startup). `height` grows to
   * fill tall screens; `safeArea` is how many game pixels at each edge are covered by the
   * notch, home indicator, etc. — keep important HUD out of those.
   */
  resize?(width: number, height: number, safeArea: SafeArea): void
  /** Optional: the player tapped the screen. Not called while the game is paused. */
  onTap?(): void
  /** Optional cleanup (remove event listeners, etc.) when the game is destroyed. */
  destroy?(): void
}
