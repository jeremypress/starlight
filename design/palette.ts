/**
 * Starlight's color palette ("Slate Quarry").
 *
 * Every color the game draws should come from here, by role (`PALETTE.ship`, not '#ff2e3f').
 * Rules: green only on enemies, saturated red only on the player's ship, shots colored by
 * who fired them, and terrain darker than anything you can interact with.
 *
 * Edit by hand, or run `pnpm palette` for a picker page that rewrites this file. Keep the
 * format: one `name: '#rrggbb', // note` per line, groups marked with `// == Group ==`.
 */
export const PALETTE = {
  // == Space ==
  space: '#0b0d12',
  dust: '#151a22',
  star: '#5a6678',
  starBright: '#c8d2dc',

  // == Rock ==
  rockDark: '#262b33',
  rockMid: '#444b55',
  rockLight: '#6c7480',
  ore: '#b89a5a', // Ore flecks, ore chunks and the stash on the HUD
  oreLight: '#f2dc96', // Shine on ore chunks

  // == Metal ==
  metalDark: '#1a2330',
  metalMid: '#2f3f52',
  metalLight: '#52677e',

  // == Ship ==
  shipDark: '#7d0f1a', // Shadow and outline
  ship: '#ff2e3f', // Body
  shipLight: '#ff9a9a', // Highlights
  shipGlass: '#e8f4ff', // Cockpit
  shield: '#9ec8ff', // Shield icon on the HUD

  // == Enemy ==
  enemyDark: '#155f35', // Shadow and outline
  enemy: '#3ee07a', // Body
  enemyLight: '#b0ffc8', // Highlights

  // == Shots ==
  bolt: '#ff0000', // Player shots and ammo pips
  laser: '#7dff6a', // Enemy shots

  // == Pickups ==
  ring: '#4fd8ff', // Rings to fly through

  // == Targets ==
  targetFace: '#d6dde6', // Light rings of a target
  targetRing: '#2f3f52', // Dark rings of a target
  bullseye: '#ff6a2a', // The bullseye

  // == Fire ==
  fireWhite: '#ffffff', // Explosion core, engine
  fireYellow: '#ffcf4a', // Explosion middle
  fireOrange: '#ff6a2a', // Explosion edge

  // == Debug ==
  debugSectionLine: '#2f6fff', // Section start lines (see DEBUG in tuning.ts)

  // == UI ==
  ui: '#d6dde6', // HUD text
  uiDim: '#4d5866', // Empty pips, inactive HUD
} as const

export type PaletteColor = keyof typeof PALETTE
