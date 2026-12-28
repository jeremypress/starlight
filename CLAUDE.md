# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Start dev server (Tailscale + QR code + Vite with HTTPS)
pnpm build        # tsc -b && vite build
pnpm lint         # eslint .
pnpm preview      # Preview production build
pnpm ios:install  # Build and install the native app on the paired iPhone, then launch it
pnpm levels       # Level editor for design/level.json (opens in the browser)
pnpm palette      # Color editor for design/palette.ts
```

No test framework is configured.

## Testing on Device

The user tests the game by installing the native app on their iPhone with `pnpm ios:install`, **not** with `pnpm dev`. When a change is ready to verify, run `pnpm ios:install` (or tell the user to) and describe what to look for on the phone. Don't suggest `pnpm dev` as the way to test.

To watch performance yourself, run `pnpm ios:install --console > .context/device.log 2>&1` in the background: it stays attached and streams the app's stdout. Once a game is running, the page logs a `[perf]` line every second (fps, typical/worst frame time, dropped frames, taps, JS work time) and the native shell logs a `[native]` line (display-link gap, skipped ticks, tick round trip). The phone must be unlocked to launch. The user plays with Low Power Mode on — performance must be judged with it on.

## Development Setup (legacy browser flow)

The dev server (`scripts/dev.ts`) integrates with Tailscale to expose the game over a secure URL and prints a QR code for easy mobile testing. HTTPS is provided via mkcert certificates stored in `certs/` (git-ignored). The Vite server binds to `0.0.0.0:5173`.

## Roadmap

`ROADMAP.md` holds the current milestone, the game's sections in play order, its rules (shield, checkpoints) and the build order. Check it before suggesting what to work on next, and tick off steps as they're finished.

## Architecture

**Starlight** is a mobile gyroscope-controlled game using **React 19** as the app shell and a small custom engine (`src/engine/`) for the game itself. It runs in the browser and inside a native iOS app shell (`ios/`, a WKWebView). Android is planned later, so the game stays in shared TypeScript and native shells stay thin: they only provide platform services over the bridge.

### Structure

**`design/` belongs to the user; `src/` is yours.** `design/` holds only values the user edits to design the game, with no logic: `level.json` (the level, edited with `pnpm levels`), `palette.ts` (colors, also edited with `pnpm palette`), `tuning.ts` (how the game plays: speeds, sizes, timings) and `haptics.ts` (haptic patterns). Game code reads from these. Don't change `design/` files on your own initiative; when the user wants control over something, add a clearly commented knob there and read it from `src/`. If the user may have a design file open in an editor (e.g. the level editor page, which autosaves), ask them to close it before you edit it, or their next save will overwrite your change.

- `src/main.tsx` — React root
- `src/App.tsx` — Start/pause/game-over screens and calibration. Creates the engine `Game` with a `PlayScene` and mounts it to a `div` ref; React owns its lifecycle.
- `src/engine/` — The engine: `Game` (canvas, game loop, fit-to-screen scaling, pause, debug frame meter), pluggable `Ticker` (what drives frames; default `requestAnimationFrame`) and `TapSource` (where taps come from; default canvas `touchstart`), the `Scene` interface (`update(dt)` / `draw(ctx)` / optional `resize()` / `onTap()` / `destroy()`), drawing helpers, image loading, math helpers. Everything is exported from `src/engine/index.ts`. Add new engine features here explicitly rather than inside game code.
- `src/game/PlayScene.ts` — The main scene: ship, asteroids, starfield, HUD.
- `src/game/*.ts` (asteroids, bolts, rings, particles, haptics, difficulty, collision) — Pure gameplay logic. Haptic patterns are described platform-neutrally (intensity / sharpness / duration / fadeOut, see `src/engine/haptics.ts`) so an Android shell can play the same ones.
- `src/game/level.ts` + `src/game/levelFile.ts` — The level timeline (events keyed by distance scrolled) and the loader/checker for `design/level.json` (sections in play order, each with speed, ease (seconds to ease into its speed once the ship crosses the section start), guns, randomAsteroids, and things: asteroid {size, x, y, vx, vy} or ring {x, y}, where y is px into the section). After the last section the endless random asteroid run takes over.
- `scripts/level-editor.ts` + `.html` — `pnpm levels`: the user's level editor (local page on port 5175, 24 px grid with x snapping to cell centers so 180 is reachable, autosaves through `checkLevelFile`). It runs under `tsx watch`, so its server restarts itself when its code changes; changes to the `.html` need a page reload. New placeable things need: a kind in `levelFile.ts`, drawing + an Add entry in the editor, and behavior in the game.
- `scripts/palette-editor.ts` + `.html` — `pnpm palette`: color picker page that rewrites `design/palette.ts`.
- `src/native/` — The page side of the native bridge: `bridge.ts` (messages to the shell: `log`, `touchCapture`, `haptic`), `haptics.ts` (haptic patterns, played with Core Haptics in `ios/Starlight/HapticPlayer.swift`), `ticker.ts` (frames from the shell's display link), `taps.ts` (taps from the shell's touch overlay).
- `src/input/` — Tilt input: CoreMotion gravity in the app, `deviceorientation` in the browser, measured relative to the calibrated pose.

### Key Design Decisions

- Mobile only (touch + tilt). Don't add desktop support — no mouse/keyboard controls or desktop fallbacks.
- Fixed 360-wide logical canvas (mobile portrait, at least 640 tall, taller on taller screens). The canvas backing store is at screen resolution and drawn scaled up with smoothing off: art stays blocky, but positions snap to screen pixels rather than game pixels, so slow motion doesn't judder. Drawing helpers take center positions.
- iOS browser gyroscope permission must be requested from a user gesture; this is handled in `App.tsx`. The native app needs no prompt and calibrates instantly on tap.
- `index.html` disables zoom (`user-scalable=no`) and uses `viewport-fit=cover` for notch support.
- `pnpm ios:install` builds and installs the native app on a paired iPhone over Wi-Fi.
- In the native app, the shell drives the game: a `CADisplayLink` sends gravity + queued taps + a frame tick to the page on every refresh (see `GameWebView.swift`). Don't use `requestAnimationFrame` there — in Low Power Mode WebKit caps it at 30fps and touches knock it off rhythm.
- During play, gameplay taps are caught by a native `TouchOverlay` so the WKWebView never sees them (each web-view touch stalled the main thread ~20ms). The page turns capture on only while playing and passes through HTML buttons like Pause via `setTouchCapture`. Any new on-screen HTML control used during play must be added to the pass-through list.

## TypeScript

Strict mode with `noUnusedLocals` and `noUnusedParameters` enforced. `allowImportingTsExtensions` is enabled (import `.ts` files directly). Both `src/` and `scripts/` are included in compilation.

## Visual Style

Pixel art aesthetic throughout. Use sharp-edged rectangles instead of circles, avoid smooth gradients or anti-aliased shapes, and keep colors flat and bold. All game objects should look like they belong in a pixel art game.

## Working Style

The user is new to game development. Explain game concepts (scenes, the game loop, delta time, collision, etc.) as they come up — don't assume familiarity.

Work in small, incremental steps. After each change, there should be something concrete and observable to verify before moving on. Never bundle multiple logical changes into one step.

Because there is no test framework, pull testable logic (physics calculations, spawn logic, scoring, etc.) out of scene classes into plain TypeScript functions or classes with no canvas or browser dependencies. This makes them easy to verify in isolation and to add tests to later.
