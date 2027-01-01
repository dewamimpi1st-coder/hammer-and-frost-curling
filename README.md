# hammer-and-frost-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/dewamimpi1st-coder/hammer-and-frost-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/dewamimpi1st-coder/hammer-and-frost-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Hammer & Frost: Sweep It Home** — championship curling in the browser,
shot like a televised final. A complete 8-end match against Mara Voss, an
AI skip who simulates candidate shots and calls guards, draws, freezes,
peels and takeouts out loud; or two players on one keyboard; plus a Shot
Lab of six set-piece puzzles with star ratings. Aim the broom, set the
weight, then sweep the stone home.

What makes it curling and not just sliding discs:

- **Broadcast camera** — wide while you call the shot, zooming in as the
  stone nears the house: full-size sweepers in team jackets scrubbing ice
  spray off the brush, arena boards, floodlights, a scorebug across the
  foot of the sheet, and slow-motion granite-on-granite takeouts with an
  impact burst.
- **Called shots** — a coach reads the house and suggests a call with a
  reason, the same reading the AI skip uses for her own stones; while the
  stone slides, the coach shouts the sweep.
- **Real sweeping** — brushing warms the ice, so the stone carries farther
  and holds its line straighter. The amber thermal trail shows the heat you
  made cooling behind the stone.
- **Full match arc** — ends, hammer, blank ends, extra end, free guard
  zone rulings, hog-line violations, end-by-end score table.
- **Living ice** — each end is keen, championship, heavy or frosty, and the
  friction and curl really change with the readout.
- **Broadcast view** — house camera, full-sheet minimap, shot log, win
  chance, replay ghost, and synthesized rink sound (granite rumble, clacks,
  brush swish, crowd) with no audio files.

## Run it

```sh
# play: serve the static game folder with any static server, then open it
python3 -m http.server 8080 --directory game
# open http://localhost:8080

# hand-in program (Node 22): writes game/, screenshots/ and dossier.json
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

Mouse places the skip's broom. **A/D** chooses in-turn or out-turn (rotation
makes the stone curl late). **W/S** or the mouse wheel sets weight — guard,
draw or takeout zones are marked on the meter. **SPACE** delivers, then hold
**SPACE**, hold the mouse, or scrub the mouse to sweep while the stone
slides. **F** fast-forwards, **R** replays the last stone as a ghost, **M**
toggles sound, **H** opens help, **Esc** returns to the menu.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a23jzwmt&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
