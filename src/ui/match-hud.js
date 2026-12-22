// Live match HUD: scoreboard, active player card, charge bar, commentary
// ticker, minimap, touch controls and the pause / halftime / freeplay modals.

import { CLUBS } from '../data/clubs.js';
import { FIELD } from '../engine/match-helpers.js';
import { TIMED_ZONE } from '../data/gameplay.js';
import { crest, icon, esc, statCompare, rivalryBadge } from './parts.js';

const $ = (id) => document.getElementById(id);
const ROLE_LONG = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };

function isCoarsePointer() {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

function keysHint(m) {
  const pro = m?.mode === 'career' || m?.mode === 'national' || m?.userControl === 'pro';
  return `
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Esc</kbd> pause</div>
        <div><kbd>Space</kbd> pass / tackle${pro ? ' / call' : ' · <kbd>Q</kbd> switch'}</div>
        <div><kbd>V</kbd> through · <kbd>F</kbd> hold shoot (green = timed) · tap slide</div>`;
}

export function mountHud(app) {
  const root = $('hud-root');
  if (!root) return;
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-score">
        <span class="hs-team home"><span class="hs-crest" id="hud-crest-h"></span><b id="hud-name-h">HOME</b></span>
        <span class="hs-nums"><span id="hud-score">0</span><i>–</i><span id="hud-score-a">0</span></span>
        <span class="hs-team away"><b id="hud-name-a">AWAY</b><span class="hs-crest" id="hud-crest-a"></span></span>
        <span class="hs-clock"><b id="hud-clock">0'</b><small id="hud-half">1st half</small></span>
      </div>
      <div class="hud-tools">
        <span class="hud-mode" id="hud-mode"></span>
        <button class="hud-btn" data-action="hud-sound" id="hud-sound" aria-label="Toggle sound">${icon('sound', 18)}</button>
        <button class="hud-btn" data-action="toggle-pause" aria-label="Pause">${icon('pause', 18)}</button>
      </div>
    </div>

    <div class="hud-commentary" id="hud-commentary" aria-live="polite"></div>
    <div class="hud-banner" id="hud-banner"></div>

    <div class="hud-bottom">
      <div class="hud-player" id="hud-player">
        <div class="hp-top">
          <span class="hp-num" id="hud-pnum">9</span>
          <div class="hp-id"><b id="hud-pname">—</b><small id="hud-prole">—</small></div>
          <span class="hp-rating" id="hud-prating">6.0</span>
        </div>
        <div class="hp-stamina"><span>Stamina</span><div class="hp-bar"><i id="hud-stamina"></i></div></div>
        <div class="hp-tags" id="hud-ptags"></div>
      </div>

      <div class="hud-mini-wrap"><canvas id="hud-mini" width="132" height="200" aria-label="Minimap"></canvas></div>

      <div class="hud-keys" id="hud-keys">${keysHint(app.match)}</div>
    </div>

    <div class="hud-charge" id="hud-charge">
      <span id="hud-charge-label">Shot power</span>
      <div class="hc-bar"><i id="hud-charge-fill"></i><b class="hc-zone" aria-hidden="true"></b></div>
    </div>

    <div class="hud-touch" id="hud-touch">
      <div class="touch-stick" id="touch-stick" role="group" aria-label="Move"><div class="touch-knob" id="touch-knob"></div></div>
      <div class="touch-btns">
        <button class="tbtn tbtn-switch" data-touch="switch" aria-label="Switch player">SWITCH</button>
        <button class="tbtn tbtn-through" data-touch="through" aria-label="Through ball">THRU</button>
        <button class="tbtn tbtn-slide" data-touch="slide" aria-label="Slide tackle">SLIDE</button>
        <button class="tbtn tbtn-pass" data-touch="pass" aria-label="Pass, tackle or call for the ball">PASS</button>
        <button class="tbtn tbtn-shoot" data-touch="shoot" aria-label="Hold to shoot, release in the green zone">SHOOT</button>
      </div>
    </div>
  `;

  const refs = {
    score: $('hud-score'), scoreA: $('hud-score-a'), clock: $('hud-clock'), half: $('hud-half'),
    nameH: $('hud-name-h'), nameA: $('hud-name-a'), crestH: $('hud-crest-h'), crestA: $('hud-crest-a'),
    mode: $('hud-mode'), commentary: $('hud-commentary'), banner: $('hud-banner'),
    player: $('hud-player'), pnum: $('hud-pnum'), pname: $('hud-pname'), prole: $('hud-prole'),
    prating: $('hud-prating'), stamina: $('hud-stamina'), ptags: $('hud-ptags'),
    charge: $('hud-charge'), chargeFill: $('hud-charge-fill'), chargeLabel: $('hud-charge-label'), sound: $('hud-sound'),
    mini: $('hud-mini'), keys: $('hud-keys'), touch: $('hud-touch'), stick: $('touch-stick'), knob: $('touch-knob'),
  };
  app.hudRefs = refs;

  // -------------------------------------------------------------------------
  // Touch controls
  // -------------------------------------------------------------------------
  const coarse = isCoarsePointer();
  root.classList.toggle('touch-on', coarse);
  app.touch = { active: false, id: null, mx: 0, mz: 0 };
  const inp = app.input;

  const resetStick = () => {
    app.touch.active = false; app.touch.id = null; app.touch.mx = 0; app.touch.mz = 0;
    if (refs.knob) refs.knob.style.transform = 'translate(0px, 0px)';
  };

  const stickMove = (e) => {
    if (!app.touch.active || (app.touch.id !== null && e.pointerId !== app.touch.id)) return;
    const r = refs.stick.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = r.width * 0.36;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    if (refs.knob) refs.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const nx = dx / max;
    const ny = dy / max;
    const dead = 0.16;
    // The camera faces +z, so screen-right is world -x. Map the stick's right
    // (and left) to the engine's world axes so it matches what you see.
    app.touch.mx = Math.abs(nx) < dead ? 0 : -nx;
    app.touch.mz = Math.abs(ny) < dead ? 0 : -ny; // screen up = forward (+z)
  };

  if (refs.stick) {
    refs.stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (app.touch.active) return; // ignore a second finger on the stick
      app.touch.active = true;
      app.touch.id = e.pointerId;
      try { refs.stick.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      stickMove(e);
    });
    refs.stick.addEventListener('pointermove', stickMove);
    const end = () => resetStick();
    refs.stick.addEventListener('pointerup', end);
    refs.stick.addEventListener('pointercancel', end);
    refs.stick.addEventListener('lostpointercapture', end);
  }

  const touchButtons = root.querySelectorAll('[data-touch]');
  const setBtnOn = (btn, on) => btn.classList.toggle('down', on);
  touchButtons.forEach((btn) => {
    const kind = btn.dataset.touch;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!inp) return;
      setBtnOn(btn, true);
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (kind === 'pass') inp.passEdge = true;
      else if (kind === 'through') inp.throughEdge = true;
      else if (kind === 'switch') inp.switchEdge = true;
      else if (kind === 'slide') inp.shootDownEdge = true;
      else if (kind === 'shoot') { inp.shootHeld = true; inp.shootDownEdge = true; }
    });
    const up = (e) => {
      e.preventDefault();
      setBtnOn(btn, false);
      if (!inp) return;
      if (kind === 'shoot' && inp.shootHeld) { inp.shootHeld = false; inp.shootUpEdge = true; }
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', (e) => { if (e.buttons) up(e); });
  });

  // Initialize the static parts for the pending match.
  syncStatic(app);
}

/** Fill the static (per-match) HUD labels before the kickoff. */
export function syncStatic(app) {
  const refs = app.hudRefs;
  const m = app.match;
  if (!refs || !m) return;
  const home = m.isHome ? m.userClub : m.oppClub;
  const away = m.isHome ? m.oppClub : m.userClub;
  const userSide = m.isHome ? 'home' : 'away';
  refs.nameH.textContent = home.code || home.shortName;
  refs.nameA.textContent = away.code || away.shortName;
  refs.crestH.innerHTML = crest(home.id, 30);
  refs.crestA.innerHTML = crest(away.id, 30);
  refs.mode.textContent = m.label;
  refs.sound.innerHTML = icon(app.save.settings.sound ? 'sound' : 'mute', 18);
  refs.commentary.innerHTML = '';
  refs.player.dataset.side = userSide;
  refs.banner.className = 'hud-banner';
  refs.banner.innerHTML = '';
  // Player Career controls only the pro, so SWITCH has nothing to do.
  $('hud-root')?.classList.toggle('is-career', m.userControl === 'pro');
  if (refs.keys) refs.keys.innerHTML = keysHint(m);
  if (refs.knob) refs.knob.style.transform = 'translate(0px, 0px)';
  refs.touch?.querySelectorAll('.tbtn.down').forEach((btn) => btn.classList.remove('down'));
  refs.charge?.classList.remove('show', 'perfect');
}

function setText(el, txt) {
  if (el && el.textContent !== txt) el.textContent = txt;
}

export function updateHud(app, dt) {
  const refs = app.hudRefs;
  const m = app.match;
  if (!refs || !m || !m.engine) return;
  const eng = m.engine;

  setText(refs.score, String(eng.teams[0].score));
  setText(refs.scoreA, String(eng.teams[1].score));
  const minute = Math.max(1, eng.getMinute());
  setText(refs.clock, `${minute}'`);
  setText(refs.half, eng.phase === 'fulltime' ? 'Full-time' : eng.half === 1 ? '1st half' : '2nd half');

  const p = eng.activePlayer();
  if (p) {
    setText(refs.pnum, String(p.number));
    setText(refs.pname, p.name);
    const roleLong = ROLE_LONG[p.role] || p.role;
    const posLabel = p.isPro
      ? (m.proPosLabel || roleLong)
      : (p.pos && p.pos !== p.role ? p.pos : roleLong);
    setText(refs.prole, p.isPro ? `${posLabel} · You` : posLabel);
    setText(refs.prating, Number(p.rating).toFixed(1));
    refs.player.classList.toggle('is-pro', !!p.isPro);
    const stPct = Math.max(0, Math.min(100, (p.stamina / (p.staminaMax || 100)) * 100));
    if (refs.stamina) {
      refs.stamina.style.width = `${stPct.toFixed(1)}%`;
      refs.stamina.style.background = stPct > 55 ? '#D7FF3F' : stPct > 28 ? '#FFC24A' : '#FF6A4A';
    }
    const tags = [];
    if (p.stats.goals) tags.push(`<span class="hp-tag goal">${icon('ball', 11)} ${p.stats.goals} goal${p.stats.goals === 1 ? '' : 's'}</span>`);
    if (p.stats.assists) tags.push(`<span class="hp-tag">${p.stats.assists} assist${p.stats.assists === 1 ? '' : 's'}</span>`);
    if (p.stats.saves) tags.push(`<span class="hp-tag">${p.stats.saves} save${p.stats.saves === 1 ? '' : 's'}</span>`);
    if (p.isPro && p.stats.shotsOnTarget) tags.push(`<span class="hp-tag">${p.stats.shotsOnTarget} on target</span>`);
    if (p.stunTimer > 0) tags.push('<span class="hp-tag warn">Stunned</span>');
    if (p.sprinting) tags.push('<span class="hp-tag sprint">Sprinting</span>');
    const html = tags.join('');
    if (refs.ptags && refs.ptags.dataset.h !== html) { refs.ptags.innerHTML = html; refs.ptags.dataset.h = html; }
  }

  // Shot charge bar with the green timed-finish window.
  const charge = eng.userCharge || 0;
  if (refs.charge) {
    const perfect = charge >= TIMED_ZONE.min && charge <= TIMED_ZONE.max;
    refs.charge.classList.toggle('show', charge > 0.02 && eng.phase === 'play');
    refs.charge.classList.toggle('perfect', perfect && eng.phase === 'play');
    if (refs.chargeFill) refs.chargeFill.style.width = `${Math.min(100, charge * 100).toFixed(0)}%`;
    setText(refs.chargeLabel, perfect ? 'Timed finish — release!' : 'Shot power');
  }

  drawMinimap(app, eng);

  // Fade commentary entries older than 7 seconds.
  const now = performance.now();
  const items = refs.commentary?.querySelectorAll('.hud-cm') ?? [];
  items.forEach((el) => {
    if (now - Number(el.dataset.t || 0) > 7000) el.classList.add('old');
  });
}

// ---------------------------------------------------------------------------
// Minimap
// ---------------------------------------------------------------------------

function drawMinimap(app, eng) {
  const cv = app.hudRefs?.mini;
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const w = cv.width;
  const h = cv.height;
  const m = 9;
  const pw = w - m * 2;
  const ph = h - m * 2;
  const hw = FIELD.halfW;
  const hl = FIELD.halfL;
  const X = (x) => m + ((x + hw) / (2 * hw)) * pw;
  const Y = (z) => h - m - ((z + hl) / (2 * hl)) * ph;

  ctx.clearRect(0, 0, w, h);
  // Pitch
  ctx.fillStyle = 'rgba(9, 30, 21, 0.86)';
  roundRect(ctx, m - 2, m - 2, pw + 4, ph + 4, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(36, 92, 60, 0.55)';
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 0) ctx.fillRect(m, m + (i / 6) * ph, pw, ph / 6);
  }
  ctx.strokeStyle = 'rgba(215, 255, 63, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(m, m, pw, ph);
  ctx.beginPath();
  ctx.moveTo(m, m + ph / 2);
  ctx.lineTo(m + pw, m + ph / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m + pw / 2, m + ph / 2, pw * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  // Boxes at both ends
  const bw = pw * 0.5;
  const bd = ph * 0.15;
  ctx.strokeRect(m + (pw - bw) / 2, m, bw, bd);
  ctx.strokeRect(m + (pw - bw) / 2, m + ph - bd, bw, bd);

  // Team dots
  for (const p of eng.players) {
    const px = X(p.x);
    const py = Y(p.z);
    if (p.isActive) {
      ctx.beginPath();
      ctx.arc(px, py, 5.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 5.6, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(px, py, p.isGK ? 2.6 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = p.isPro ? '#FFFFFF' : p.teamIndex === 0 ? '#D7FF3F' : '#FF6A4A';
    ctx.fill();
    if (p.isPro) {
      ctx.beginPath();
      ctx.arc(px, py, 4.8, 0, Math.PI * 2);
      ctx.strokeStyle = '#D7FF3F';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  // Ball
  const b = eng.ball;
  ctx.beginPath();
  ctx.arc(X(b.x), Y(b.z), 2.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F7FAF4';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Attack direction arrow (user attacks up the screen).
  ctx.fillStyle = 'rgba(215, 255, 63, 0.65)';
  const ax = w / 2;
  const ay = m - 5;
  ctx.beginPath();
  ctx.moveTo(ax, ay - 3);
  ctx.lineTo(ax + 4, ay + 2);
  ctx.lineTo(ax - 4, ay + 2);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Commentary + big banner
// ---------------------------------------------------------------------------

export function addCommentary(app, text, tone = 'info') {
  const refs = app.hudRefs;
  if (!refs?.commentary) return;
  const el = document.createElement('div');
  el.className = `hud-cm tone-${tone}`;
  el.dataset.t = String(performance.now());
  el.textContent = text;
  refs.commentary.appendChild(el);
  while (refs.commentary.children.length > 3) refs.commentary.removeChild(refs.commentary.firstChild);
}

export function showBanner(app, text, tone = 'goal', ms = 1700, sub = '') {
  const refs = app.hudRefs;
  if (!refs?.banner) return;
  refs.banner.innerHTML = `<span class="hb-main">${esc(text)}</span>${sub ? `<small class="hb-sub">${esc(sub)}</small>` : ''}`;
  refs.banner.className = `hud-banner show tone-${tone}`;
  // Restart the CSS animation.
  void refs.banner.offsetWidth;
  clearTimeout(app._bannerTimer);
  app._bannerTimer = setTimeout(() => {
    if (refs.banner) refs.banner.classList.remove('show');
  }, ms);
}

export function refreshHudSound(app) {
  const refs = app.hudRefs;
  if (refs?.sound) refs.sound.innerHTML = icon(app.save.settings.sound ? 'sound' : 'mute', 18);
}

// ---------------------------------------------------------------------------
// Pause / halftime modals
// ---------------------------------------------------------------------------

function modalHead(kicker, title, sub = '') {
  return `<div class="modal-head"><div class="kicker">${esc(kicker)}</div><h2>${esc(title)}</h2>${sub ? `<p class="modal-sub">${sub}</p>` : ''}</div>`;
}

export function pauseModalBody(app) {
  const m = app.match;
  if (!m) return '';
  const eng = m.engine;
  const snd = app.save.settings.sound;
  const touch = app.hudRefs?.touch?.parentElement?.classList.contains('touch-on');
  const tip = m.userControl === 'pro'
    ? (touch
      ? 'You control only your pro. Use PASS to move the ball, or press PASS off the ball to call for it. Your rating climbs with goals, assists, tackles and completed passes.'
      : 'You control only your pro. Pass to move the ball, or press Space off the ball to call for it. Your rating climbs with goals, assists, tackles and completed passes.')
    : (touch
      ? 'You control the player in lime. Push the stick to the edge to sprint. When you do not have the ball, PASS lunges and SLIDE slides into a tackle. Hold SHOOT, then release inside the green window for a timed finish.'
      : 'You control the player in lime. When you do not have the ball, Space lunges and F slides into a tackle. Hold F, then release inside the green window for a timed finish.');
  const controls = touch
    ? `<div class="pc-grid pc-grid-touch">
        <div><kbd>Stick</kbd> <span>Move · push to the edge to sprint</span></div>
        <div><kbd>PASS</kbd> <span>Pass · tackle · call for the ball</span></div>
        <div><kbd>THRU</kbd> <span>Through ball into space</span></div>
        <div><kbd>SHOOT</kbd> <span>Hold, release in green = timed finish</span></div>
        <div><kbd>SLIDE</kbd> <span>Slide tackle</span></div>
        ${m.userControl === 'pro' ? '' : '<div><kbd>SWITCH</kbd> <span>Change player</span></div>'}
      </div>`
    : `<div class="pc-grid">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows <span>Move</span></div>
        <div><kbd>Shift</kbd> <span>Sprint</span></div>
        <div><kbd>Space</kbd> <span>Pass · tackle · call for pass</span></div>
        <div><kbd>V</kbd> / <kbd>Shift</kbd>+<kbd>Space</kbd> <span>Through ball</span></div>
        <div><kbd>F</kbd> hold, release in green <span>Timed finish</span></div>
        <div><kbd>F</kbd> tap <span>Slide tackle</span></div>
        ${m.userControl === 'pro' ? '' : '<div><kbd>Q</kbd> <span>Switch player</span></div>'}
        <div><kbd>Esc</kbd> / <kbd>P</kbd> <span>Pause</span></div>
      </div>`;
  return `${modalHead('Paused', 'Take a breath', `${esc(m.label)} · ${Math.max(1, eng.getMinute())}'`)}
    <div class="modal-body pause-body">
      <div class="pause-actions">
        <button class="btn btn-lime btn-block" data-action="toggle-pause">${icon('play', 16)} Resume match</button>
        <button class="btn btn-ghost btn-block" data-action="toggle-sound">${icon(snd ? 'sound' : 'mute', 16)} Sound: ${snd ? 'on' : 'off'}</button>
        ${m.mode === 'freeplay' ? `<button class="btn btn-ghost btn-block" data-action="hud-touch-toggle">${icon('shirt', 16)} Touch controls: ${touch ? 'on' : 'off'}</button>` : ''}
        <button class="btn btn-ghost btn-block" data-action="quit-match">${icon('x', 16)} Quit match${m.mode === 'freeplay' ? '' : ' (forfeit)'}</button>
      </div>
      <div class="pause-controls">
        <h3>${icon('info', 16)} Controls · ${esc(m.preset?.name ?? 'Authentic')} preset</h3>
        ${controls}
        <p class="pause-tip">${tip}</p>
      </div>
    </div>`;
}

export function halftimeModalBody(app) {
  const m = app.match;
  if (!m) return '';
  const eng = m.engine;
  const home = m.isHome ? m.userClub : m.oppClub;
  const away = m.isHome ? m.oppClub : m.userClub;
  const s = eng.getMatchStats();
  const ratings = [...eng.getUserRatings()].sort((a, b) => b.rating - a.rating).slice(0, 3);
  const pro = eng.proPlayer;
  return `${modalHead('Half-time', `${eng.teams[0].score} – ${eng.teams[1].score}`, `${esc(home.shortName)} vs ${esc(away.shortName)}`)}
    <div class="modal-body halftime-body">
      <div class="score-banner">
        <div class="sb-team">${crest(home.id, 54)}<b>${esc(home.shortName)}</b></div>
        <div class="sb-score"><span>${eng.teams[0].score}</span><i>–</i><span>${eng.teams[1].score}</span></div>
        <div class="sb-team">${crest(away.id, 54)}<b>${esc(away.shortName)}</b></div>
      </div>
      <div class="stat-grid">
        ${statCompare('Possession', s.possession[0], s.possession[1], { suffix: '%' })}
        ${statCompare('Shots', s.shots[0], s.shots[1])}
        ${statCompare('On target', s.shotsOnTarget[0], s.shotsOnTarget[1])}
        ${statCompare('Pass accuracy', s.passAccuracy[0], s.passAccuracy[1], { suffix: '%' })}
      </div>
      ${pro ? `<div class="pro-strip compact"><div class="ps-rating"><b>${pro.rating.toFixed(1)}</b><span>Your rating</span></div><div class="ps-stat"><b>${pro.stats.goals}</b><span>Goals</span></div><div class="ps-stat"><b>${pro.stats.assists}</b><span>Assists</span></div><div class="ps-stat"><b>${pro.stats.passesCompleted}</b><span>Passes</span></div></div>` : ''}
      <div class="ht-stars">
        <h3>${icon('star', 16)} Your best so far</h3>
        ${ratings.map((r) => `<div class="ht-star-row"><span class="hs-num">${r.number}</span><b>${esc(r.name)}</b>${r.goals ? `<small>${r.goals}G${r.assists ? ` ${r.assists}A` : ''}</small>` : r.assists ? `<small>${r.assists}A</small>` : ''}<i>${r.rating.toFixed(1)}</i></div>`).join('')}
      </div>
      <p class="pause-tip">${m.mode === 'career' || m.mode === 'national' ? 'The second half starts with the opposition kickoff. Find space, call for the ball and get your rating up.' : 'The second half starts with the opposition kickoff. The camera stays behind your goal — you attack up the pitch.'}</p>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-action="quit-match">Quit</button>
      <button class="btn btn-lime" data-action="start-second-half">${icon('play', 16)} Start second half</button>
    </div>`;
}

// ---------------------------------------------------------------------------
// Freeplay full-time modal
// ---------------------------------------------------------------------------

export function freeplayResultBody(app, res) {
  const club = CLUBS[res.userClubId];
  const opp = CLUBS[res.oppClubId];
  const goalRow = (g, mine) => `<div class="goal-row ${mine ? 'for' : 'against'}">
    <span class="goal-min">${g.minute}'</span><span class="goal-ball">${icon('ball', 14)}</span>
    <span class="goal-name"><b>${esc(g.playerName)}</b>${g.assistName ? `<small>assist ${esc(g.assistName)}</small>` : ''}${g.ownGoal ? '<small>own goal</small>' : ''}</span>
  </div>`;
  const s = res.stats;
  const outcome = res.gf > res.ga ? 'Win' : res.gf === res.ga ? 'Draw' : 'Loss';
  const motm = res.motm;
  const top = res.topRatings ?? [];
  return `${modalHead(`Full-time · ${outcome}${res.rivalry ? ` · ${res.rivalry.name}` : ''}`, `${res.gf} – ${res.ga}`, `${esc(res.userClubName)} vs ${esc(opp.shortName)} · ${res.minutes} min`)}
    <div class="modal-body review-body">
      <div class="score-banner">
        <div class="sb-team">${crest(club.id, 62)}<b>${esc(club.shortName)}</b><span>You</span></div>
        <div class="sb-score"><span>${res.gf}</span><i>–</i><span>${res.ga}</span></div>
        <div class="sb-team">${crest(opp.id, 62)}<b>${esc(opp.shortName)}</b><span>Opponent</span></div>
      </div>
      ${res.rivalry ? `<div class="fp-rivalry">${rivalryBadge(res.rivalry)}<span>${esc(res.rivalry.tagline)}</span></div>` : ''}
      ${motm ? `<div class="motm-banner">${icon('star', 16)} <span>Man of the Match: <b>${esc(motm.name)}</b> (${esc(motm.teamName)}) · ${motm.rating.toFixed(1)}</span></div>` : ''}
      ${(res.goalsFor.length || res.goalsAgainst.length) ? `<div class="goal-list">${res.goalsFor.map((g) => goalRow(g, true)).join('')}${res.goalsAgainst.map((g) => goalRow(g, false)).join('')}</div>` : ''}
      <div class="stat-grid">
        ${statCompare('Possession', s.possession[0], s.possession[1], { suffix: '%' })}
        ${statCompare('Shots', s.shots[0], s.shots[1])}
        ${statCompare('On target', s.shotsOnTarget[0], s.shotsOnTarget[1])}
        ${statCompare('Pass accuracy', s.passAccuracy[0], s.passAccuracy[1], { suffix: '%' })}
        ${statCompare('Corners', s.corners[0], s.corners[1])}
        ${statCompare('Saves', s.saves?.[0] ?? 0, s.saves?.[1] ?? 0)}
      </div>
      ${top.length ? `<div class="ht-stars">
        <h3>${icon('users', 16)} Your top performers</h3>
        ${top.map((r) => `<div class="ht-star-row"><span class="hs-num">${r.number}</span><b>${esc(r.name)}</b>${r.goals ? `<small>${r.goals}G${r.assists ? ` ${r.assists}A` : ''}</small>` : r.assists ? `<small>${r.assists}A</small>` : ''}<i>${r.rating.toFixed(1)}</i></div>`).join('')}
      </div>` : ''}
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-action="fp-change">${icon('refresh', 15)} Change setup</button>
      <button class="btn btn-lime" data-action="fp-rematch">${icon('ball', 16)} Rematch</button>
    </div>`;
}
