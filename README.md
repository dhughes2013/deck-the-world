# Deck the World

A first-person incremental game. The whole world is late for Christmas, and Santa won't come until every corner of it is decorated.

You start in your bedroom with scissors and paper. Craft decorations, hang them, earn **Cheer**, hire elves, and work your way outward:

**Your Room → Your House → The Neighborhood → The Town → The City → The Country → The Whole World**

Each place has a set of spots to decorate (dashed gold rings). Fill every one and the red gate out of that place lights up. Finish the planet and Santa flies over.

## Play

No build step. Serve the folder with any static file server and open it:

```bash
npm run serve
```

Then visit http://localhost:8000. The game also works on GitHub Pages as-is.

| | Desktop | Touch |
|---|---|---|
| Walk | `WASD` / arrows (`Shift` to hurry) | Drag the left side |
| Look | Mouse (click to capture) | Drag the right side |
| Hang a decoration | Click while aiming at a ring | Tap |
| Craft | Click elsewhere, or `F` | **Craft** button |
| Workshop (upgrades) | `E` | **Workshop** button |
| Map / travel | `M` | **Map** button |
| Mute | `N` | Pause menu |

Progress saves to `localStorage` every few seconds. Elves keep working while you're away (up to 8 hours).

## How it works

- **Decorations** are crafted by hand or by elves. Hanging one in a spot costs decorations. Each spot costs a little more than the last.
- **Cheer** comes from every decorated spot, every second. It buys upgrades in the workshop.
- The **Decorating Crew** upgrade hangs decorations for you, always in the furthest place you've unlocked. Later places are big, so you'll need it.

## Project layout

```
index.html          HUD markup, title / pause / workshop / map / ending sheets
styles.css          paper-tag UI (see DESIGN.md)
src/economy.js      all numbers and rules, no DOM: zones, upgrades, costs, save format
src/zones.js        procedural first-person scenes, one builder per zone
src/decorations.js  low-poly decoration meshes, slot markers and hitboxes
src/controls.js     pointer-lock + touch first-person controls
src/audio.js        tiny WebAudio sound effects
src/main.js         renderer, game loop, interaction, HUD
vendor/three/       three.js r170 + the post-processing addons used (MIT)
tests/              economy tests, including a bot that plays the whole game
```

## Tuning

All balance lives in the `ZONES` and `UPGRADES` tables at the top of `src/economy.js`. After changing them, run:

```bash
PACING=1 npm test
```

The pacing test has a simple bot play the whole game (clicking 4 times a second, buying the cheapest upgrade) and prints the minute it finishes each zone. It currently finishes in about 50 minutes. A real player, who has to walk around and aim, takes longer.

To add a zone, add a row to `ZONES` and a builder to `BUILDERS` in `src/zones.js`. The builder must return exactly `slots` decoration spots, and it throws if the counts don't match.
