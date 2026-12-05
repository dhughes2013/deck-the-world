# Design notes

Inspired by the `frontend-design` and `impeccable` skills on skills.sh: pick one deliberate direction, ground it in the subject, and check the rendered result.

## Direction: hand-cut paper tags on a winter night

The 3D world does the glowing. The UI looks like gift tags and paper cards someone cut out at the kitchen table, so it never competes with the lights.

- **Display / numbers:** Fraunces (soft, chunky, a little wonky), used for area names, counters and headings.
- **Body:** Atkinson Hyperlegible, chosen because counters and prompts need to be readable at a glance in motion.
- **Color tokens** (`:root` in `styles.css`): `--night` background, `--paper` cards, `--cranberry` primary actions, `--pine` secondary, `--gold` cheer and targets. Text on paper is always `--ink` for contrast.
- **Resource tags** have a clipped point and a punched hole. Cheer is the gold tag.
- **World progress** is a candy-cane ribbon, the one place a pattern is used.

## Rules we keep

- No glassmorphism, gradient text or neon glows in the UI. Glow belongs to the decorations (bloom).
- The world starts dim and gets warmer as you decorate. That's the core feedback loop, so lighting scales with how much of a place is done.
- Empty spots are dashed rings in the colour of the decoration they need, matching the hotbar. The prompt shows the cost, in red if you can't afford it, and the right hotbar slot flashes if you're holding the wrong thing.
- The player does the decorating, and decorating is free. Nothing in the shop hangs decorations for you; the shop sells gear, rides and boosts.
- It is one place. Areas are joined by doors, a road and gates, never by a menu or a loading screen.
- `prefers-reduced-motion` turns off snowfall, view bob, marker pulsing and UI animations.
- It works on phones: touch joystick and look, tappable hotbar, no horizontal scroll at 390px.
- Verify by looking: every area is screenshot-checked headlessly before shipping.

## The economy, and where it comes from

Research into popular incremental games shaped the current loop. What we took from each:

- **Leaf Blower Revolution, Bee Swarm Simulator, Roblox snow-shoveling sims.** The action itself is free and is the main income; currency buys better equipment and access to new areas. So decorating costs nothing, pays Cheer immediately, and Cheer buys gear. Gear gates new kinds of spot (a ladder for rooflines, a cherry picker for towers), the way Bee Swarm gates fields and LBR gates areas.
- **Cookie Clicker.** Golden cookies became shooting stars (a frenzy or a lucky burst, at random intervals, only while you're playing). Achievements that feed "milk" became badges that each add 4% Cheer. Its rule of almost never taking currency away is why nothing in the game costs Cheer except the shop.
- **The Math of Idle Games (Anthony Pecorella, Kongregate).** Costs grow faster than income, so each new area pays roughly 10 to 15 times the last one per decoration. Prestige gives a "ladder climbing" boost on a fractional power of lifetime earnings, so Next Christmas grants Christmas Spirit equal to the cube root of total Cheer over 100M.
- **A Dark Room and Universal Paperclips.** New systems should arrive gradually. The shop starts nearly empty, and each area brings something new: boosts in the house, gear and the bike in the neighborhood, the belt and sleigh in town, and so on.
- **Gnorp Apologue.** Its developer found that rewarding every purchase led players to buy things they didn't need. Here each item does one clear job, and the shop marks the gear you need for where you are now.
- **PowerWash Simulator.** Satisfying, instant feedback is the point: every click pops a decoration in, plays a chime and shows the Cheer it earned.

### Rules we keep

- Never make the player wait to decorate. The pacing test fails if its bot is idle more than 5% of the time.
- Gear is priced just under what a player has when they first need it. Boosts are optional speed-ups, and the game points to them if you're short.
- Passive Cheer is a bonus, not the engine. Hanging a decoration is always the best thing you can do.
