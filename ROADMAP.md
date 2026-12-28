# Roadmap

## Current milestone: the whole game, blocked out

Every section playable from start to finish with **placeholder graphics** (flat-colored
shapes) and **no cutscenes**. Once the full loop feels tight, iterate on art, cutscenes,
story and music.

## The game, in play order

**Tutorial**: the three existing sections, fleshed out and expanded:
1. Flying Lesson: fly through rings
2. Asteroid Maze: dodge placed asteroids
3. Gun Range: shoot targets

**The run**:
4. Ore field: asteroids, some with ore inside. Your ore stash is counted on the HUD
   (what ore is *for* comes later).
5. Cruiser chase: a cruiser tails you and shoots; you escape by outflying it.
6. Blockade: fly through a mix of enemy ships, turrets and obstacles.

## Rules

- **Shield:** the ship has one shield. The first hit (asteroid, bullet, enemy) pops it;
  the next hit kills you.
- **Checkpoints are per phase:** each tutorial section is its own phase, and the whole run
  (ore field, cruiser chase and blockade) is one phase. Die in the Asteroid Maze and you
  restart at the Asteroid Maze; die anywhere in the run and you restart at the ore field.
- **Ending:** clearing the blockade shows a "You made it" screen with a Restart option.

## Build order

Each step ends with something to try on the phone.

1. [x] **Checkpoints:** mark where a phase starts in the level editor; Retry after dying
       restarts from the last checkpoint passed.
2. [x] **Shield:** one shield, shown as an icon under the tilt pad; popping it blinks the ship and plays a
       haptic; restored at a checkpoint restart.
3. [ ] **Expand the tutorial:** longer, richer Flying Lesson, Asteroid Maze and Gun Range
       (level editing in `pnpm levels`).
4. [x] **Ore:** an "ore" option on asteroids in the editor; shooting one releases ore you
       fly into to collect; ore stash on the HUD.
5. [ ] **Enemy bullets + turrets:** turrets sit in the level and fire at the ship; enemy
       bullets hit the shield. Turrets can be shot.
       *Open:* do turrets fire straight down or aim at the ship? One bolt to kill, or several?
6. [ ] **Cruiser chase:** the cruiser follows from behind and fires; staying far enough
       ahead keeps you out of reach until it falls back.
7. [ ] **Enemy ships:** fly in, move in patterns, shoot, and can be shot down.
8. [ ] **Obstacles:** solid blocks/walls you can't shoot, to shape the blockade.
9. [ ] **Lay out the run:** ore field → cruiser chase → blockade, with a checkpoint at the
       start of the run.
10. [ ] **Ending:** "You made it" screen after the blockade, with Restart.
11. [ ] **Play it end to end and tune** speeds, spacing and difficulty.
