# ⚽ Soccer Strike

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ansyahh/soccer-strike/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ansyahh/soccer-strike/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A fast, original 5-a-side soccer game that runs entirely offline in a desktop
browser — built for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

**Ember Reds vs Tide Blues.** Two 45-minute halves (about three minutes of
real play), a live scoreboard and match clock, and a match that ends with a
full-time result screen and a rematch.

## How to play

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move your player (yellow ring) |
| Space | Pass to the best-placed teammate |
| Mouse click | Shoot toward the cursor — a shot rises off the turf |
| Shift | Sprint (drains stamina, shown under your player) |
| M | Mute / unmute |
| R | Play again after full time |

Control auto-switches to the Red nearest the ball, so you are always in the
play. Your teammates make support runs, the opposition presses your carrier
and marks goalside, and both keepers track the ball and rush shots.

## Depth

- **Passing** picks the forward, open teammate and leads them; **shooting**
  is aimed with the mouse and lifts the ball, which casts a shrinking shadow
  as it rises.
- **Stamina** limits sprinting; a tired player cannot chase.
- **Ball physics**: friction, wall bounces, trapping, tackles that knock the
  ball loose, and keepers who come off their line.
- **Match flow**: kickoff after every goal, half time, full time, and a
  restart.
- **Atmosphere**: a crowd that bounces and cheers when a goal goes in,
  confetti, a goal banner, and fully synthesised WebAudio sounds — kick,
  whistle, crowd bed and goal horn. No audio files, no network requests.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only (`game/`): open `game/index.html` from any static server
and it plays. Vanilla JavaScript, no libraries.

## Source layout

- `game/src/config.js` — pitch geometry, teams, match timing, physics
- `game/src/input.js` — keyboard + mouse
- `game/src/world.js` — players, ball physics, goals, match clock
- `game/src/ai.js` — pressing, marking, support runs, goalkeeping
- `game/src/render.js` — stands, crowd, pitch, players, scoreboard, overlays
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/main.js` — game loop, state machine, screenshot states
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `/output/dossier.json`

## License

MIT — see [LICENSE](LICENSE).
