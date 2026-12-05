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

Progress saves to `localStorage`. Decorations keep making Cheer while you're away (up to 2 hours).

## How it works

- **Cheer** is the only currency. Every decoration you hang makes Cheer every second, and hanging the next one costs Cheer.
- The **hotbar** holds five kinds of decoration: Lights, Greenery, Tree, Trimmings and Snowman. Each empty spot is a dashed ring in the colour of the kind it needs, so you pick the matching one and click.
- House, shop and tower lights go all the way round the building.
- **People** live here: cooking at home, walking the street, skating on the town rink. Say hi for a little Cheer.
- The **shop** sells two Cheer multipliers and three rides: a bicycle, a sleigh, and finally a reindeer-drawn sleigh. Rides are for getting around the bigger places; you still decorate by hand.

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

The pacing test has a simple bot play the whole game and prints the minute it finishes each area. It currently finishes in about an hour. A real player, who has to travel and aim, takes longer.

To add spots, call `W.addSlot(area, {...})` in `src/world.js` and raise that area's `slots` in `AREAS`. The world builder throws if the counts don't match.

Two rendering rules worth knowing before editing the world: don't use `flatShading` (with bloom it can black out the screen; use `facet()` instead), and don't make single meshes hundreds of metres long (they lose depth precision and speckle through nearby walls).
