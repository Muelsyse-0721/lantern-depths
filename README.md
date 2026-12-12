# lantern-depths

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Muelsyse-0721/lantern-depths/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Muelsyse-0721/lantern-depths/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Depths is a five-depth maze game played by lantern light: your light
shows only a few steps ahead, but the chart beside the maze fills in everywhere
you have walked. Gather fireflies to brighten the lantern, dodge the shades
that hunt you through the corridors (a catch drags you back to the stairs and
adds ten seconds), and reach the cyan exit portal whose beacon you can spot
across the dark. Every run is timed, every step is counted, and a hint that
draws the golden route costs five seconds.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game itself is plain static files under `game/` — any static server works,
and it makes no network requests. `main.ts` is the make.fun entrypoint: it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored library in `vendor/`.

## How it plays

- **Move** with WASD or the arrow keys, or click a corridor to pathfind there.
- **Chart**: the minimap remembers every corridor your lantern has lit, and
  the maze itself stays dimly visible where you have been.
- **Fireflies** widen the lantern's reach; **shades** chase when they catch
  your scent; the **portal** is always the corridor-farthest cell from the
  stairs, so the winning route crosses the whole maze.
- Five depths grow larger, darker and faster, each with its own palette.
  Best times per depth are kept in `localStorage`.

## Source layout

- `game/js/maze.js` — seeded generation (backtracker + braiding), BFS paths
- `game/js/render.js` — canvas stone, lantern light, fog, minimap chart
- `game/js/game.js` — state, input, shade AI, timing, level flow
- `game/js/audio.js` — synthesized WebAudio sound, no audio files

---

<sub>Entered on [make.fun](https://make.fun/?ref=dn46qn0d&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
