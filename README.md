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

- **Manager Mode** — take a job at one of eight real clubs. Five live ratings (Board, Fans, Tactical, Man-management, Media) decide your grade and whether the board keeps faith. Set training focus and team talks, switch between six playstyles with growing familiarity, manage morale, chase the Golden Boot and survive the board's expectations across a 14-round double round-robin season.
- **Player Career Mode** — build a pro from four origins, each with a three-chapter backstory, an origin trait and a personal rival. Pick your national team in setup (48 nations across 6 continents). Play matches as your pro (or simulate), earn attribute points (AP), upgrade attributes, master your playstyle, make story decisions, chase milestones, win the Ballon d'Or, answer national team call-ups and pick your next club from contract offers at the end of each season.
- **World Cup** — pick one of 16 national teams, get drawn into one of four seeded groups and lead your nation through three group matchdays, the quarter-finals, the semi-finals and the final. Play or simulate every match. Every match earns attribute points (AP); spend them to make your squad stronger.
- **Freeplay** — any club against any club, any playstyle, three difficulty levels, 2–6 minute matches and a choice of **Authentic** or **Competitive** gameplay preset. Nothing is saved to a league.

## The world

- 8 clubs: Real Madrid, Liverpool, Barcelona, Bayern Munich, Arsenal, Manchester United, Borussia Dortmund and Tottenham Hotspur. Each club has a 10-player squad of real players and a real head coach. Old saves with the earlier fictional clubs are moved to the matching real club.
- 6 playstyles: High Press, Tiki-Taka, Counter Attack, Wing Play, Total Football, Low Block. Each changes how the AI moves, presses, passes and shoots. Tactical edges (each style beats two others and struggles against two): High Press beats Tiki-Taka and Wing Play; Tiki-Taka beats Low Block and Counter Attack; Counter Attack beats High Press and Total Football; Wing Play beats Tiki-Taka and Low Block; Total Football beats High Press and Low Block; Low Block beats Counter Attack and Total Football.
- 4 rivalries: The North West Derby (Liverpool vs Manchester United), El Clásico (Real Madrid vs Barcelona), Der Klassiker (Bayern Munich vs Borussia Dortmund), The North London Derby (Arsenal vs Tottenham).
- 48 national teams across 6 continents (8 each): UEFA (Europe), CONMEBOL (South America), CAF (Africa), AFC (Asia), CONCACAF (North & Central America) and OFC (Oceania). Each has its own crest, kit colours, playstyle, real head coach and a 10-player squad of real players (2 goalkeepers, 3 defenders, 3 midfielders and 2 forwards). The best-rated player in each squad is its star. World Cup mode uses the 16-team pool (Brazil, England, France, Argentina, Spain, Portugal, Germany, Netherlands, Italy, Morocco, Japan, Mexico, Nigeria, Ghana, Ireland and Jamaica). Player Career World Cups draw 16 nations from all 48, and each continental cup uses the 8 nations of your continent.

## World Cup and attribute points

- **Format** — 16 nations in four groups of four (A–D), drawn by seed. Each team plays three group matches. The top two in each group go to the quarter-finals (A1 vs B2, C1 vs D2, B1 vs A2, D1 vs C2), then the semi-finals and the final.
- **Matches** — every match uses the Authentic preset and Pro difficulty. You can play it live or simulate it. Draws in knockout matches go to a penalty shootout, and every tie is decided. If your nation is knocked out, the rest of the bracket is simulated to the final and the champion is crowned.
- **Attribute points (AP)** — you start with 3 AP. Every World Cup match earns 2 AP, plus 2 more for a win (1 for a draw), 1 more for scoring two or more goals, and 5 more for winning the final. 1 AP raises one squad attribute by 1 point (up to 99), and the player's OVR updates immediately. Player Career uses the same currency for your pro.
- **Squad** — each squad has 10 players (2 GK, 3 DEF, 3 MID, 2 FWD). Open the Squad tab to see attributes and spend AP on any player; upgraded players keep their new ratings in the next live match.
- **Saving** — the active tournament, bracket, squad upgrades and AP are saved with the rest of your progress.

## Ballon d'Or, reputation and national teams (Player Career)

- **Reputation and fan love** run from 0 to 4000 in Player Career; condition runs from 0 to 100. Older saves (0–100) are converted on load (×10).
- **Ballon d'Or** — at 89+ OVR you can be a contender if you had a great season: at least 8 appearances, an average rating of 7.3 (7.0 for defenders), 1.5× your season target in goal contributions and the season target met. Three rival stars score 44–72 in the vote; you win the Ballon d'Or if you finish first. Winning it gives **+500 reputation, +500 fan love and condition 100**. The hub shows the live Ballon d'Or race, including every line you still need to hit.
- **National team call-ups** — you pick your nation in the initial setup. At the end of a season you are called up if you have **82+ OVR**. The World Cup (16 nations: four groups, quarter-finals, semi-finals, final) comes every 4 years (2026, 2030, 2034…). **Two years after each World Cup** comes your continent's cup (2028, 2032…): the UEFA European Championship (Euros), CONMEBOL Copa América, CAF Africa Cup of Nations (AFCON), AFC Asian Cup, CONCACAF Gold Cup or OFC Nations Cup. The continental cup has all 8 nations of your continent (two groups of four, semi-finals, final).
- **International matches** — you control your pro in the national team and can play or simulate every match from the Nation tab. Wins, goals, assists and high ratings add caps and boost reputation and fan love. You must finish the tournament with your nation before you choose your next club; finished tournaments are stored in your nation's history.
- **Rewards scale** — all Player Career reputation and fan gain is on the ×3 scale of the old numbers (reputation and fan love are now out of 4000), and market value, offers and club strength use the same scale as before.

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

Progress is saved automatically in `localStorage` under `polyfc-save-v1` (manager career, player career, World Cup, settings and freeplay setup).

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
    data/               clubs, nations, teams, rivalries, playstyles, origins, squads, gameplay presets
    engine/             headless simulation, World Cup engine, national team engine, live 7-a-side match engine (match*.js)
    ui/                 home, manager, career, national, worldcup, match HUD, shared parts
    three/              stadium, player models, match view
  tools/                headless smoke and balance scripts (Node)
```

## Dev checks

```bash
node tools/smoke.mjs match|manager|career|all   # headless engine + mode checks
node tools/check-sack.mjs                      # mid-season sacking review check
node tools/check-fc-features.mjs               # presets, timed finishing and through balls
node tools/check-world-cup.mjs                 # World Cup draw, bracket, penalties, AP and saves
node tools/check-career-national.mjs           # Ballon d'Or, call-ups, continental cups, fame migration
SEEDS=2 MINUTES=4 node tools/style-matrix.mjs  # playstyle balance matrix
```

The live match engine (`src/engine/match*.js`) is independent of the browser and is also used for the instant "Sim Match" results, so live and simulated results feed the same league tables.
