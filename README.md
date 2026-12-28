# Pebble & Lantern Curling

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/jinan86/curling-game/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/jinan86/curling-game/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

Entry for the make.fun competition
[Make the best curling game](https://make.fun/c/best-curling-game-20261228-2125).

A complete top-down curling match under the lanterns of a small northern rink.
You skip the **Cinder Reds** against the CPU **Glacier Blues** over 4, 6 or 8
ends: eight stones a side per end, hammer to the team scored upon, blank ends,
an extra end if tied, free-guard-zone and hog-line rules, and a skip AI that
plans draws, guards, freezes and take-outs by simulating them on the same
physics you throw with.

## How to play

Serve the `game/` folder with any static file server (or open `game/index.html`
in desktop Chrome) — it plays fully offline, no network requests.

- **Mouse** aims at the house; the dashed ghost shows the curling line.
- **A / D** choose the turn (which way the stone curls).
- **Hold click or Space** to charge the weight meter (Guard / Draw / Hit &
  roll / Take-out), **release** to deliver. Keys **1–4** arm weight presets.
- While your stone slides, **wiggle the mouse or hold** to sweep: sweeping
  makes the stone run farther and straighter. Watch the brush trail.
- Arrow keys fine-tune the aim. **P** pause, **R** restart, **M** mute,
  **H** help.

Closest stone to the button scores; count every stone nearer than the
opponent's best. The hammer (last stone of the end) is the advantage — steal
ends without it, blank to keep it.

## Source layout

- `game/src/config.js` — sheet geometry, teams, ice and weight tuning
- `game/src/physics.js` — slide, curl, sweeping effect, stone collisions
- `game/src/ai.js` — the CPU skip: candidate shots, simulation, house scoring
- `game/src/render.js` — pebbled sheet, house, stones, sweepers, scoreboard
- `game/src/input.js` — mouse aim, weight charge, sweep wiggle, keyboard
- `game/src/audio.js` — synthesised WebAudio rink sounds, no audio files
- `game/src/main.js` — game loop and end/hammer/score state machine
- `main.ts` — hand-in: copies `game/` + `screenshots/` out, writes the dossier

## License

MIT — see [LICENSE](LICENSE).
