# Deck the World

A first-person incremental game. The whole world is late for Christmas, and Santa won't come until every corner of it is decorated.

You start in your bedroom with a box of decorations. Hang them yourself, one spot at a time, and walk further out as each place is finished:

**Your Room → Your House → The Neighborhood → The Town → The City → The Country → The Whole World**

It is one continuous world. Finish your room and the bedroom door swings open; finish the house and the front door unlocks onto the street; the road then runs through town and the city, out across the country, and up to a lookout over the planet. Nobody decorates for you.

## Play

No build step. Serve the folder with any static file server and open it:

```bash
npm run serve
```

Then visit http://localhost:8000. The game also works on GitHub Pages as-is.

| | Desktop | Touch |
|---|---|---|
| Walk / ride | `WASD` / arrows (`Shift` to hurry on foot) | Drag the left side |
| Look | Mouse (click to capture) | Drag the right side |
| Pick a decoration | `1`–`5`, scroll wheel, `Q` / `R` | Tap the hotbar |
| Decorate / say hi | Click | Tap |
| Shop | `E` | **Shop** button |
| Switch ride | `V` | **Ride** button |
| Mute | `N` | Pause menu |

Progress saves to `localStorage`. Decorations keep making Cheer while you're away (up to 2 hours), but most Cheer comes from decorating.

## How it works

- **Decorating is free.** Pick a decoration from the hotbar (Lights, Greenery, Tree, Trimmings, Snowman), aim at a dashed ring of the same colour and click. Each decoration pays **Cheer** on the spot, keeps glowing for a little Cheer every second, and finishing a whole place pays a bonus.
- **Cheer buys equipment** in the shop:
  - **Gear** opens up new kinds of spot: a Snow Shovel for snowmen, a Ladder for rooflines and shopfronts, a Cherry Picker for skyscrapers, a Light Cannon for far-off villages, and the flying Reindeer Sleigh to reach the globe. Spots you can't do yet show a faint ring and tell you what you need.
  - **Rides**: a bicycle and a sleigh (and the reindeer sleigh) for getting around.
  - **Boosts**: Carol Singers and the Hot Cocoa Stand multiply all Cheer, and the Decorating Belt hangs extra matching decorations nearby with every click.
- **Shooting stars** fly past now and then. Catch one for a Christmas frenzy (7x Cheer for 30 seconds) or a lucky burst.
- **Badges** for milestones each add 4% to all Cheer.
- **People** live here: cooking at home, walking the street, skating on the town rink. Say hi for a little Cheer.
- **Next Christmas**: when the whole world is lit, you can start over in your room with Christmas Spirit, a permanent Cheer bonus that grows with how much Cheer you made.

## Project layout

```
index.html          HUD markup, title / pause / shop / ending sheets
styles.css          paper-tag UI (see DESIGN.md)
src/economy.js      all numbers and rules, no DOM: areas, tools, upgrades, costs, save format
src/world.js        the one continuous world: house, street, town, city, country, lookout
src/decorations.js  low-poly decoration meshes, spot markers, hitboxes, mesh merging
src/npcs.js         the people and what they get up to
src/vehicles.js     bike, sleigh and reindeer team as seen from the driver's seat
src/controls.js     pointer-lock + touch first-person controls
src/audio.js        tiny WebAudio sound effects
src/main.js         renderer, game loop, interaction, HUD
vendor/three/       three.js r170 + the addons used (MIT)
tests/              economy tests, including a bot that plays the whole game
```

## Tuning

All balance lives in the `AREAS` and `UPGRADES` tables at the top of `src/economy.js`. After changing them, run:

```bash
PACING=1 npm test
```

The pacing test has a bot play the whole game, taking a few seconds per decoration for walking and aiming, and fails if it spends more than 5% of its time with nothing to do. It currently finishes in about 13 minutes with no waiting; real players take longer.

Gear prices are set just under the Cheer a player has when they first need that gear, so it always feels within reach. If you add spots, keep `SPOTS` in `tests/economy.test.js` in step with `src/world.js`.

To add spots, call `W.addSlot(area, {...})` in `src/world.js` and raise that area's `slots` in `AREAS`. The world builder throws if the counts don't match.

Two rendering rules worth knowing before editing the world: don't use `flatShading` (with bloom it can black out the screen; use `facet()` instead), and don't make single meshes hundreds of metres long (they lose depth precision and speckle through nearby walls).
