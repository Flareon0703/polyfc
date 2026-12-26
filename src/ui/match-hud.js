// Live match HUD: scoreboard, active player card, charge bar, commentary
// ticker, minimap, touch controls and the pause / halftime / freeplay modals.

import { CLUBS } from '../data/clubs.js';
import { FIELD, FREEKICK_SHOT_LABELS } from '../engine/match-helpers.js';
import { TIMED_ZONE, SHOT_TYPES, SHOT_TYPE_ORDER } from '../data/gameplay.js';
import { CAMERA_TYPE_ORDER, CAMERA_TYPES, CAMERA_SLIDERS, cameraType, normalizeCameraSettings } from '../data/cameras.js';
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
  if (m?.userControl === 'gk') {
    return `
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move keeper · <kbd>Esc</kbd> pause</div>
        <div><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> dive: the direction you save</div>
        <div><kbd>Space</kbd> roll out · <kbd>F</kbd> punt clear</div>
        <div>Push up on the save stick for high shots, down for low</div>`;
  }
  if (m?.mode === 'def') {
    return `
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Esc</kbd> pause</div>
        <div><kbd>Space</kbd> lunge tackle / pass / call · <kbd>V</kbd> through · tap <kbd>F</kbd> slide</div>
        <div>Hold <kbd>F</kbd> to shoot when you get forward · in the air from a corner, <kbd>F</kbd> heads or volleys</div>
        <div>Free kick / penalty: drag on the pitch to aim, release to shoot</div>
        <div>Win tackles to raise your rating · stay in your spot and keep them out</div>`;
  }
  const pro = m?.mode === 'career' || m?.mode === 'national' || m?.userControl === 'pro';
  const shots = SHOT_TYPE_ORDER
    .map((id) => `<span><kbd>${SHOT_TYPES[id].key}</kbd> ${id === 'normal' ? 'shoot' : id}</span>`)
    .join('');
  return `
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Esc</kbd> pause</div>
        <div><kbd>Space</kbd> pass / tackle${pro ? ' / call' : ' · <kbd>Q</kbd> switch'} · <kbd>V</kbd> through</div>
        <div>Hold shoot, release in green = timed finish</div>
        <div class="keys-shots">${shots}<span>tap <kbd>F</kbd> slide</span></div>
        <div>Free kick / penalty: drag on the pitch to aim, release to shoot</div>`;
}

function touchShotButtons() {
  return SHOT_TYPE_ORDER.map((id) => {
    const t = SHOT_TYPES[id];
    const cls = id === 'normal' ? 'tbtn-shoot' : `tbtn-${id}`;
    return `<button class="tbtn ${cls}" data-touch="shoot" data-shot="${id}" aria-label="${esc(t.hint)}">${t.short}</button>`;
  }).join('\n        ');
}

export function mountHud(app) {
  const root = $('hud-root');
  if (!root) return;
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-live" aria-hidden="true"><span class="hl-tag"><i></i>LIVE</span><span class="hl-name">POLY SPORT</span></div>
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
    <div class="hud-toast" id="hud-toast" aria-live="polite"></div>
    <div class="hud-setpiece" id="hud-setpiece" aria-live="polite"></div>

    <div class="hud-replay" id="hud-replay" aria-live="polite">
      <span class="hr-tag"><i></i>REPLAY</span>
      <span class="hr-info" id="hud-replay-info"></span>
      <button class="hr-skip" data-action="skip-replay" aria-label="Skip replay">Skip ${icon('arrowRight', 12)}</button>
    </div>

    <div class="hud-bottom">
      <div class="hud-player" id="hud-player">
        <div class="hp-top">
          <span class="hp-num" id="hud-pnum">9</span>
          <div class="hp-id"><b id="hud-pname">—</b><small id="hud-prole">—</small></div>
          <span class="hp-rating" id="hud-prating">6.0</span>
          <span class="hp-delta" id="hud-prating-delta" aria-live="polite"></span>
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
        ${touchShotButtons()}
        <button class="tbtn tbtn-pass" data-touch="pass" aria-label="Pass, tackle or call for the ball">PASS</button>
        <button class="tbtn tbtn-punt" data-touch="punt" aria-label="Punt the ball clear">PUNT</button>
      </div>
      <div class="gk-stick" id="gk-stick" role="group" aria-label="Save direction"><span class="gk-stick-label">SAVE</span><div class="touch-knob" id="gk-knob"></div></div>
    </div>
  `;

  const refs = {
    score: $('hud-score'), scoreA: $('hud-score-a'), clock: $('hud-clock'), half: $('hud-half'),
    nameH: $('hud-name-h'), nameA: $('hud-name-a'), crestH: $('hud-crest-h'), crestA: $('hud-crest-a'),
    mode: $('hud-mode'), commentary: $('hud-commentary'), banner: $('hud-banner'),
    player: $('hud-player'), pnum: $('hud-pnum'), pname: $('hud-pname'), prole: $('hud-prole'),
    prating: $('hud-prating'), pratingDelta: $('hud-prating-delta'), stamina: $('hud-stamina'), ptags: $('hud-ptags'),
    charge: $('hud-charge'), chargeFill: $('hud-charge-fill'), chargeLabel: $('hud-charge-label'), sound: $('hud-sound'),
    setpiece: $('hud-setpiece'),
    mini: $('hud-mini'), keys: $('hud-keys'), touch: $('hud-touch'), stick: $('touch-stick'), knob: $('touch-knob'),
  };
  app.hudRefs = refs;

  // -------------------------------------------------------------------------
  // Touch controls
  // -------------------------------------------------------------------------
  const coarse = isCoarsePointer();
  root.classList.toggle('touch-on', coarse);
  // Touch input is kept in screen space (sx = right, sy = up). The view maps
  // it to world axes so the stick matches whichever camera is selected.
  app.touch = { active: false, id: null, sx: 0, sy: 0 };
  // Goalkeeper mode: the right stick sets the save (dive) direction.
  app.touch2 = { active: false, id: null, sx: 0, sy: 0 };
  const inp = app.input;
  const gkStick = $('gk-stick');
  const gkKnob = $('gk-knob');

  const bindStick = (el, knob, store) => {
    if (!el) return;
    const reset = () => {
      store.active = false; store.id = null; store.sx = 0; store.sy = 0;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    };
    const move = (e) => {
      if (!store.active || (store.id !== null && e.pointerId !== store.id)) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const max = r.width * 0.36;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      if (knob) knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      const nx = dx / max;
      const ny = dy / max;
      const dead = 0.16;
      // Screen space: stick right is +sx, stick up is +sy. buildInput maps
      // these through the active camera (side-on, End to End or goalkeeper).
      store.sx = Math.abs(nx) < dead ? 0 : nx;
      store.sy = Math.abs(ny) < dead ? 0 : -ny;
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (store.active) return; // ignore a second finger on the stick
      store.active = true;
      store.id = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      move(e);
    });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', reset);
    el.addEventListener('pointercancel', reset);
    el.addEventListener('lostpointercapture', reset);
  };
  bindStick(refs.stick, refs.knob, app.touch);
  bindStick(gkStick, gkKnob, app.touch2);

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
      else if (kind === 'punt') { inp.shootDownEdge = true; inp.shootUpEdge = true; }
      else if (kind === 'shoot') {
        inp.shotType = btn.dataset.shot || 'normal';
        inp.shotKey = `touch-${inp.shotType}`;
        inp.shootHeld = true;
        inp.shootDownEdge = true;
      }
    });
    const up = (e) => {
      e.preventDefault();
      setBtnOn(btn, false);
      if (!inp) return;
      if (kind === 'shoot' && inp.shootHeld && inp.shotKey === `touch-${btn.dataset.shot || 'normal'}`) {
        inp.shootHeld = false;
        inp.shootUpEdge = true;
      }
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
  const hud = $('hud-root');
  hud?.classList.toggle('is-career', m.userControl === 'pro');
  hud?.classList.toggle('is-gk', m.userControl === 'gk');
  hud?.classList.remove('hud-celebrate', 'replaying');
  if (app.touch2) { app.touch2.active = false; app.touch2.sx = 0; app.touch2.sy = 0; }
  const gkKnob = $('gk-knob');
  if (gkKnob) gkKnob.style.transform = 'translate(0px, 0px)';
  if (refs.keys) refs.keys.innerHTML = keysHint(m);
  if (refs.knob) refs.knob.style.transform = 'translate(0px, 0px)';
  releaseTouchButtons();
  refs.charge?.classList.remove('show', 'perfect');
  clearRatingFx(refs.pratingDelta);
  hideHudToast(app);
}

// Live rating feedback: a small +0.2 / -0.3 popup when the active player's rating changes.
const ratingFx = { id: null, rating: 0, timer: null };
function clearRatingFx(el) {
  ratingFx.id = null;
  ratingFx.rating = 0;
  if (ratingFx.timer) { clearTimeout(ratingFx.timer); ratingFx.timer = null; }
  if (el) { el.classList.remove('up', 'down', 'pop'); el.textContent = ''; }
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
  const hudRoot = $('hud-root');
  const replaying = eng.phase === 'replay';
  hudRoot?.classList.toggle('hud-celebrate', eng.phase === 'goal');
  hudRoot?.classList.toggle('replaying', replaying);
  if (replaying) {
    const g = eng.lastGoal;
    setText($('hud-replay-info'), g ? `${g.scorerName} · ${Math.max(1, g.minute)}'` : 'Goal');
  }

  const p = eng.activePlayer();
  if (p) {
    // Your character wears your custom shirt number (see the character menu).
    const customNum = p.userChar ? app.view?.userLook?.number : null;
    setText(refs.pnum, String(customNum != null ? customNum : p.number));
    setText(refs.pname, p.name);
    const roleLong = ROLE_LONG[p.role] || p.role;
    const posLabel = p.isPro
      ? (m.proPosLabel || roleLong)
      : (p.pos && p.pos !== p.role ? p.pos : roleLong);
    setText(refs.prole, p.isPro ? `${posLabel} · You` : posLabel);
    setText(refs.prating, Number(p.rating).toFixed(1));
    const shownRating = Number(p.rating) || 0;
    if (ratingFx.id === p.id) {
      const delta = shownRating - ratingFx.rating;
      if (Math.abs(delta) >= 0.05 && refs.pratingDelta) {
        refs.pratingDelta.textContent = `${delta > 0 ? '+' : ''}${delta.toFixed(1)}`;
        refs.pratingDelta.classList.remove('up', 'down', 'pop');
        void refs.pratingDelta.offsetWidth;
        refs.pratingDelta.classList.add(delta > 0 ? 'up' : 'down');
        refs.pratingDelta.classList.add('pop');
        clearTimeout(ratingFx.timer);
        ratingFx.timer = setTimeout(() => { refs.pratingDelta?.classList.remove('pop'); }, 1200);
      }
      ratingFx.rating = shownRating;
    } else {
      ratingFx.id = p.id;
      ratingFx.rating = shownRating;
      if (refs.pratingDelta) { refs.pratingDelta.classList.remove('up', 'down', 'pop'); refs.pratingDelta.textContent = ''; }
    }
    refs.player.classList.toggle('is-pro', !!p.userChar);
    const stPct = Math.max(0, Math.min(100, (p.stamina / (p.staminaMax || 100)) * 100));
    if (refs.stamina) {
      refs.stamina.style.width = `${stPct.toFixed(1)}%`;
      refs.stamina.style.background = stPct > 55 ? '#D7FF3F' : stPct > 28 ? '#FFC24A' : '#FF6A4A';
    }
    const tags = [];
    if (p.stats.goals) tags.push(`<span class="hp-tag goal">${icon('ball', 11)} ${p.stats.goals} goal${p.stats.goals === 1 ? '' : 's'}</span>`);
    if (p.stats.assists) tags.push(`<span class="hp-tag">${p.stats.assists} assist${p.stats.assists === 1 ? '' : 's'}</span>`);
    if (p.stats.saves) tags.push(`<span class="hp-tag">${p.stats.saves} save${p.stats.saves === 1 ? '' : 's'}</span>`);
    if (p.userChar && p.stats.shotsOnTarget) tags.push(`<span class="hp-tag">${p.stats.shotsOnTarget} on target</span>`);
    if (p.userChar && p.personality) {
      const pname = p.personality.charAt(0).toUpperCase() + p.personality.slice(1);
      tags.push(`<span class="hp-tag trait">${pname}</span>`);
    }
    if (p.yellow && !p.sentOff) tags.push('<span class="hp-tag yellow">Yellow card</span>');
    if (p.sentOff) tags.push('<span class="hp-tag red">Sent off</span>');
    if (p.outOfPosition) tags.push('<span class="hp-tag warn">Out of position</span>');
    if (p.stunTimer > 0) tags.push('<span class="hp-tag warn">Stunned</span>');
    if (p.sprinting) tags.push('<span class="hp-tag sprint">Sprinting</span>');
    const html = tags.join('');
    if (refs.ptags && refs.ptags.dataset.h !== html) { refs.ptags.innerHTML = html; refs.ptags.dataset.h = html; }
  }

  // Set-piece aim prompt: shown while the user takes a penalty or free kick.
  const spInfo = eng.isUserSetPiece?.() ? eng.getSetPieceInfo?.() : null;
  hudRoot?.classList.toggle('setpiece', !!spInfo);
  if (refs.setpiece) {
    if (spInfo) {
      const aiming = !!app.aim?.active;
      const wallBlocked = aiming && !!app.aim?.wallHit;
      let key;
      let html;
      if (spInfo.type === 'penalty') {
        key = 'penalty';
        html = `<span class="sp-kicker">PENALTY</span><b class="sp-title">${esc(spInfo.takerName || 'You')} to take</b><span class="sp-line">Drag from the ball to where you want it to go. Release to shoot.</span>`;
      } else {
        const leftFoot = spInfo.foot === 'left';
        const footLabel = leftFoot ? 'Left foot' : 'Right foot';
        // Right foot: left = outside, right = inside. Left foot: the mirror.
        const outSide = leftFoot ? 'right' : 'left';
        const inSide = leftFoot ? 'left' : 'right';
        const line1 = spInfo.hasWall
          ? `Draw around the wall. ${outSide === 'left' ? 'Left' : 'Right'} = outside of the foot, ${inSide} = inside of the foot.`
          : `Draw ${outSide} for outside of the foot, or ${inSide} for inside of the foot.`;
        key = `fk|${spInfo.hasWall ? 1 : 0}|${Math.round(spInfo.freeKick ?? 0)}|${spInfo.foot}`;
        html = `<span class="sp-kicker">FREE KICK</span><b class="sp-title">${esc(spInfo.takerName || 'You')} to take</b><span class="sp-line">${line1}</span><span class="sp-line">Draw both ways = knuckleball. Over the bar then dip = knuckleball dip.</span><span class="sp-meta">${footLabel} · Free kick accuracy ${Math.round(spInfo.freeKick ?? 0)}</span>`;
      }
      if (aiming) {
        const shotName = spInfo.type === 'freekick' ? (FREEKICK_SHOT_LABELS[app.aim?.shotType] ?? null) : null;
        key += `${wallBlocked ? '|blocked' : '|aim'}|${shotName ?? ''}`;
        const tip = wallBlocked
          ? 'The wall is in the way — curve your line around it.'
          : `${shotName && shotName !== 'Normal shot' ? `${shotName} — ` : ''}Release to shoot.`;
        html += `<span class="sp-live ${wallBlocked ? 'warn' : ''}">${tip}</span>`;
      }
      if (refs.setpiece.dataset.h !== key) {
        refs.setpiece.innerHTML = html;
        refs.setpiece.dataset.h = key;
      }
      refs.setpiece.classList.add('show');
    } else {
      refs.setpiece.classList.remove('show');
      if (refs.setpiece.dataset.h !== '') {
        refs.setpiece.innerHTML = '';
        refs.setpiece.dataset.h = '';
      }
    }
  }

  // Shot charge bar with the green timed-finish window.
  const charge = eng.userCharge || 0;
  if (refs.charge) {
    const perfect = charge >= TIMED_ZONE.min && charge <= TIMED_ZONE.max;
    const type = SHOT_TYPES[eng.userShotType] ?? SHOT_TYPES.normal;
    refs.charge.classList.toggle('show', charge > 0.02 && eng.phase === 'play');
    refs.charge.classList.toggle('perfect', perfect && eng.phase === 'play');
    if (refs.chargeFill) refs.chargeFill.style.width = `${Math.min(100, charge * 100).toFixed(0)}%`;
    setText(refs.chargeLabel, perfect
      ? (type.id === 'normal' ? 'Timed finish — release!' : `${type.title} — release!`)
      : type.label);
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
    ctx.fillStyle = p.userChar ? '#FFFFFF' : p.teamIndex === 0 ? '#D7FF3F' : '#FF6A4A';
    ctx.fill();
    if (p.userChar) {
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

function setBanner(app, html, className, ms) {
  const refs = app.hudRefs;
  if (!refs?.banner) return;
  refs.banner.innerHTML = html;
  refs.banner.className = `hud-banner ${className}`;
  // Restart the CSS animation.
  void refs.banner.offsetWidth;
  clearTimeout(app._bannerTimer);
  app._bannerTimer = setTimeout(() => {
    if (refs.banner) refs.banner.classList.remove('show');
  }, ms);
}

export function showBanner(app, text, tone = 'goal', ms = 1700, sub = '') {
  // A full banner replaces any quick badge, so the two never overlap.
  hideHudToast(app);
  const html = `<span class="hb-main">${esc(text)}</span>${sub ? `<small class="hb-sub">${esc(sub)}</small>` : ''}`;
  setBanner(app, html, `show tone-${tone}`, ms);
}

/** TV-style goal card: big GOAL / CONCEDED word, scorer, assist, minute and score. */
export function showGoalCard(app, info, ms = 3600) {
  const { isUser, minute, scorerName, assistName, ownGoal, teamCode, scoreText, userS, oppS, setPiece = null } = info;
  const tone = isUser ? 'goal' : 'concede';
  const sub = assistName
    ? `Assist · ${esc(assistName)}`
    : ownGoal
      ? 'Own goal'
      : setPiece === 'penalty'
        ? 'Penalty'
        : setPiece === 'freekick'
          ? 'Free kick'
          : `${esc(teamCode)} goal`;
  const kicker = `${esc(String(minute))}' · ${esc(teamCode)}`;
  const html = `<div class="gc-wrap">
      <div class="gc-word">${isUser ? 'GOAL!' : 'CONCEDED'}</div>
      <div class="gc-info">
        <span class="gc-kicker">${kicker}</span>
        <b class="gc-name">${esc(scorerName)}</b>
        <small class="gc-sub">${sub}</small>
      </div>
      <div class="gc-score"><b>${esc(scoreText)}</b><small>${esc(userS)} vs ${esc(oppS)}</small></div>
    </div>`;
  // A goal card replaces any quick badge (for example a timed-finish toast)
  // so the two never overlap on small screens.
  hideHudToast(app);
  setBanner(app, html, `goal-card show tone-${tone}`, ms);
}

/** Referee card: foul banner for a yellow card, red card, second yellow or penalty. */
export function showCardBanner(app, ev, ms = 2100) {
  const userS = app.match?.userClub?.code || 'YOU';
  const oppS = app.match?.oppClub?.code || 'OPP';
  const teamCode = ev.team === 0 ? userS : oppS;
  // The restart goes to the victim's team, which is the other team from the fouler.
  const restartCode = ev.team === 0 ? oppS : userS;
  const isCard = ev.card === 'yellow' || ev.card === 'red' || ev.card === 'second-yellow';
  const red = ev.card === 'red' || ev.card === 'second-yellow';
  const word = ev.card === 'red' ? 'RED CARD' : ev.card === 'second-yellow' ? 'SECOND YELLOW' : ev.card === 'yellow' ? 'YELLOW CARD' : ev.penalty ? 'PENALTY!' : 'FREE KICK';
  const tone = ev.penalty ? (ev.team === 1 ? 'goal' : 'card-red') : red ? 'card-red' : isCard ? 'card-yellow' : (ev.team === 0 ? 'goal' : 'warn');
  const sub = isCard
    ? `${ev.sentOff ? 'Sent off · ' : ''}${esc(ev.playerName)} (${esc(teamCode)})`
    : ev.penalty
      ? `To ${esc(restartCode)} · ${esc(ev.victimName)} fouled by ${esc(ev.playerName)}`
      : `${esc(restartCode)} free kick · ${esc(ev.victimName)} fouled by ${esc(ev.playerName)}`;
  const extra = isCard && ev.penalty ? ' · PENALTY' : '';
  const iconHtml = isCard
    ? `<span class="cb-card ${red ? 'red' : 'yellow'}"></span>`
    : `<span class="cb-card kick">${ev.penalty ? 'P' : 'FK'}</span>`;
  const html = `<div class="fcb-wrap">
      ${iconHtml}
      <div class="fcb-info">
        <span class="fcb-kicker">${esc(String(ev.minute))}' · ${esc(teamCode)} foul${extra}</span>
        <b class="fcb-word">${word}</b>
        <small class="fcb-sub">${sub}</small>
      </div>
    </div>`;
  hideHudToast(app);
  setBanner(app, html, `card-banner show tone-${tone}`, ms);
}

/** Clear any pressed touch button (goal, pause, new match). */
export function releaseTouchButtons() {
  document.querySelectorAll('.tbtn.down').forEach((btn) => btn.classList.remove('down'));
}

/** Remove the quick feedback badge (banner, goal card or new match). */
export function hideHudToast(app) {
  const el = $('hud-toast');
  if (el) el.className = 'hud-toast';
  clearTimeout(app._toastTimer);
}

/** Short pop-up for a timed finish or other quick feedback. */
export function showHudToast(app, text, tone = 'lime', ms = 1100) {
  const el = $('hud-toast');
  if (!el) return;
  el.textContent = text;
  el.className = `hud-toast show tone-${tone}`;
  void el.offsetWidth;
  clearTimeout(app._toastTimer);
  app._toastTimer = setTimeout(() => { el.classList.remove('show'); }, ms);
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
  const cam = normalizeCameraSettings(app.save.settings.camera);
  const camType = cameraType(cam.type);
  const attackLine = camType.mode === 'end'
    ? 'Your team attacks up the screen: the controls follow the camera, so up attacks and left and right move across the pitch.'
    : 'The camera is on the main stand: your team attacks to the right.';
  const casualMode = m.mode === 'freeplay' || m.mode === 'gk' || m.mode === 'def';
  const tip = m.userControl === 'gk'
    ? (touch
      ? 'You are the goalkeeper. Move with the left stick and push the SAVE stick (on the right) towards the ball to dive — up for high shots, down for low. Push to the edge to dive further. With the ball, PASS rolls it out and PUNT clears it.'
      : 'You are the goalkeeper. Move with W A S D and press the arrow keys to dive: the direction you press is the direction you save (hold Up for high shots, Down for low). Dive towards the ball to get more reach. With the ball, Space rolls it out and F punts it clear.')
    : m.mode === 'def'
    ? (touch
      ? 'You are the defender. Move with the left stick; push it to the edge to sprint. Press PASS or THRU to lunge into a tackle, or SLIDE to go to ground. Your rating rises with every tackle you win. It drops when you drift out of your defensive spot or when the opponent scores. When a corner comes in, tap a shoot button while the ball is in the air for a header or volley.'
      : 'You are the defender. Move with W A S D and press Space to lunge into a tackle or F to slide. Your rating rises with every tackle you win. It drops when you drift out of your defensive spot or when the opponent scores. When a corner comes in, press a shoot key while the ball is in the air for a header or volley.')
    : m.userControl === 'pro'
    ? (touch
      ? 'You control only your pro. Use PASS to move the ball, or press PASS off the ball to call for it. Your rating climbs with goals, assists, tackles and completed passes.'
      : 'You control only your pro. Pass to move the ball, or press Space off the ball to call for it. Your rating climbs with goals, assists, tackles and completed passes.')
    : (touch
      ? `You control the player in lime. Push the stick to the edge to sprint. When you do not have the ball, PASS lunges and SLIDE slides into a tackle. Hold a shot button (SHOOT, CURVE, POWER or CHIP), then release inside the green window for a timed finish. Keepers rush out when you get near the box, so chip them or shoot early. ${attackLine}`
      : `You control the player in lime. When you do not have the ball, Space lunges and F slides into a tackle. Hold a shot key (F normal, G curve, H power, T chip), then release inside the green window for a timed finish. Keepers rush out when you get near the box, so chip them or shoot early. ${attackLine}`);
  const touchShots = SHOT_TYPE_ORDER.map((id) => {
    const type = SHOT_TYPES[id];
    const timed = id === 'normal' ? ' · hold, release in green = timed finish' : ' · hold to charge';
    return `<div><kbd>${type.short}</kbd> <span>${esc(type.desc)}${timed}</span></div>`;
  }).join('\n        ');
  const keyShots = SHOT_TYPE_ORDER.map((id) => {
    const type = SHOT_TYPES[id];
    const timed = id === 'normal' ? ' · hold, release in green = timed finish' : ' · hold, release in green';
    return `<div><kbd>${type.key}</kbd> <span>${esc(type.title)}${timed}</span></div>`;
  }).join('\n        ');
  if (m.userControl === 'gk') {
    const gkControls = touch
      ? `<div class="pc-grid pc-grid-touch">
          <div><kbd>Left stick</kbd> <span>Move the keeper inside the box</span></div>
          <div><kbd>SAVE stick</kbd> <span>Dive: direction you save · up = high, down = low</span></div>
          <div><kbd>PASS</kbd> <span>Roll the ball out to a team-mate</span></div>
          <div><kbd>PUNT</kbd> <span>Clear the ball long</span></div>
          <div><kbd>TAP</kbd> <span>Skip a goal replay</span></div>
        </div>`
      : `<div class="pc-grid">
          <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>Move the keeper inside the box</span></div>
          <div><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> <span>Dive: direction you save · up = high, down = low</span></div>
          <div><kbd>Space</kbd> <span>Roll the ball out to a team-mate</span></div>
          <div><kbd>F</kbd> <span>Punt the ball clear</span></div>
          <div><kbd>Space</kbd> / tap <span>Skip a goal replay</span></div>
          <div><kbd>Esc</kbd> / <kbd>P</kbd> <span>Pause</span></div>
        </div>`;
    return `${modalHead('Paused', 'Take a breath', `${esc(m.label)} · ${Math.max(1, eng.getMinute())}'`)}
    <div class="modal-body pause-body">
      <div class="pause-actions">
        <button class="btn btn-lime btn-block" data-action="toggle-pause">${icon('play', 16)} Resume match</button>
        <button class="btn btn-ghost btn-block" data-action="toggle-sound">${icon(snd ? 'sound' : 'mute', 16)} Sound: ${snd ? 'on' : 'off'}</button>
        <button class="btn btn-ghost btn-block" data-action="quit-match">${icon('x', 16)} Quit match${casualMode ? '' : ' (forfeit)'}</button>
      </div>
      <div class="pause-controls">
        <h3>${icon('info', 16)} Goalkeeper controls</h3>
        ${gkControls}
        <p class="pause-tip">${tip}</p>
      </div>
    </div>`;
  }
  const controls = touch
    ? `<div class="pc-grid pc-grid-touch">
        <div><kbd>Stick</kbd> <span>Move · push to the edge to sprint</span></div>
        <div><kbd>PASS</kbd> <span>Pass · tackle · call for the ball</span></div>
        <div><kbd>THRU</kbd> <span>Through ball into space</span></div>
        ${touchShots}
        <div><kbd>SLIDE</kbd> <span>Slide tackle</span></div>
        <div><kbd>DRAG</kbd> <span>Free kick / penalty: draw a line to aim, curve around the wall</span></div>
        <div><kbd>TAP</kbd> <span>Skip a goal replay</span></div>
        ${m.userControl === 'pro' ? '' : '<div><kbd>SWITCH</kbd> <span>Change player</span></div>'}
      </div>`
    : `<div class="pc-grid">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows <span>Move</span></div>
        <div><kbd>Shift</kbd> <span>Sprint</span></div>
        <div><kbd>Space</kbd> <span>Pass · tackle · call for pass</span></div>
        <div><kbd>V</kbd> / <kbd>Shift</kbd>+<kbd>Space</kbd> <span>Through ball</span></div>
        ${keyShots}
        <div><kbd>F</kbd> tap <span>Slide tackle</span></div>
        <div><kbd>Drag</kbd> <span>Free kick / penalty: draw a line to aim, curve around the wall</span></div>
        <div><kbd>Space</kbd> / tap <span>Skip a goal replay</span></div>
        ${m.userControl === 'pro' ? '' : '<div><kbd>Q</kbd> <span>Switch player</span></div>'}
        <div><kbd>Esc</kbd> / <kbd>P</kbd> <span>Pause</span></div>
      </div>`;
  return `${modalHead('Paused', 'Take a breath', `${esc(m.label)} · ${Math.max(1, eng.getMinute())}'`)}
    <div class="modal-body pause-body">
      <div class="pause-actions">
        <button class="btn btn-lime btn-block" data-action="toggle-pause">${icon('play', 16)} Resume match</button>
        <button class="btn btn-ghost btn-block" data-action="toggle-sound">${icon(snd ? 'sound' : 'mute', 16)} Sound: ${snd ? 'on' : 'off'}</button>
        <button class="btn btn-ghost btn-block" data-action="open-camera" data-from="pause">${icon('tv', 16)} Camera: ${esc(camType.name)}${cam.custom ? ' · Custom' : ''}</button>
        ${m.mode === 'freeplay' ? `<button class="btn btn-ghost btn-block" data-action="hud-touch-toggle">${icon('shirt', 16)} Touch controls: ${touch ? 'on' : 'off'}</button>` : ''}
        <button class="btn btn-ghost btn-block" data-action="quit-match">${icon('x', 16)} Quit match${casualMode ? '' : ' (forfeit)'}</button>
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
      <p class="pause-tip">${m.mode === 'def' ? 'The second half starts with the opposition kickoff. Win your tackles, hold your spot and keep the opponent out.' : m.mode === 'career' || m.mode === 'national' ? 'The second half starts with the opposition kickoff. Find space, call for the ball and get your rating up.' : (cameraType(app.save.settings.camera?.type).mode === 'end' ? 'The second half starts with the opposition kickoff. Your team attacks up the screen — the controls follow the camera.' : 'The second half starts with the opposition kickoff. The camera stays on the main stand — you attack to the right.')}</p>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-action="quit-match">Quit</button>
      <button class="btn btn-lime" data-action="start-second-half">${icon('play', 16)} Start second half</button>
    </div>`;
}

// ---------------------------------------------------------------------------
// Camera settings modal (FC 26 style)
// ---------------------------------------------------------------------------

export function cameraModalBody(app, md) {
  const s = normalizeCameraSettings(app.save.settings.camera);
  const type = cameraType(s.type);
  const mode = type.mode;
  const live = app.ui.screen === 'match' && !!app.match;
  const sliders = CAMERA_SLIDERS.filter((sl) => sl.modes.includes(mode));
  const typeCards = CAMERA_TYPE_ORDER.map((id) => {
    const t = CAMERA_TYPES[id];
    const sel = id === s.type;
    return `<button class="cam-type ${sel ? 'selected' : ''}" data-action="cam-type" data-id="${id}" aria-pressed="${sel}">
      <b>${esc(t.name)}</b><small>${esc(t.desc)}</small>
      ${sel ? `<span class="ct-check">${icon('check', 12)}</span>` : ''}
    </button>`;
  }).join('');
  const sliderHtml = sliders.map((sl) => {
    const v = s[sl.key];
    const p = ((v - sl.min) / Math.max(1, sl.max - sl.min)) * 100;
    return `<label class="cam-slider ${s.custom ? '' : 'locked'}">
      <span class="cs-head"><b>${esc(sl.label)}</b><span class="cs-val" data-cam-val="${sl.key}">${v}</span></span>
      <input type="range" min="${sl.min}" max="${sl.max}" step="1" value="${v}" data-cam-range="${sl.key}" style="--p:${p}%" aria-label="${esc(sl.label)}" ${s.custom ? '' : 'disabled'}>
      <small>${esc(sl.hint)}</small>
    </label>`;
  }).join('');
  const note = mode === 'end'
    ? `<div class="cam-note">${icon('info', 13)} <span>End to End sits high behind your goal. Your controls turn with the camera: up attacks, and left and right move across the pitch.</span></div>`
    : mode === 'pro'
      ? `<div class="cam-note">${icon('info', 13)} <span>Pro stays close to the player you control. Height and Zoom do not apply; use the Pro sliders below.</span></div>`
      : '';
  const customRow = `<div class="cam-custom-row">
      <div class="cc-txt"><b>Custom Camera Settings</b><small>${s.custom ? 'Sliders are on. Tune this camera to your liking.' : 'Using the standard settings for this camera. Pick Custom to edit the sliders.'}</small></div>
      <div class="seg cam-seg">
        <button class="seg-btn ${!s.custom ? 'selected' : ''}" data-action="cam-custom" data-value="0">Default</button>
        <button class="seg-btn ${s.custom ? 'selected' : ''}" data-action="cam-custom" data-value="1">Custom</button>
      </div>
    </div>`;
  const powerRow = `<div class="cam-power-row">
      <div class="cc-txt"><b>Power Shot Zoom</b><small>Zoom in a little while you charge a POWER shot.</small></div>
      <div class="seg cam-seg">
        <button class="seg-btn ${!s.powerZoom ? 'selected' : ''}" data-action="cam-power" data-value="0">Off</button>
        <button class="seg-btn ${s.powerZoom ? 'selected' : ''}" data-action="cam-power" data-value="1">On</button>
      </div>
    </div>`;
  const liveNote = live
    ? `<span class="cam-live">${icon('tv', 13)} Preview updates live behind this panel</span>`
    : '';
  return `${modalHead('Game settings', 'Camera settings', 'Pick a camera and fine-tune it, like EA Sports FC.')}
    <div class="modal-body cam-body">
      <div class="cam-label">Camera</div>
      <div class="cam-types">${typeCards}</div>
      ${note}
      ${customRow}
      <div class="cam-sliders">${sliderHtml}</div>
      ${powerRow}
    </div>
    <div class="modal-foot cam-foot">
      ${liveNote}
      <button class="btn btn-ghost btn-sm" data-action="cam-reset">${icon('refresh', 14)} Reset to default</button>
      <button class="btn btn-lime btn-sm" data-action="close-camera">${icon('check', 15)} Done</button>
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
  const modeLabel = res.mode === 'def' ? ' · Defender mode' : res.mode === 'gk' ? ' · Goalkeeper mode' : '';
  return `${modalHead(`Full-time · ${outcome}${modeLabel}${res.rivalry ? ` · ${res.rivalry.name}` : ''}`, `${res.gf} – ${res.ga}`, `${esc(res.userClubName)} vs ${esc(opp.shortName)} · ${res.minutes} min`)}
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
        ${statCompare('Fouls', s.fouls?.[0] ?? 0, s.fouls?.[1] ?? 0)}
        ${statCompare('Yellow cards', s.yellow?.[0] ?? 0, s.yellow?.[1] ?? 0)}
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
