# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Start dev server (Tailscale + QR code + Vite with HTTPS)
pnpm build        # tsc -b && vite build
pnpm lint         # eslint .
pnpm preview      # Preview production build
pnpm ios:install  # Build and install the native app on the paired iPhone, then launch it
```

No test framework is configured.

## Testing on Device

The user tests the game by installing the native app on their iPhone with `pnpm ios:install`, **not** with `pnpm dev`. When a change is ready to verify, run `pnpm ios:install` (or tell the user to) and describe what to look for on the phone. Don't suggest `pnpm dev` as the way to test.

## Development Setup (legacy browser flow)

The dev server (`scripts/dev.ts`) integrates with Tailscale to expose the game over a secure URL and prints a QR code for easy mobile testing. HTTPS is provided via mkcert certificates stored in `certs/` (git-ignored). The Vite server binds to `0.0.0.0:5173`.

## Architecture

**Starlight** is a mobile gyroscope-controlled game using **React 19** as the app shell and a small custom engine (`src/engine/`) for the game itself. It runs in the browser and inside a native iOS app shell (`ios/`, a WKWebView that streams CoreMotion tilt into the page).

### Structure

- `src/main.tsx` — React root
- `src/App.tsx` — Start/pause/game-over screens and calibration. Creates the engine `Game` with a `PlayScene` and mounts it to a `div` ref; React owns its lifecycle.
- `src/engine/` — The engine: `Game` (canvas, game loop, fit-to-screen scaling, pause), the `Scene` interface (`update(dt)` / `draw(ctx)` / optional `resize()` / `onTap()` / `destroy()`), drawing helpers, image loading, math helpers. Everything is exported from `src/engine/index.ts`. Add new engine features here explicitly rather than inside game code.
- `src/game/PlayScene.ts` — The main scene: ship, asteroids, starfield, HUD.
- `src/game/*.ts` (asteroids, difficulty, collision) — Pure gameplay logic.
- `src/input/` — Tilt input: CoreMotion gravity in the app, `deviceorientation` in the browser, measured relative to the calibrated pose.

### Key Design Decisions

- Mobile only (touch + tilt). Don't add desktop support — no mouse/keyboard controls or desktop fallbacks.
- Fixed 360×640 logical canvas (mobile portrait), scaled to fit with `image-rendering: pixelated`. Drawing helpers take center positions and round to whole pixels.
- iOS browser gyroscope permission must be requested from a user gesture; this is handled in `App.tsx`. The native app needs no prompt and calibrates instantly on tap.
- `index.html` disables zoom (`user-scalable=no`) and uses `viewport-fit=cover` for notch support.
- `pnpm ios:install` builds and installs the native app on a paired iPhone over Wi-Fi.

## TypeScript

Strict mode with `noUnusedLocals` and `noUnusedParameters` enforced. `allowImportingTsExtensions` is enabled (import `.ts` files directly). Both `src/` and `scripts/` are included in compilation.

## Visual Style

Pixel art aesthetic throughout. Use sharp-edged rectangles instead of circles, avoid smooth gradients or anti-aliased shapes, and keep colors flat and bold. All game objects should look like they belong in a pixel art game.

## Working Style

The user is new to game development. Explain game concepts (scenes, the game loop, delta time, collision, etc.) as they come up — don't assume familiarity.

Work in small, incremental steps. After each change, there should be something concrete and observable to verify before moving on. Never bundle multiple logical changes into one step.

Because there is no test framework, pull testable logic (physics calculations, spawn logic, scoring, etc.) out of scene classes into plain TypeScript functions or classes with no canvas or browser dependencies. This makes them easy to verify in isolation and to add tests to later.
