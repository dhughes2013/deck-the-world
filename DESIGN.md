# Design notes

Inspired by the `frontend-design` and `impeccable` skills on skills.sh: pick one deliberate direction, ground it in the subject, and check the rendered result.

## Direction: hand-cut paper tags on a winter night

The 3D world does the glowing. The UI looks like gift tags and paper cards someone cut out at the kitchen table, so it never competes with the lights.

- **Display / numbers:** Fraunces (soft, chunky, a little wonky), used for zone names, counters and headings.
- **Body:** Atkinson Hyperlegible, chosen because counters and prompts need to be readable at a glance in motion.
- **Color tokens** (`:root` in `styles.css`): `--night` background, `--paper` cards, `--cranberry` primary actions, `--pine` secondary, `--gold` cheer and targets. Text on paper is always `--ink` for contrast.
- **Resource tags** have a clipped point and a punched hole. Cheer is the gold tag.
- **World progress** is a candy-cane ribbon, the one place a pattern is used.

## Rules we keep

- No glassmorphism, gradient text or neon glows in the UI. Glow belongs to the decorations (bloom).
- The world starts dim and gets warmer as you decorate. That's the core feedback loop, so lighting scales with zone progress.
- Empty spots are dashed gold rings and the crosshair turns gold on a target. The prompt shows the cost, in red if you can't afford it.
- `prefers-reduced-motion` turns off snowfall, view bob, marker pulsing and UI animations.
- It works on phones: touch joystick and look, big Craft button, no horizontal scroll at 390px.
- Verify by looking: every zone is screenshot-checked headlessly before shipping.
