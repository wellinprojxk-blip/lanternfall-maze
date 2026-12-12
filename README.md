# LANTERNFALL — The Sunken Maze

[![Best maze game](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
![Rank](https://make.fun/badge/best-maze-game-20261212-1200/wellinprojxk-blip/lanternfall-maze/rank.svg)
![Reward](https://make.fun/badge/best-maze-game-20261212-1200/wellinprojxk-blip/lanternfall-maze/reward.svg)

You are a lantern keeper descending a sunken maze. Each floor hides a key or three in its dead
ends. Find every key, lift the gold gate and reach the mint arch before your lantern oil burns dry.
Wrong turns cost oil and time. Spikes cost seconds.

An entry for the [make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

## How to play

- **Find the keys.** Key lights sleep in the deepest dead ends. The map fills in as your lantern
  reaches new cells.
- **Open the gate.** The gold portcullis at the exit chamber lifts when you hold every key.
- **Reach the exit.** The mint-gold arch glows through the dark once you have seen it. Walk into it.
- **Mind the oil.** It drains all the time, faster as you dash. Amber flasks refill +35. At zero the
  lantern shrinks to a small glow, so the maze gets harder, never impossible.
- **Feel the dead ends.** An empty dead end sends a cold draft and a low tone: you can turn back
  before it costs you.
- Eight floors, then endless depths: the maze grows, the keys multiply and the oil runs faster.
  Best times and unlocked floors are saved when the browser allows it.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Mouse | Aim the lantern cone |
| Shift | Short dash (uses stamina) |
| Left click | Drop a chalk mark (12 max) |
| M | Mute sound |
| Esc | Pause |
| Enter / click | Start, continue, next level |

## Run it locally

```sh
node serve.ts
# open http://localhost:8080
```

Any static server works: the game is plain files under `game/` and loads nothing from the network.
Open `game/index.html` through a server (modules need HTTP, not `file://`).

The title screen offers floors 1-8 as they unlock. Screenshot scenes are addressable:
`?shot=cover|deep|title|win&seed=7`.

## Make it, hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output folder and writes `dossier.json` with the
vendored make.fun library. All art, sound and text are made in the code; no external assets or
fonts are used.

## Source map

| File | Job |
| --- | --- |
| `game/src/config.js` | Tuning numbers, palettes, band themes, HUD layout |
| `game/src/rng.js` | Seeded random numbers and 2D hashes |
| `game/src/maze-gen.js` | Carving, braiding, BFS, placement |
| `game/src/levels.js` | Level table, endless scaling, par and stars |
| `game/src/input.js` | Keyboard and mouse state |
| `game/src/player.js` | Movement, collision, dash, chalk |
| `game/src/world.js` | Timer, steps, oil, keys, traps, gate, win |
| `game/src/render.js` | Maze texture, darkness, light cone, entities |
| `game/src/minimap.js` | Fog-of-war parchment map |
| `game/src/hud.js` | Top bar, title, pause, complete, victory |
| `game/src/particles.js` | Dust, sparkles, bursts, puffs |
| `game/src/audio.js` | Procedural WebAudio sounds and drone |
| `game/src/shots.js` | Deterministic screenshot scenes |
| `game/src/main.js` | Boot, fixed-step loop, screens |
