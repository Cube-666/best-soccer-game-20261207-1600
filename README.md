# Neon Strikers FC

[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/Cube-666/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600/leaderboard)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/Cube-666/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600/leaderboard)

A complete 7-a-side arcade soccer game that runs in the browser: **Neon
Strikers** (you, in teal) against **Coral Rovers** (the CPU, in coral) under
floodlights, in front of a crowd that bounces when a goal goes in. A full
90-minute match plays out in about two and a half real minutes — kickoff,
passing moves, pressing, charged shots that rise toward the top corner,
goalkeeper dives, throw-ins, corners, goal kicks, celebrations, and a
full-time stats screen.

Referral code: `k11s2hyb`

## How to play

Open `game/index.html` in a desktop browser — it plays offline, with no
build step and no network requests. Or serve it locally:

```sh
node serve.ts
# then open the printed local address
```

| Action | Controls |
| --- | --- |
| Move | `WASD` or arrow keys |
| Sprint | Hold `Shift` (drains the stamina bar) |
| Pass | `Space` or `J` — the pass goes to the best teammate toward your mouse aim |
| Tackle | `Space` or `J` when defending, close to the ball carrier |
| Shoot | Hold `K`, `L`, or the mouse button to charge, release to strike toward the mouse |
| Switch player | `Q` or `Tab` (control also auto-switches to the nearest defender) |
| Pause | `P` or `Esc` |
| Mute | `M` |
| Restart | `R` on the pause / full-time screens |

Pick a difficulty on the start menu with `1` (Rookie), `2` (Pro), or `3`
(Legend), or click the buttons, then press `Enter` or click KICK OFF.

## What's in the match

- **Two full teams of seven**, goalkeepers included, each with a formation,
  squad numbers, stamina, and distinct kits.
- **Real team shape**: the block slides with the ball, forwards make runs
  beyond the carrier, defenders drop goal-side, and the nearest opponents
  press you while the rest contain.
- **A CPU that plays football**: it dribbles away from tacklers, passes
  under pressure, shoots when the angle opens, and its keeper tracks the
  ball and dives at fast shots. Difficulty scales its pace, reactions, and
  shooting appetite.
- **Ball feel**: passes are led into a teammate's run, shots rise and grow
  with charge while the shadow separates, the ball clangs off posts, gets
  blocked, parried, and leaves a motion trail at speed.
- **Match flow**: clock, scoreboard, goal banners with confetti and a
  bouncing crowd, throw-ins / corners / goal kicks, and full-time stats
  (shots, passes, tackles, possession).
- **Synthesised sound**: boot thumps, referee whistle, crowd roar, post
  clang, and a win fanfare — all WebAudio, no audio files.

## Project layout

```
game/index.html      page shell + canvas
game/src/main.js     boot, frame loop, human controls (move/pass/shoot/tackle)
game/src/pitch.js    stadium geometry, stands, markings, goals
game/src/players.js  formations, player entities, kit drawing
game/src/ball.js     ball physics (friction, height, posts) and drawing
game/src/ai.js       team shape, pressing, CPU carrier, goalkeepers
game/src/match.js    clock, score, kickoffs, restarts, celebrations
game/src/hud.js      scoreboard, stamina/power bars, menus, banners
game/src/input.js    keyboard + mouse intentions
game/src/audio.js    WebAudio-synthesised sounds
game/src/shots.js    deterministic screenshot scenes (?shot=play|goal|start|end)
main.ts              hand-in program: copies game/ + screenshots/, writes dossier
serve.ts             tiny static server for local play
screenshots/         cover + goal, menu, and full-time shots
```

Screenshot scenes are posed through the real renderer, e.g.
`game/index.html?shot=play&seed=1`.

## Handing in

```sh
mkdir -p /tmp/soccer-out
MAKEFUN_OUTPUT_DIR=/tmp/soccer-out node main.ts
```

This copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library in `vendor/`.

## License

MIT — see `LICENSE`.
