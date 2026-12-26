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
- **Player Career Mode** — build a pro from four origins, each with a three-chapter backstory, an origin trait and a personal rival. Pick your national team in setup (48 nations across 6 continents). Play matches as your pro (or simulate), earn attribute points (AP), upgrade attributes, master your playstyle, make story decisions, chase milestones, win the Ballon d'Or, answer national team call-ups and pick your next club from contract offers at the end of each season. Customise your pro's look — skin tone, hair colour and style, boots, accessory and shirt number — from the shirt button in the top bar.
- **World Cup** — pick one of 16 national teams, get drawn into one of four seeded groups and lead your nation through three group matchdays, the quarter-finals, the semi-finals and the final. Play or simulate every match. Every match earns attribute points (AP); spend them to make your squad stronger.
- **Freeplay** — any club against any club, any playstyle, three difficulty levels, 2–6 minute matches and a choice of **Authentic** or **Competitive** gameplay preset. Nothing is saved to a league.
- **Goalkeeper Mode** — take the gloves for any club. You control only your goalkeeper with a close player camera behind your own goal (not the TV broadcast), a left stick to move him inside the box and a **SAVE stick on the right** that sets the direction you dive: push towards the ball to save, up for high shots, down for low. Your Personality and Goalkeeping PlayStyles (Far Reach, Footwork, Rush Out…) apply to your keeper. Your rating drops every time you concede and rises with saves. With the ball, PASS rolls it out and PUNT (or `F`) clears it long.
- **Goalkeeper career** — choose Goalkeeper (GK) as your position in Player Career. Live matches are played in Goalkeeper mode, and they are the **only** matches in the game where the opponents are much stronger than your team (+8 to every opponent attribute and Legend difficulty). Simulated matches use the normal teams. The season target for a keeper counts clean sheets. In the development tab, goalkeepers also train their **Goalkeeper** attributes: Diving, Handling, Reflexes, Kicking and Positioning.
- **Midfield free kicks and titles** — midfielders get **Free kick accuracy** as an attribute option (Player Career development tab, **Set pieces** group). It blends passing and shooting, and it drives your free kicks. Score **more than 50 free kick goals** in career club matches to earn the **Free Kick Maestro** title, and **more than 100 penalty goals** for **Penalty Kick Maestro**. The development tab shows your progress for both titles.
- **Defender Mode** — control your club's best defender for a full match. The opponent is stronger in live play only: every opponent attribute gets +6 and the difficulty is Legend. Your rating rises with every successful tackle and drops when you concede or when you are **out of position** for too long (the HUD shows an OUT OF POSITION tag). Player Career defenders get the same live-only opponent boost; simulated matches stay normal.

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
- **Shot types** — four shot buttons: SHOOT (`F`) is the balanced normal shot; CURVE (`G`) bends the ball around the keeper; POWER (`H`) is faster but less accurate; CHIP (`T`) lofts the ball over a keeper who has rushed off his line. Shots are slower than before, so keepers and defenders get a fair chance to react.
- **Corners, headers and volleys** — a corner is crossed high into the box. When the ball is in the air near one of your players, press SHOOT: a high ball becomes a **header**, a lower ball becomes a **volley**. AI team-mates also attack corners with headers and volleys, and a defender you control can head or volley a cross clear. On a corner, press PASS to cross towards the best attacker in the box.
- **Timed finishing** — hold any shot button (`F`, `G`, `H` or `T`, or SHOOT / CURVE / POWER / CHIP on touch) to charge, then release inside the green zone on the charge bar for a much more accurate shot. Release late or early and the shot is less accurate.
- **Goalkeepers** — keepers are beatable: they save fewer shots, parry more rebounds and can only reach a ball within their height. When an opponent runs at goal in shooting range, the keeper rushes off his line to close the angle and can smother the ball at the attacker's feet. Better keepers come out earlier and read more of a curve. **Goalkeeper attributes** now drive keeper play: **Diving** (dive reach and dive speed), **Handling** (catching and holding the ball), **Reflexes** (reaction and close-range saves), **Kicking** (clearance and distribution power) and **Positioning** (reading the shot and standing saves). Every player has them, they are shown under the **Goalkeeper** category in Player Career development for goalkeeper careers, and they raise a goalkeeper's overall. Save animations are richer: keepers stretch into full dives, hug catches and push parries, and hold a ready stance between shots (also in replays).
- **Live ratings** — the HUD shows the rating of the player you control and pops a green or red `+0.3` / `−0.4` beside it when the rating changes. A keeper's rating goes down when conceding and up with saves. A defender's rating goes up for successful tackles, down when conceding and down while out of position. Outfield players lose rating for cards and missed shots and gain it for goals, assists, key passes, tackles, interceptions and blocks.
- **Through balls** — `V` or `Shift` + `Space` (THRU on touch) plays the ball into space ahead of a runner instead of to feet.
- **Attacking movement** — wingers curve their runs inside, central midfielders underlap, and the AI presses and intercepts according to the preset.
- **Camera settings (FC 26 style)** — pick a camera in **Camera settings** (from the camera button in the top bar, the Freeplay setup screen, or the pause menu in any match). There are eight cameras: **Tele Broadcast** (default), **Broadcast**, **Tactical**, **Co-op**, **Classic**, **Dynamic**, **Pro** (stays close to the player you control) and **End to End** (high behind your goal, following play from end to end). Every camera pans with the ball and zooms in near either penalty box. Switch **Custom Camera Settings** to *Custom* to unlock FC-style sliders: **Height** and **Zoom** (0–20), **Far Side Focus** (0–10, side-on cameras), **Pro Camera Zoom / Speed / Swing** (0–20, Pro camera only), and **Power Shot Zoom** (zoom in a little while you charge a POWER shot). Default mode ignores the sliders and uses the camera's standard values. The pause menu opens the panel beside the live pitch so changes preview at once; *Reset to default* restores the standard values. Settings are saved with the rest of your progress.
- **Goal celebrations** — on a goal the picture cuts to a low camera on the scorer: he runs for the corner flag, slides on his knees and is mobbed by team-mates while the conceding side slumps, confetti falls from the stands and a broadcast goal card shows the scorer, minute, assist and score. A timed finish pops a PERFECT badge, and shots off the woodwork get their own banner and crowd reaction.
- **Goal replay** — after the celebration the match cuts to a slow-motion replay of the last three seconds before the ball crossed the line, from a low camera beside the goal. The REPLAY badge shows the scorer and minute; press `Space` (any action key works), tap the pitch or press **Skip** to jump straight to the kickoff. The replay is recorded from normal play at about 30 frames a second, so it is always ready when a goal goes in.
- **Fouls and cards** — mistimed tackles (standing or sliding, yours or the AI's) can be given as fouls. A yellow card is shown with a banner; a second yellow becomes a red card, and a last-man slide outside the box or a reckless slide can be a straight red. A sent-off player is removed from the pitch for the rest of the match. Match stats show fouls and yellow cards, and players lose rating points for cards. Opponent AI defenders make **horror tackles**: they lunge and slide in wildly and often foul, so you get many free kicks and penalties, but they are not good at winning the ball. These wild tackles only happen in the **opponent's half**: your team gets free kicks only there (a foul on you in your own half is not given). Fouls inside the box are penalties.
- **Free kicks and penalties (draw your shot)** — when you win a free kick or a penalty, the game **stops and everyone freezes**. The cursor locks on your taker and the normal shoot and pass buttons do nothing. On your free kick the camera **locks onto the taker**: it cuts behind him on the ball-to-goal line, with the wall in front of him and the goal in view. Drag on the pitch from the ball to where you want the ball to go: a bright line shows the flight path and a ring marks your target. Curve the drag to bend the ball around the defensive **wall**; the line turns coral when the wall blocks it. Release to shoot. The kick only ends when you shoot, so the match clock waits for you. AI takers take their free kick or penalty after a short wait. Fouls outside the box give a free kick with a wall of up to three defenders; fouls inside the box give a penalty from 12 yards (aim at a corner to beat the keeper). A goal straight from a free kick or penalty counts toward the career titles.
- **Dominant foot and free kick shot types** — you pick your character's **dominant foot** (Right or Left) when you create a Player Career pro, in the career Development tab, in Freeplay setup and in **Customise your character**. On a free kick the foot and the line you draw pick the shot: for a right-footed player, drawing to the **left** uses the **outside of the foot** (a fast, dipping trivela) and drawing to the **right** uses the **inside of the foot** (more curl around the wall). A **left-footed** player is the mirror image: right is outside, left is inside. Draw to the **right and left** (an S-shaped line that bends both ways) for a **knuckleball**: it swerves both ways, dips and is hard for the keeper to read. Draw that S-shape **over the bar and then dip** (drag up above the crossbar and back down, or release above the bar) for a **knuckleball dip**: the ball climbs over the bar and drops under it into the goal. The free kick prompt shows your foot and the live shot type while you aim.
- **Your player (character customisation)** — open **Customise your character** from the shirt button in the top bar. The **Look** tab has skin tone, hair colour, hair style (short, buzz, curly, long or bald), boots, an accessory (headband, wristbands or ankle tape), your **dominant foot** (right or left) and a shirt number, with a live 3D preview in your team's kit. **Reset look** returns everything, including your pro's number and dominant foot, to the defaults.
- **Personality and PlayStyles** — the second tab of the character menu is for **one character only**: your pro in Career, your keeper in Goalkeeper mode, or your No. 9 striker in the other live matches. Pick one **Personality**: **Maverick** (cares about themselves: +6 shooting, +5 dribbling, +2 pace; goals count more on the ratings), **Heartbeat** (cares for team-mates: +6 passing, +3 dribbling; every team-mate gets +2 to all attributes; assists count more) or **Virtuoso** (always works hard: +3 pace, +3 physical, +15 stamina; sprinting drains much less stamina). Then pick up to **four PlayStyle slots** from 41 PlayStyles in six groups: **Scoring** (10: Finesse Shot, Low Driven Shot, Gamechanger, Power Shot, Chip Shot, Trivela, Dead Ball, Acrobatic, Precision Header, First-Time Finish), **Passing** (6: Incisive Pass, Pinged Pass, Tiki Taka, Long Ball Pass, Whipped Pass, Inventive), **Ball Control** (6: Technical, Rapid, First Touch, Flair, Trickster, Press Proven), **Defending** (6: Intercept, Anticipate, Block, Jockey, Slide Tackle, Aerial Fortress) and **Physical** (6: Bruiser, Relentless, Quick Step, Enforcer, Long Throw, Strength) — 12 across Defending and Physical — and **Goalkeeping** (7: Far Reach, Footwork, Rush Out, Cross Claimer, Deflector, Far Throw, Quick Reflexes). The effects are listed under every PlayStyle in the menu, and the HUD shows your Personality and yellow cards.
- **Goalkeeper camera** — in Goalkeeper mode (and a Goalkeeper career live match, including national matches) the camera sits low behind your own goal and follows your keeper and the ball, rather than the broadcast stand. Controls turn with the camera: up is towards the pitch, right is screen right.
- **Graphics** — mown-grass texture and two-tone stripes, corner arcs and penalty arcs, a patterned match ball, a cooler fill light and sharper 2048px shadows on desktop (phones keep a lighter 1024px shadow map and pixel ratio).

## Goalkeeper mode controls

| Input | Action |
| --- | --- |
| `WASD` / left stick | Move the keeper inside the box (clamped to the penalty area) |
| Arrow keys / **SAVE stick** (right, touch and desktop) | Dive in that direction: the direction you save. Push up for high shots, down for low. Push to the edge for a full-power dive (more reach); dive towards the ball |
| `Space` / PASS | Roll the ball out to a team-mate |
| `F` / PUNT | Punt the ball clear downfield |

On touch screens in Goalkeeper mode the left stick is shown bottom-left and the purple **SAVE** stick bottom-right, with PASS and PUNT buttons beside it. The other touch buttons (shoot, through, slide, switch) are hidden. A keeper who holds the ball too long distributes it automatically. The pause menu has a Goalkeeper controls page.
- **Graphics** — mown-grass texture and two-tone stripes, corner arcs and penalty arcs, a patterned match ball, a cooler fill light and sharper 2048px shadows on desktop (phones keep a lighter 1024px shadow map and pixel ratio).

## Controls (live match)

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Move, relative to the chosen camera: side-on cameras keep `D` / right toward the opponent goal and `W` / up across the pitch; with End to End, `W` / up attacks and left and right move across the pitch |
| `Shift` | Sprint |
| `Space` | Pass (with ball) · lunge tackle / call for pass (without ball) |
| `V` or `Shift` + `Space` | Through ball into space |
| `F` hold, release | Normal shot — release in the green zone for a timed finish |
| `G` hold, release | Curve shot — bends around the keeper |
| `H` hold, release | Power shot — faster but less accurate |
| `T` hold, release | Chip shot — lofts over a rushing keeper |
| `F` tap | Slide tackle (without ball) · header or volley when the ball is in the air near you |
| `Q` | Switch player (Manager / Freeplay) |
| `Esc` / `P` | Pause |
| `M` | Sound on/off |
| `Space` / tap (during a replay) | Skip the goal replay to the kickoff |

On touch devices an on-screen stick appears bottom-left, with PASS / THRU / SHOOT / CURVE / POWER / CHIP / SLIDE / SWITCH buttons bottom-right. Push the stick to the edge to sprint. Hold any shot button and release in the green zone to time a finish. In Player Career the SWITCH button is hidden because you only control your pro.

The side-on cameras (Tele Broadcast, Broadcast, Tactical, Co-op, Classic, Dynamic and Pro) sit on the main stand (world -x) looking across the pitch. Screen-right is +z, so your team attacks to the right: `D` / right runs toward the opponent goal and `W` / up goes across the pitch (the touch stick uses the same directions). The camera pans with the ball, zooms in as play reaches either box and widens on tall phone screens, where it tracks the ball more tightly. **Pro** stays low and close on the player you control and swings ahead of the play. **End to End** sits high behind your goal, moves along the pitch with the ball and turns the controls with the camera: up attacks, left and right move across the pitch (keyboard and touch stick alike), and the pause tip reminds you. In landscape phones and tablets the HUD moves the player strip to the top-left so the pitch stays clear (hidden on very narrow landscape phones to keep the scoreboard clear). On a goal the camera cuts to a close-up of the scorer; after the celebration it cuts to the slow-motion goal replay from beside the goal, then back to your camera for the kickoff. The match HUD shows a TV live tag, the goal card, a timed-finish badge and the REPLAY badge with a **Skip** button, and on touch screens the buttons fade away during the celebration and the replay and come back for the kickoff.

## Saving

Progress is saved automatically in `localStorage` under `polyfc-save-v1` (manager career, player career, World Cup, settings, your player look, Personality and PlayStyles, Goalkeeper mode setup, Defender mode setup and freeplay setup).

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
    data/               clubs, nations, teams, rivalries, playstyles, origins, squads, gameplay presets, cameras, player look, traits (Personalities + PlayStyles)
    engine/             headless simulation, World Cup engine, national team engine, live 7-a-side match engine (match*.js), trait effects (trait-effects.js)
    ui/                 home, manager, career, national, worldcup, match HUD, character menu, shared parts
    three/              stadium, player models, character preview, match view
  tools/                headless smoke and balance scripts (Node)
```

## Dev checks

```bash
node tools/smoke.mjs match|manager|career|all   # headless engine + mode checks
node tools/check-sack.mjs                      # mid-season sacking review check
node tools/check-fc-features.mjs               # presets, shot types, keeper rushing, goal celebrations, goal replay, camera settings, character look, fouls/cards/penalties, Personality + PlayStyles, Goalkeeper mode and career, Goalkeeper attributes, live ratings, corners with headers/volleys, Defender mode
node tools/check-world-cup.mjs                 # World Cup draw, bracket, penalties, AP and saves
node tools/check-career-national.mjs           # Ballon d'Or, call-ups, continental cups, fame migration
SEEDS=2 MINUTES=4 node tools/style-matrix.mjs  # playstyle balance matrix
```

The live match engine (`src/engine/match*.js`) is independent of the browser and is also used for the instant "Sim Match" results, so live and simulated results feed the same league tables.
