// Home screen and Freeplay setup.

import { CLUBS, CLUB_IDS, CLUB_LIST, getRivalryBetween, prestigeStars } from '../data/clubs.js';
import { PLAYSTYLES, STYLE_ORDER, styleEdge } from '../data/playstyles.js';
import { DIFFICULTIES } from '../data/origins.js';
import { NATIONS } from '../data/nations.js';
import { GAMEPLAY_PRESETS, PRESET_ORDER, SHOT_TYPES, SHOT_TYPE_ORDER } from '../data/gameplay.js';
import { cameraType, normalizeCameraSettings } from '../data/cameras.js';
import { normalizeLook } from '../data/look.js';
import { computeTable } from '../engine/league.js';
import {
  crest, icon, stylePill, rivalryStrip, prestige, rivalryBadge, styleEdgeChip, esc, bar, emptyState,
} from './parts.js';

const DIFF_ORDER = ['casual', 'pro', 'legend'];

export function homeScreen(app) {
  const { save } = app;
  const mgr = save.manager && save.manager.status !== 'sacked' ? save.manager : null;
  const car = save.career;
  const wc = save.worldCup && NATIONS[save.worldCup.nationId] ? save.worldCup : null;

  const continueBtns = [];
  if (mgr) {
    const club = CLUBS[mgr.clubId];
    continueBtns.push(`<button class="btn btn-lime" data-action="open-manager">${icon('play', 16)} Continue Manager · ${esc(club.shortName)} <span class="btn-sub">S${mgr.season} R${mgr.round}</span></button>`);
  }
  if (car) {
    const club = CLUBS[car.pro.clubId];
    continueBtns.push(`<button class="btn ${mgr ? 'btn-ghost' : 'btn-lime'}" data-action="open-career">${icon('play', 16)} Continue Career · ${esc(car.pro.name)} <span class="btn-sub">S${car.season} · ${esc(club.code)}</span></button>`);
  }
  if (wc) {
    const wn = NATIONS[wc.nationId];
    const wcSub = wc.status === 'done' ? (wc.userFinish === 'champion' ? 'Champions' : 'Review') : `Group ${wc.userGroup} · MD${wc.round}`;
    continueBtns.push(`<button class="btn ${mgr || car ? 'btn-ghost' : 'btn-lime'}" data-action="open-worldcup">${icon('trophy', 16)} ${wc.status === 'done' ? 'World Cup' : `Continue World Cup · ${esc(wn.shortName)}`} <span class="btn-sub">${esc(wcSub)}</span></button>`);
  }

  const mgrCard = mgr
    ? `<div class="mode-cta-row">
        <button class="btn btn-lime btn-block" data-action="open-manager">${icon('play', 16)} Continue <span class="btn-sub">${esc(CLUBS[mgr.clubId].shortName)} · S${mgr.season} R${mgr.round}</span></button>
        <button class="btn btn-ghost btn-sm" data-action="new-manager" title="Start a new manager career">${icon('refresh', 15)} New</button>
      </div>`
    : `<button class="btn btn-lime btn-block" data-action="new-manager">${icon('whistle', 16)} ${save.manager?.status === 'sacked' ? 'Start a new manager career' : 'Take a job'}</button>
      ${save.manager?.status === 'sacked' ? `<p class="mode-note">Your last spell ended in dismissal. The boardroom door is still open elsewhere.</p>` : ''}`;

  const carCard = car
    ? `<div class="mode-cta-row">
        <button class="btn btn-lime btn-block" data-action="open-career">${icon('play', 16)} Continue <span class="btn-sub">${esc(car.pro.name)} · S${car.season}</span></button>
        <button class="btn btn-ghost btn-sm" data-action="new-career" title="Create a new player">${icon('refresh', 15)} New</button>
      </div>`
    : `<button class="btn btn-lime btn-block" data-action="new-career">${icon('shirt', 16)} Create your pro</button>`;

  const wcSub = wc
    ? (wc.status === 'done' ? (wc.userFinish === 'champion' ? 'Champions' : 'Review') : `Group ${wc.userGroup} · MD${wc.round}`)
    : '';
  const wcCard = wc
    ? `<div class="mode-cta-row">
        <button class="btn btn-lime btn-block" data-action="open-worldcup">${icon('play', 16)} Continue <span class="btn-sub">${esc(NATIONS[wc.nationId].shortName)} · ${esc(wcSub)}</span></button>
        <button class="btn btn-ghost btn-sm" data-action="new-worldcup" title="Start a new World Cup">${icon('refresh', 15)} New</button>
      </div>`
    : `<button class="btn btn-lime btn-block" data-action="new-worldcup">${icon('trophy', 16)} Enter the World Cup</button>`;

  return `<div class="home">
    <section class="home-hero">
      <div class="kicker"><span class="dot"></span> The Poly League · 7-a-side football</div>
      <h1>Seven-a-side.<br><em>Full drama.</em></h1>
      <p class="lede">Low-poly football with a soul. Take the dugout, live a wonderkid's story, lead a nation to the World Cup, or just kick off. Real tactics, manager ratings, playstyles and four fierce rivalries.</p>
      <div class="hero-actions">
        ${continueBtns.length ? continueBtns.join('') : `<button class="btn btn-lime" data-action="new-manager">${icon('whistle', 16)} Start your story</button><button class="btn btn-ghost" data-action="go-freeplay">${icon('ball', 16)} Quick freeplay</button>`}
      </div>
      <div class="hero-stats">
        <div><b>8</b><span>clubs</span></div>
        <div><b>16</b><span>nations</span></div>
        <div><b>6</b><span>playstyles</span></div>
        <div><b>4</b><span>rivalries</span></div>
        <div><b>14</b><span>rounds</span></div>
      </div>
    </section>

    <section class="mode-grid" aria-label="Game modes">
      <article class="mode-card mode-manager" style="--mc:#D7FF3F">
        <div class="mode-top"><span class="mode-ico">${icon('whistle', 24)}</span><span class="mode-kicker">Manager Mode</span></div>
        <h3>Pick a club.<br>Win the board.</h3>
        <p>Five ratings decide your fate: board, fans, tactics, man-management and media. Train the squad, talk them up and bend the season your way.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} Manager rating, grade & board confidence</li>
          <li>${icon('check', 14)} Six playstyles with familiarity growth</li>
          <li>${icon('check', 14)} Derby heat and bragging rights</li>
          <li>${icon('check', 14)} Season reviews and boardroom pressure</li>
        </ul>
        <div class="mode-cta">${mgrCard}</div>
      </article>

      <article class="mode-card mode-career" style="--mc:#FF6A4A">
        <div class="mode-top"><span class="mode-ico">${icon('shirt', 24)}</span><span class="mode-kicker">Player Career</span></div>
        <h3>From the docks<br>to the crown.</h3>
        <p>Build a pro from one of four origins. Live a three-chapter backstory, chase the Ballon d'Or and lead your national team at World Cups and continental cups.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} Four origins with full backstories</li>
          <li>${icon('check', 14)} Ballon d'Or race at 89+ OVR — win 500+ reputation and fan love</li>
          <li>${icon('check', 14)} Pick your nation: World Cup every 4 years, your continent's cup 2 years later</li>
          <li>${icon('check', 14)} Attribute points, traits, rival, decisions & transfer offers</li>
        </ul>
        <div class="mode-cta">${carCard}</div>
      </article>

      <article class="mode-card mode-worldcup" style="--mc:#FFC24A">
        <div class="mode-top"><span class="mode-ico">${icon('trophy', 24)}</span><span class="mode-kicker">World Cup</span></div>
        <h3>Sixteen nations.<br>One trophy.</h3>
        <p>Pick your country and lead them through the group stage, the quarter-finals, the semi-finals and the final. Play or simulate every match and build a stronger squad as you go.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} 16 national teams in four seeded groups</li>
          <li>${icon('check', 14)} Group stage, quarter-finals, semi-finals and final</li>
          <li>${icon('check', 14)} Earn attribute points and upgrade your players</li>
          <li>${icon('check', 14)} Penalty shootouts and a full knockout bracket</li>
        </ul>
        <div class="mode-cta">${wcCard}</div>
      </article>

      <article class="mode-card mode-freeplay" style="--mc:#68D8FF">
        <div class="mode-top"><span class="mode-ico">${icon('ball', 24)}</span><span class="mode-kicker">Freeplay</span></div>
        <h3>Straight to<br>the whistle.</h3>
        <p>Choose any two clubs, pick your playstyle and difficulty, then play. No table, no pressure, just the game.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} Any club against any club</li>
          <li>${icon('check', 14)} 2 to 6 minute matches with FC-style cameras, goal replays and celebrations</li>
          <li>${icon('check', 14)} Casual, Pro or Legend opponents</li>
          <li>${icon('check', 14)} Keyboard or touch controls</li>
        </ul>
        <div class="mode-cta"><button class="btn btn-lime btn-block" data-action="go-freeplay">${icon('ball', 16)} Set up a match</button></div>
      </article>

      <article class="mode-card mode-gk" style="--mc:#B8A6FF">
        <div class="mode-top"><span class="mode-ico">${icon('glove', 24)}</span><span class="mode-kicker">Goalkeeper Mode</span></div>
        <h3>Be the last<br>line of defence.</h3>
        <p>A close camera behind your goal, your gloves on the line, and a second stick on the right that sets the direction you save. Save the shot, then start the attack.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} Player camera focused on your keeper, not the TV broadcast</li>
          <li>${icon('check', 14)} Right save stick: push towards the ball to dive and reach further</li>
          <li>${icon('check', 14)} Fouls, yellow cards, red cards and penalties at both ends</li>
          <li>${icon('check', 14)} Your Personality and Goalkeeping PlayStyles work in goal</li>
        </ul>
        <div class="mode-cta"><button class="btn btn-lime btn-block" data-action="go-gk">${icon('glove', 16)} Go in goal</button></div>
      </article>

      <article class="mode-card def" style="--mc:#6FE3A1">
        <div class="mode-top"><span class="mode-ico">${icon('shield', 24)}</span><span class="mode-kicker">Defender Mode</span></div>
        <h3>Hold the line.<br>Win the duel.</h3>
        <p>You control your club's best defender while your team-mates are AI. The opponent is stronger here, so read the danger, win your tackles and keep your shape.</p>
        <ul class="mode-list">
          <li>${icon('check', 14)} Legend difficulty and a +6 boost for the opponent</li>
          <li>${icon('check', 14)} Your rating rises with every tackle you win</li>
          <li>${icon('check', 14)} Out of position or conceded goal? Your rating drops</li>
          <li>${icon('check', 14)} Your Personality and PlayStyles apply to your defender</li>
        </ul>
        <div class="mode-cta"><button class="btn btn-lime btn-block" data-action="go-def">${icon('shield', 16)} Stand at the back</button></div>
      </article>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>${icon('swords', 20)} The four grudge matches</h2><p>Rivalry heat rises every time the clubs meet. Bragging rights live longer than league points.</p></div>
      <div class="rivalry-strip">${rivalryStrip()}</div>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>${icon('board', 20)} Six ways to play</h2><p>Every playstyle changes how your AI team moves, presses, passes and shoots — in the table and on the pitch.</p></div>
      <div class="style-strip">
        ${STYLE_ORDER.map((id) => {
          const s = PLAYSTYLES[id];
          return `<div class="style-mini" style="--sc:${s.color}">
            <span class="style-ico">${icon(s.icon, 20)}</span>
            <b>${esc(s.name)}</b>
            <span class="style-title">${esc(s.title)}</span>
            <p>${esc(s.tagline)}</p>
          </div>`;
        }).join('')}
      </div>
    </section>

    <footer class="home-foot">
      <span>${icon('ball', 14)} POLYFC · a self-contained low-poly football game</span>
      <span>Progress saves automatically in this browser.</span>
    </footer>
  </div>`;
}

// ---------------------------------------------------------------------------
// Goalkeeper mode setup
// ---------------------------------------------------------------------------

export function gkState(app) {
  const g = app.save.gk ?? {};
  const clubId = CLUBS[g.clubId] ? g.clubId : 'liverpool';
  let oppId = CLUBS[g.oppId] && g.oppId !== clubId ? g.oppId : CLUB_IDS.find((id) => id !== clubId) ?? 'man-utd';
  const minutes = [2, 3, 4, 6].includes(Number(g.minutes)) ? Number(g.minutes) : 4;
  const difficultyId = DIFFICULTIES[g.difficultyId] ? g.difficultyId : 'pro';
  return { clubId, oppId, minutes, difficultyId };
}

export function gkSetupScreen(app) {
  const gk = gkState(app);
  const club = CLUBS[gk.clubId];
  const opp = CLUBS[gk.oppId];
  const diff = DIFFICULTIES[gk.difficultyId];
  const tile = (c, selected, action, otherId) => {
    const isOther = c.id === otherId;
    return `<button class="club-tile ${selected ? 'selected' : ''} ${isOther ? 'is-other' : ''}" data-action="${action}" data-club="${c.id}" title="${isOther ? 'Swap sides' : `Pick ${c.shortName}`}">
      ${crest(c.id, 44)}
      <span class="club-tile-body">
        <b>${esc(c.shortName)}</b>
        <span class="club-tile-sub">${esc(c.nickname)}</span>
        <span class="club-tile-meta">${stylePill(c.playstyle)}</span>
      </span>
      ${selected ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
    </button>`;
  };
  return `<div class="setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">Goalkeeper mode</div>
        <h1>Take the gloves</h1>
        <p class="page-sub">You control only your goalkeeper. The camera sits behind your goal and follows you, and the save stick on the right sets the direction you dive.</p>
      </div>
    </div>
    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('home', 18)} Your club</h2><span class="panel-hint">${esc(club.stadium)} · ${esc(club.motto)}</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => tile(c, c.id === gk.clubId, 'gk-club', gk.oppId)).join('')}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>${icon('swords', 18)} Opponent</h2><span class="panel-hint">${esc(opp.managerAI.name)} · ${esc(opp.stadium)}</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => tile(c, c.id === gk.oppId, 'gk-opp', gk.clubId)).join('')}</div>
        </section>
      </div>
      <aside class="setup-side">
        <div class="match-card panel">
          <div class="match-card-teams">
            <div class="mc-team"><span class="mc-tag">You</span>${crest(club.id, 76)}<b>${esc(club.shortName)}</b><span class="mc-code">${esc(club.code)}</span></div>
            <span class="mc-vs">${icon('swords', 18)}</span>
            <div class="mc-team"><span class="mc-tag ghost">Opponent</span>${crest(opp.id, 76)}<b>${esc(opp.shortName)}</b><span class="mc-code">${esc(opp.code)}</span></div>
          </div>
          <div class="gk-howto">
            <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>move the keeper inside the box</span></div>
            <div><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> <span>dive: the direction you save · up = high, down = low</span></div>
            <div><span class="gk-stick-chip">SAVE stick</span> <span>same job on a phone, on the right of the screen</span></div>
            <div><kbd>Space</kbd> <span>roll the ball out</span> · <kbd>F</kbd> <span>punt it clear</span></div>
          </div>

          <div class="opt-block">
            <label class="opt-label">Difficulty</label>
            <div class="seg">${DIFF_ORDER.map((id) => `<button class="seg-btn ${gk.difficultyId === id ? 'selected' : ''}" data-action="gk-diff" data-value="${id}">${esc(DIFFICULTIES[id].name)}</button>`).join('')}</div>
            <p class="opt-desc">${esc(diff.desc)}</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Match length</label>
            <div class="seg">${[2, 3, 4, 6].map((m) => `<button class="seg-btn ${gk.minutes === m ? 'selected' : ''}" data-action="gk-min" data-value="${m}">${m} min</button>`).join('')}</div>
            <p class="opt-desc">Real-time minutes. A 4-minute match is the full PolyFC experience.</p>
          </div>

          <div class="trait-note">${icon('spark', 13)} Your character's Personality and Goalkeeping PlayStyles (Far Reach, Footwork, Rush Out and more) apply to your keeper. Change them in the shirt button at the top of the screen.</div>
          <button class="btn btn-lime btn-xl btn-block" data-action="gk-start">${icon('glove', 18)} Take your place in goal</button>
        </div>
      </aside>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Defender mode setup
// ---------------------------------------------------------------------------

export function defState(app) {
  const d = app.save.def ?? {};
  const clubId = CLUBS[d.clubId] ? d.clubId : 'liverpool';
  let oppId = CLUBS[d.oppId] && d.oppId !== clubId ? d.oppId : (clubId !== 'man-utd' ? 'man-utd' : 'liverpool');
  const minutes = [2, 3, 4, 6].includes(Number(d.minutes)) ? Number(d.minutes) : 4;
  return { clubId, oppId, minutes };
}

export function defSetupScreen(app) {
  const df = defState(app);
  const club = CLUBS[df.clubId];
  const opp = CLUBS[df.oppId];
  const tile = (c, selected, action, otherId) => {
    const isOther = c.id === otherId;
    return `<button class="club-tile ${selected ? 'selected' : ''} ${isOther ? 'is-other' : ''}" data-action="${action}" data-club="${c.id}" title="${isOther ? 'Swap sides' : `Pick ${c.shortName}`}">
      ${crest(c.id, 44)}
      <span class="club-tile-body">
        <b>${esc(c.shortName)}</b>
        <span class="club-tile-sub">${esc(c.nickname)}</span>
        <span class="club-tile-meta">${stylePill(c.playstyle)}</span>
      </span>
      ${selected ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
    </button>`;
  };
  return `<div class="setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">Defender mode</div>
        <h1>Hold the line</h1>
        <p class="page-sub">You control your club's best defender while the rest of your team is AI. The opponent is stronger in this mode: Legend difficulty and a +6 squad boost.</p>
      </div>
    </div>
    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('home', 18)} Your club</h2><span class="panel-hint">${esc(club.stadium)} · ${esc(club.motto)}</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => tile(c, c.id === df.clubId, 'def-club', df.oppId)).join('')}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>${icon('swords', 18)} Opponent</h2><span class="panel-hint">${esc(opp.managerAI.name)} · ${esc(opp.stadium)}</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => tile(c, c.id === df.oppId, 'def-opp', df.clubId)).join('')}</div>
        </section>
      </div>
      <aside class="setup-side">
        <div class="match-card panel">
          <div class="match-card-teams">
            <div class="mc-team"><span class="mc-tag">You</span>${crest(club.id, 76)}<b>${esc(club.shortName)}</b><span class="mc-code">${esc(club.code)}</span></div>
            <span class="mc-vs">${icon('swords', 18)}</span>
            <div class="mc-team"><span class="mc-tag ghost">Opponent</span>${crest(opp.id, 76)}<b>${esc(opp.shortName)}</b><span class="mc-code">${esc(opp.code)}</span></div>
          </div>
          <div class="gk-howto">
            <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>move your defender</span> · <kbd>Shift</kbd> sprint</div>
            <div><kbd>Space</kbd> <span>lunge tackle</span> · tap <kbd>F</kbd> <span>slide tackle</span></div>
            <div><kbd>Space</kbd> <span>call for the pass when a team-mate has the ball</span></div>
            <div><kbd>V</kbd> <span>through ball</span> · hold <kbd>F</kbd> <span>shoot when you get forward</span></div>
          </div>

          <div class="opt-block">
            <label class="opt-label">Opponent strength</label>
            <div class="seg"><button class="seg-btn selected" type="button" disabled>Legend · +6 squad boost</button></div>
            <p class="opt-desc">The other team is faster, sharper and stronger than usual. Your AI team-mates stay at normal strength.</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Match length</label>
            <div class="seg">${[2, 3, 4, 6].map((m) => `<button class="seg-btn ${df.minutes === m ? 'selected' : ''}" data-action="def-min" data-value="${m}">${m} min</button>`).join('')}</div>
            <p class="opt-desc">Real-time minutes. A 4-minute match is the full PolyFC experience.</p>
          </div>

          <div class="trait-note">${icon('spark', 13)} Win a tackle and your rating goes up. Drift out of your defensive spot or concede a goal and it goes down. In the air from a corner? Press a shoot key for a header or volley. Your Personality and PlayStyles apply to your defender.</div>
          <button class="btn btn-lime btn-xl btn-block" data-action="def-start">${icon('shield', 18)} Take your place at the back</button>
        </div>
      </aside>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Freeplay setup
// ---------------------------------------------------------------------------
export function freeplayState(app) {
  const fp = app.save.freeplay;
  const club = CLUBS[fp.clubId] ?? CLUBS.liverpool;
  let oppId = fp.oppId;
  if (!CLUBS[oppId] || oppId === club.id) oppId = CLUB_IDS.find((id) => id !== club.id) ?? 'man-utd';
  const styleId = fp.styleId && PLAYSTYLES[fp.styleId] ? fp.styleId : club.playstyle;
  const difficultyId = DIFFICULTIES[fp.difficultyId] ? fp.difficultyId : 'pro';
  const minutes = [2, 3, 4, 6].includes(Number(fp.minutes)) ? Number(fp.minutes) : 4;
  const preset = GAMEPLAY_PRESETS[fp.preset] ? fp.preset : 'competitive';
  return { clubId: club.id, oppId, styleId, useDna: !fp.styleId, difficultyId, minutes, preset };
}

export function freeplaySetupScreen(app) {
  const fp = freeplayState(app);
  const club = CLUBS[fp.clubId];
  const opp = CLUBS[fp.oppId];
  const style = PLAYSTYLES[fp.styleId];
  const diff = DIFFICULTIES[fp.difficultyId];
  const preset = GAMEPLAY_PRESETS[fp.preset] ?? GAMEPLAY_PRESETS.competitive;
  const rivalry = getRivalryBetween(club.id, opp.id);
  const edge = styleEdge(fp.styleId, opp.playstyle);
  const oppStyle = PLAYSTYLES[opp.playstyle];
  const shotKeys = SHOT_TYPE_ORDER
    .map((id) => `<kbd>${SHOT_TYPES[id].key}</kbd> ${id === 'normal' ? 'shoot' : SHOT_TYPES[id].id}`)
    .join(' · ');
  const cam = normalizeCameraSettings(app.save.settings.camera);
  const camType = cameraType(cam.type);
  const foot = normalizeLook(app.save.look).foot;

  const clubTile = (c, selected, action, otherId) => {
    const isOther = c.id === otherId;
    return `<button class="club-tile ${selected ? 'selected' : ''} ${isOther ? 'is-other' : ''}" data-action="${action}" data-club="${c.id}" title="${isOther ? 'Swap sides' : `Pick ${c.shortName}`}">
      ${crest(c.id, 44)}
      <span class="club-tile-body">
        <b>${esc(c.shortName)}</b>
        <span class="club-tile-sub">${esc(c.nickname)}</span>
        <span class="club-tile-meta">${stylePill(c.playstyle)}</span>
      </span>
      ${selected ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
    </button>`;
  };

  return `<div class="setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">Freeplay</div>
        <h1>Set up your match</h1>
        <p class="page-sub">Pick two clubs, choose how you want to play, then kick off. Nothing is saved to a league — only the final score matters.</p>
      </div>
    </div>

    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('home', 18)} Your club</h2><span class="panel-hint">${esc(club.stadium)} · ${esc(club.motto)}</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => clubTile(c, c.id === fp.clubId, 'fp-club', fp.oppId)).join('')}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('swords', 18)} Opponent</h2><span class="panel-hint">${esc(opp.managerAI.name)} · ${esc(oppStyle.name)} specialist</span></div>
          <div class="club-grid">${CLUB_LIST.map((c) => clubTile(c, c.id === fp.oppId, 'fp-opp', fp.clubId)).join('')}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('board', 18)} Your playstyle</h2><span class="panel-hint">${fp.useDna ? `${esc(club.shortName)} DNA: ${esc(PLAYSTYLES[club.playstyle].name)}` : `Custom: ${esc(style.name)}`}</span></div>
          <div class="chip-grid">
            <button class="style-chip ${fp.useDna ? 'selected' : ''}" data-action="fp-style" data-style="">
              <span class="chip-ico">${icon('spark', 16)}</span><b>Club DNA</b><small>${esc(PLAYSTYLES[club.playstyle].name)}</small>
            </button>
            ${STYLE_ORDER.map((id) => {
              const s = PLAYSTYLES[id];
              return `<button class="style-chip ${!fp.useDna && fp.styleId === id ? 'selected' : ''}" data-action="fp-style" data-style="${id}" style="--sc:${s.color}">
                <span class="chip-ico">${icon(s.icon, 16)}</span><b>${esc(s.name)}</b><small>${esc(s.title)}</small>
              </button>`;
            }).join('')}
          </div>
          <div class="style-detail" style="--sc:${style.color}">
            <div class="style-detail-head"><span class="style-ico">${icon(style.icon, 20)}</span><b>${esc(style.name)}</b><span class="style-title">“${esc(style.tagline)}”</span></div>
            <p>${esc(style.description)}</p>
            <div class="style-tags">
              <span class="tagline-tag good">Beats ${style.beats.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
              <span class="tagline-tag bad">Struggles vs ${style.losesTo.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
              <span class="tagline-tag">Boosts ${style.boosts.map((b) => esc(b)).join(' + ')}</span>
            </div>
          </div>
        </section>
      </div>

      <aside class="setup-side">
        <div class="match-card panel">
          <div class="match-card-teams">
            <div class="mc-team"><span class="mc-tag">You</span>${crest(club.id, 76)}<b>${esc(club.shortName)}</b><span class="mc-code">${esc(club.code)}</span></div>
            <span class="mc-vs">${icon('swords', 18)}</span>
            <div class="mc-team"><span class="mc-tag ghost">Opponent</span>${crest(opp.id, 76)}<b>${esc(opp.shortName)}</b><span class="mc-code">${esc(opp.code)}</span></div>
          </div>
          ${rivalry ? `<div class="mc-rivalry">${rivalryBadge(rivalry)}<span>${esc(rivalry.tagline)}</span></div>` : ''}
          <div class="mc-matchup">
            <div class="mc-styles">${stylePill(fp.styleId)}<span class="mc-vs-small">vs</span>${stylePill(opp.playstyle)}</div>
            ${styleEdgeChip(edge)}
            <p class="mc-note">${opp.shortName} play ${esc(oppStyle.name)}${rivalry ? ' — and this one means more than three points.' : '. Their AI uses the same tactics as in the league.'}</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Difficulty</label>
            <div class="seg">${DIFF_ORDER.map((id) => `<button class="seg-btn ${fp.difficultyId === id ? 'selected' : ''}" data-action="fp-diff" data-value="${id}">${esc(DIFFICULTIES[id].name)}</button>`).join('')}</div>
            <p class="opt-desc">${esc(diff.desc)}</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Match length</label>
            <div class="seg">${[2, 3, 4, 6].map((m) => `<button class="seg-btn ${fp.minutes === m ? 'selected' : ''}" data-action="fp-min" data-value="${m}">${m} min</button>`).join('')}</div>
            <p class="opt-desc">Real-time minutes. A 4-minute match is the full PolyFC experience.</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Gameplay preset</label>
            <div class="seg">${PRESET_ORDER.map((id) => `<button class="seg-btn ${fp.preset === id ? 'selected' : ''}" data-action="fp-preset" data-value="${id}">${esc(GAMEPLAY_PRESETS[id].name)}</button>`).join('')}</div>
            <p class="opt-desc"><b>${esc(preset.tagline)}.</b> ${esc(preset.desc)}</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Camera</label>
            <div class="cam-setup-row">
              <span class="cam-setup-val"><b>${esc(camType.name)}</b><small>${cam.custom ? 'Custom settings' : 'Default settings'}</small></span>
              <button class="btn btn-ghost btn-sm" data-action="open-camera" data-from="setup">${icon('tv', 14)} Change</button>
            </div>
            <p class="opt-desc">${esc(camType.desc)} You can also change the camera from the pause menu in any match.</p>
          </div>

          <div class="opt-block">
            <label class="opt-label">Dominant foot</label>
            <div class="seg">
              <button class="seg-btn ${foot !== 'left' ? 'selected' : ''}" data-action="fp-foot" data-value="right">Right foot</button>
              <button class="seg-btn ${foot === 'left' ? 'selected' : ''}" data-action="fp-foot" data-value="left">Left foot</button>
            </div>
            <p class="opt-desc">Your character's kicking foot. On free kicks the side you draw to picks the inside or outside of the foot: ${foot === 'left' ? 'right = outside, left = inside' : 'left = outside, right = inside'}. Draw both ways for a knuckleball.</p>
          </div>

          <div class="controls-mini">
            <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows <span>move</span></div>
            <div><kbd>Shift</kbd> <span>sprint</span> · <kbd>Space</kbd> <span>pass / tackle</span></div>
            <div><kbd>V</kbd> or <kbd>Shift</kbd>+<kbd>Space</kbd> <span>through ball</span></div>
            <div>${shotKeys}</div>
            <div>Hold a shot key, release in green <span>timed finish</span> · tap <kbd>F</kbd> <span>slide</span> · <kbd>Q</kbd> <span>switch</span></div>
            <div><kbd>Esc</kbd> <span>pause</span> · On phones, use the on-screen stick and buttons</div>
          </div>

          <button class="btn btn-lime btn-xl btn-block" data-action="start-freeplay">${icon('play', 18)} Kick off</button>
        </div>
      </aside>
    </div>
  </div>`;
}
