# POLYFC

A 3D low-poly 7-a-side football game that runs entirely in the browser. No build step, no backend, no external requests: Three.js and the fonts are vendored locally.

**Play online:** https://flareon0703.github.io/polyfc/

## Run it

```bash
git clone https://github.com/Flareon0703/polyfc.git
cd polyfc
node server.mjs          # http://127.0.0.1:8090/  (override with PORT=xxxx)
```

Any static file server works too (for example `npx serve .` or `python -m http.server`). ES modules need `http://`, not `file://`.

## Modes

- **Manager Mode** — take a job at one of eight fictional clubs. Five live ratings (Board, Fans, Tactical, Man-management, Media) decide your grade and whether the board keeps faith. Set training focus and team talks, switch between six playstyles with growing familiarity, manage morale, chase the Golden Boot and survive the board's expectations across a 14-round double round-robin season.
- **Player Career Mode** — build a pro from four origins, each with a three-chapter backstory, an origin trait and a personal rival. Play matches as your pro (or simulate), earn skill points, upgrade attributes, master your playstyle, make story decisions, chase milestones and pick your next club from contract offers at the end of each season.
- **Freeplay** — any club against any club, any playstyle, three difficulty levels, 2–6 minute matches and a choice of **Authentic** or **Competitive** gameplay preset. Nothing is saved to a league.

## The world

- 8 clubs: Northbridge FC, Kingsmoor United, Redhaven Athletic, Solaris SC, Ironvale Town, Verdant City, AFC Meridian, Blackwater Rovers.
- 6 playstyles: High Press, Tiki-Taka, Counter Attack, Wing Play, Total Football, Low Block. Each changes how the AI moves, presses, passes and shoots. Tactical edges (each style beats two others and struggles against two): High Press beats Tiki-Taka and Wing Play; Tiki-Taka beats Low Block and Counter Attack; Counter Attack beats High Press and Total Football; Wing Play beats Tiki-Taka and Low Block; Total Football beats High Press and Low Block; Low Block beats Counter Attack and Total Football.
- 4 rivalries: The Forge Derby (Northbridge vs Ironvale), The Crown & Anchor (Redhaven vs Kingsmoor), The River Run (Verdant vs Meridian), The Eclipse Derby (Solaris vs Blackwater).

## FC-style gameplay

- **Two presets** — *Authentic* uses position-first AI, fewer automatic tackles, realistic keeper rebounds and more manual defending. *Competitive* is faster and more direct: quicker passing, sharper keeper rebounds and direct control. Manager and Player Career always use Authentic; Freeplay lets you pick.
- **Timed finishing** — hold `F` (or SHOOT) to charge, then release inside the green zone on the charge bar for a much more accurate shot. Release late or early and the shot is less accurate.
- **Through balls** — `V` or `Shift` + `Space` (THRU on touch) plays the ball into space ahead of a runner instead of to feet.
- **Attacking movement** — wingers curve their runs inside, central midfielders underlap, and the AI presses and intercepts according to the preset.
- **Match presentation** — goal banners show the scorer, minute, assist and score; corners, through balls and timed finishes get their own commentary.

## Controls (live match)

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Move (left/right matches the screen) |
| `Shift` | Sprint |
| `Space` | Pass (with ball) · lunge tackle / call for pass (without ball) |
| `V` or `Shift` + `Space` | Through ball into space |
| `F` hold, release | Charged shot — release in the green zone for a timed finish |
| `F` tap | Slide tackle (without ball) |
| `Q` | Switch player (Manager / Freeplay) |
| `Esc` / `P` | Pause |
| `M` | Sound on/off |

On touch devices an on-screen stick appears bottom-left, with PASS / THRU / SHOOT / SLIDE / SWITCH buttons bottom-right. Push the stick to the edge to sprint. Hold SHOOT and release in the green zone to time a finish. In Player Career the SWITCH button is hidden because you only control your pro.

The camera sits behind your own goal: your team always attacks up the screen (+z). The lens widens and pulls in a little on tall phone screens, and in landscape phones and tablets the HUD moves the player strip to the top-left so the pitch stays clear (hidden on very narrow landscape phones to keep the scoreboard clear).

## Saving

Progress is saved automatically in `localStorage` under `polyfc-save-v1` (manager career, player career, settings and freeplay setup).

The repository root is the website root, so a push to `main` updates the GitHub Pages site.

## Project layout

```
polyfc/
  index.html            page shell (canvas, UI root, HUD root, modal root)
  server.mjs            tiny static server (no dependencies)
  styles/main.css       full UI stylesheet
  vendor/               three.module.js + three.core.js (Three.js 0.187.0)
  fonts/                Bricolage Grotesque + Manrope (woff2)
  src/
    main.js             app state, router, match loop, input
    state.js            save/load
    audio.js            synthesized WebAudio sound effects
    data/               clubs, rivalries, playstyles, origins, squads, gameplay presets
    engine/             headless simulation + live 7-a-side match engine (match*.js)
    ui/                 home, manager, career, match HUD, shared parts
    three/              stadium, player models, match view
  tools/                headless smoke and balance scripts (Node)
```

## Dev checks

```bash
node tools/smoke.mjs match|manager|career|all   # headless engine + mode checks
node tools/check-sack.mjs                      # mid-season sacking review check
node tools/check-fc-features.mjs               # presets, timed finishing and through balls
SEEDS=2 MINUTES=4 node tools/style-matrix.mjs  # playstyle balance matrix
```

The live match engine (`src/engine/match*.js`) is independent of the browser and is also used for the instant "Sim Match" results, so live and simulated results feed the same league tables.
