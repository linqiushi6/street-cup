# Street Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/linqiushi6/street-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/linqiushi6/street-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Four-a-side street soccer in the browser. You are the Ember Foxes against the Azure
Herons: two minutes on the clock, most goals wins the cup. Built for [make.fun's
"Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

## How to play

- **Move:** WASD or arrow keys. **Sprint:** Shift (watch the stamina bar).
- **Shoot:** Space (at the goal) or click anywhere (shoot at that spot). **Pass:** X.
- **Pause:** P or Esc. **Mute:** M. **Play again:** R.
- You always drive the Fox nearest the ball; the gold ring and arrow mark who that is.
  Your teammates spread out, press, and pass on their own; the Herons chase, tackle,
  and shoot, and both goalkeepers track the ball and dive at shots.
- Walls keep the ball in play — no throw-ins, no stoppages. A goal pauses the game
  for a celebration (confetti, cheering crowd), then the team that conceded kicks off again.
- Pick a difficulty on the title screen: Casual, Pro or Legend (keys 1 / 2 / 3).

## How to run

No build step, no network. Serve `game/` with any static server and open
`index.html` in desktop Chrome, for example:

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page: canvas, status line, module entry.
- `game/src/config.js` — tuning: pitch, ball, players, teams, difficulties.
- `game/src/random.js` — seeded random source, so `?seed=N` replays a match.
- `game/src/world.js` — the simulation: players, ball physics, AI, goals, clock.
- `game/src/input.js` — keyboard and mouse, edges read once a frame.
- `game/src/render.js` — everything the player sees: pitch, crowd, players, HUD, screens.
- `game/src/audio.js` — synthesized sound effects (WebAudio oscillators, no files).
- `game/src/shots.js` — screenshot staging: plays the real rules forward with an autopilot.
- `game/src/main.js` — boot and the one loop: title, play, paused, full time.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` (Node 22, standard library only).
- `screenshots/` — four real renders of the game in a browser.
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit.

## Screenshots

1. Title screen over a demo match already in motion. 2. Mid-match action.
3. A goal celebration, confetti in the air. 4. The full-time result with match stats.

## License

MIT — see `LICENSE`.
