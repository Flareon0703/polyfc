// POLYFC entry point: app state, screen router, match loop and input.

import { loadSave, writeSave } from './state.js';
import { Sfx } from './audio.js';
import { MatchView } from './three/match-view.js';
import { PlayerPreview } from './three/player-preview.js';
import { MatchEngine } from './engine/match.js';
import { CLUBS, CLUB_IDS, getRivalryBetween } from './data/clubs.js';
import { NATIONS } from './data/nations.js';
import { PLAYSTYLES, getStyleEngine, styleName } from './data/playstyles.js';
import { DIFFICULTIES, ORIGINS, POSITIONS } from './data/origins.js';
import { GAMEPLAY_PRESETS, getPreset, SHOT_TYPES, SHOT_TYPE_ORDER } from './data/gameplay.js';
import { CAMERA_TYPES, normalizeCameraSettings } from './data/cameras.js';
import { normalizeLook, defaultLook, LOOK_NUMBER_MIN, LOOK_NUMBER_MAX } from './data/look.js';
import { normalizeTraits, TRAIT_SLOTS } from './data/traits.js';
import { FIELD, FREEKICK_SHOT_LABELS } from './engine/match-helpers.js';
import { buildClubLineup, pickProNumber, boostLineup } from './engine/lineup.js';
import {
  createManagerState, getManagerArchetype, getManagerMatchSetup, simulateManagerMatch, finalizeManagerRound,
  startNextManagerSeason, setManagerStyle, getStyleFamiliarityLabel,
} from './engine/manager.js';
import {
  createCareerState, getCareerMatchSetup, simulateCareerMatch, finalizeCareerRound, resolveCareerDecision,
  upgradeProAttribute, setProFoot, startNextCareerSeason,
} from './engine/career.js';
import {
  getNationalMatchSetup, simulateNationalMatch, finalizeNationalRound, nationalVenue,
} from './engine/national.js';
import {
  createWorldCupState, getWorldCupMatchSetup, simulateWorldCupMatch, finalizeWorldCupRound, upgradeSquadAttribute,
} from './engine/worldcup.js';
import { homeScreen, freeplaySetupScreen, freeplayState, gkSetupScreen, gkState, defSetupScreen, defState } from './ui/home.js';
import {
  managerSetupScreen, managerHub, managerReviewBody, managerSeasonBody, managerPlayerModal,
} from './ui/manager.js';
import {
  careerSetupScreen, careerHub, careerReviewBody, careerSeasonBody, careerDecisionBody, randomProName,
} from './ui/career.js';
import { nationalReviewBody } from './ui/national.js';
import {
  worldcupSetupScreen, worldcupHub, worldcupReviewBody, worldcupPlayerModal,
} from './ui/worldcup.js';
import {
  mountHud, syncStatic, updateHud, addCommentary, showBanner, showGoalCard, showHudToast, releaseTouchButtons,
  refreshHudSound, pauseModalBody, halftimeModalBody, cameraModalBody, freeplayResultBody, showCardBanner,
} from './ui/match-hud.js';
import { lookModalBody, lookKit, lookNumber, lookTeamName, renderTraitsPanel } from './ui/look.js';
import { icon, esc, stylePill } from './ui/parts.js';

const $ = (id) => document.getElementById(id);

const app = {
  save: loadSave(),
  sfx: null,
  view: null,
  ui: {
    screen: 'home',
    tab: 'overview',
    modal: null,
    lookTab: 'look',
    mgrDraft: { name: '', archetypeId: 'motivator', clubId: 'liverpool' },
    mgrReplace: false,
    careerDraft: { name: '', position: 'ST', originId: 'dockyard', styleId: ORIGINS.dockyard.recommendedStyle, clubId: 'liverpool', nationId: 'england', foot: 'right' },
    carReplace: false,
    wcNationId: 'england',
    freeplayResult: null,
  },
  match: null,
  input: { passEdge: false, switchEdge: false, throughEdge: false, shootHeld: false, shootDownEdge: false, shootUpEdge: false, shotType: 'normal', shotKey: null },
  keys: new Set(),
  touch: { active: false, id: null, sx: 0, sy: 0 },
  touch2: { active: false, id: null, sx: 0, sy: 0 },
  // Set-piece aim drag: press on the pitch, curve the line, release to shoot.
  aim: { active: false, pointerId: null, captureEl: null, samples: [], aim: null, wallHit: false, shotType: null, overBarY: 0, startX: 0, startY: 0, moved: 0 },
  hudRefs: null,
  lookPreview: null,
  _lastScreen: null,
  _bannerTimer: null,
};

const CLOSABLE = new Set(['manager-player', 'style-confirm', 'manager-season', 'career-season', 'worldcup-player', 'look']);
// Desktop key → shot type, derived from SHOT_TYPES (F normal, G curve, H power, T chip).
const SHOT_KEY_TO_TYPE = Object.fromEntries(SHOT_TYPE_ORDER.map((id) => [`Key${SHOT_TYPES[id].key}`, id]));

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function persist() {
  writeSave(app.save);
}

let toastTimer = null;
function showToast(text, ok = true) {
  const root = $('toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast ${ok ? 'ok' : 'bad'}">${icon(ok ? 'check' : 'info', 15)} <span>${esc(text)}</span></div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { root.innerHTML = ''; }, 2800);
}

function resetInput() {
  app.keys.clear();
  app.input.passEdge = false;
  app.input.switchEdge = false;
  app.input.throughEdge = false;
  app.input.shootHeld = false;
  app.input.shootDownEdge = false;
  app.input.shootUpEdge = false;
  app.input.shotType = 'normal';
  app.input.shotKey = null;
  if (app.touch) { app.touch.active = false; app.touch.sx = 0; app.touch.sy = 0; }
  if (app.touch2) { app.touch2.active = false; app.touch2.sx = 0; app.touch2.sy = 0; }
  // Also release any visual state left by touch controls (stick offset, held buttons).
  const knob = document.getElementById('touch-knob');
  if (knob) knob.style.transform = 'translate(0px, 0px)';
  const gkKnob = document.getElementById('gk-knob');
  if (gkKnob) gkKnob.style.transform = 'translate(0px, 0px)';
  clearAim();
  releaseTouchButtons();
}

// ---------------------------------------------------------------------------
// Set-piece line drawing (free kicks and penalties)
// ---------------------------------------------------------------------------

// HUD controls that must keep working as clicks/taps while a set piece waits.
const AIM_IGNORE_SELECTOR = 'button, [data-action], input, select, textarea, a, .hud-touch, .hud-top, .hud-bottom, .hud-player, .hud-mini-wrap, .hud-setpiece, .gk-stick, .hud-charge, .hud-keys, .hud-banner, .hud-toast, .hud-commentary, .hud-replay';

/** Drop the current drag and hide the aim guide. */
function clearAim() {
  const a = app.aim;
  if (a) {
    if (a.captureEl && a.pointerId != null) {
      try { a.captureEl.releasePointerCapture?.(a.pointerId); } catch { /* capture already gone */ }
    }
    a.active = false;
    a.pointerId = null;
    a.captureEl = null;
    a.samples = [];
    a.aim = null;
    a.wallHit = false;
    a.shotType = null;
    a.overBarY = 0;
    a.moved = 0;
  }
  app.view?.clearAimLine?.();
}

/** Active user set piece for a pointer event, or null. */
function setPieceAimContext(e) {
  if (app.ui.screen !== 'match' || app.ui.modal) return null;
  const eng = app.match?.engine;
  if (!eng || eng.phase !== 'play') return null;
  if (typeof eng.isUserSetPiece !== 'function' || !eng.isUserSetPiece()) return null;
  if (e?.target?.closest?.(AIM_IGNORE_SELECTOR)) return null;
  const info = eng.getSetPieceInfo?.();
  return info ? { eng, info } : null;
}

/**
 * Read the drawn ground path against the ball→target chord. Positive values
 * bow toward n = (uz, -ux): the taker's left when he faces the goal (team 0
 * attacks +z), the same sign the engine uses. `left` and `right` are the
 * furthest bows each way, and `sCurve` marks a line that bends both ways.
 */
function analyzeDrawnLine(info, targetX, goalZ) {
  const samples = app.aim.samples;
  const out = { bend: 0, bendEarly: 0, bendLate: 0, left: 0, right: 0, sCurve: false };
  if (!samples || samples.length < 2) return out;
  const bx = info.spotX ?? 0;
  const bz = info.spotZ ?? 0;
  const dx = targetX - bx;
  const dz = goalZ - bz;
  const D = Math.hypot(dx, dz);
  if (D < 0.5) return out;
  const ux = dx / D;
  const uz = dz / D;
  const nx = uz;
  const nz = -ux;
  let midPerp = null;
  let midDist = Infinity;
  let weighted = 0;
  let weightSum = 0;
  let earlySum = 0; let earlyW = 0;
  let left = 0; let right = 0;
  for (const s of samples) {
    const rx = s.x - bx;
    const rz = s.z - bz;
    const t = (rx * ux + rz * uz) / D;
    if (t < 0.04 || t > 0.96) continue;
    const perp = rx * nx + rz * nz;
    const w = Math.sin(Math.PI * t);
    weighted += perp * w;
    weightSum += w;
    if (perp > left) left = perp;
    if (-perp > right) right = -perp;
    if (t < 0.5) { earlySum += perp * w; earlyW += w; }
    const dd = Math.abs(t - 0.5);
    if (dd < midDist) { midDist = dd; midPerp = perp; }
  }
  if (weightSum <= 0.05) return out;
  let bend = weighted / weightSum;
  if (midPerp != null && midDist <= 0.22) bend = midPerp;
  out.bend = Math.max(-10, Math.min(10, bend));
  out.left = left;
  out.right = right;
  // A line that visibly bows to both sides is an S-shape (knuckleball family).
  out.sCurve = left > 0.45 && right > 0.45;
  // Each side of the S is as far as the line was drawn there: the first half
  // sets the early bow and the second half the late bow (opposite signs).
  const earlySide = earlyW > 0.02 ? earlySum / earlyW : 0;
  const firstLeft = earlySide >= 0;
  const eMag = Math.max(0, Math.min(10, firstLeft ? left : right));
  const lMag = Math.max(0, Math.min(10, firstLeft ? right : left));
  out.bendEarly = out.sCurve ? (firstLeft ? eMag : -eMag) : 0;
  out.bendLate = out.sCurve ? (firstLeft ? -lMag : lMag) : 0;
  return out;
}

/** Turn a pointer position into an engine aim object and refresh the guide line. */
function updateSetPieceAim(eng, info, clientX, clientY) {
  const goalZ = info.goalZ ?? 32;
  let target = app.view?.pointerToGoalPlane?.(clientX, clientY, goalZ) ?? null;
  const ground = app.view?.pointerToGround?.(clientX, clientY) ?? null;
  if (target && Number.isFinite(target.y)) {
    // Highest point the pointer reaches on the goal plane during this drag:
    // going above the bar and then back down makes a knuckleball dip.
    app.aim.overBarY = Math.max(app.aim.overBarY ?? 0, target.y);
  }
  if (ground && Number.isFinite(ground.x) && Number.isFinite(ground.z)) {
    app.aim.samples.push({ x: ground.x, z: ground.z });
    if (app.aim.samples.length > 160) app.aim.samples.shift();
  }
  if (!target) {
    // Goal plane edge-on or off-screen: project the ball→ground line onto it.
    if (!ground) return;
    const bz = ground.z - info.spotZ;
    const t = Math.abs(bz) > 0.2 ? (goalZ - info.spotZ) / bz : 1;
    const k = t > 0 ? t : 1;
    target = { x: info.spotX + (ground.x - info.spotX) * k, y: 1.0 };
  }
  const targetX = Math.max(-5.5, Math.min(5.5, target.x));
  const targetY = Math.max(0.12, Math.min(4.5, target.y));
  const isFK = info.type === 'freekick';
  const line = isFK ? analyzeDrawnLine(info, targetX, goalZ) : { bend: 0, bendEarly: 0, bendLate: 0, sCurve: false };
  const overBar = isFK && (app.aim.overBarY ?? 0) > FIELD.goalH + 0.25;
  const D = Math.hypot(targetX - info.spotX, goalZ - info.spotZ);
  const power = Math.max(0.7, Math.min(0.95, 0.7 + 0.25 * Math.min(1, D / 30)));
  const aim = {
    targetX, targetY, power,
    bend: line.bend, bendEarly: line.bendEarly, bendLate: line.bendLate,
    sCurve: line.sCurve, overBar,
  };
  app.aim.aim = aim;
  const prev = eng.previewUserSetPiece?.(aim);
  if (prev && Array.isArray(prev.points) && prev.points.length >= 2) {
    app.aim.wallHit = !!prev.wallHit;
    app.aim.shotType = prev.shotType ?? 'normal';
    app.view?.setAimLine?.(prev.points, { wallHit: !!prev.wallHit, type: info.type, shotType: prev.shotType });
  } else if (!prev) {
    app.aim.wallHit = false;
    app.aim.shotType = null;
  }
}

function onAimPointerDown(e) {
  if (app.aim?.active) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const ctx = setPieceAimContext(e);
  if (!ctx) return;
  const a = app.aim;
  a.active = true;
  a.pointerId = e.pointerId;
  a.captureEl = e.target;
  try { e.target?.setPointerCapture?.(e.pointerId); } catch { /* drag still works inside the window */ }
  a.samples = [];
  a.aim = null;
  a.wallHit = false;
  a.shotType = null;
  a.overBarY = 0;
  a.startX = e.clientX;
  a.startY = e.clientY;
  a.moved = 0;
  app.view?.clearAimLine?.();
  if (e.cancelable) e.preventDefault();
  updateSetPieceAim(ctx.eng, ctx.info, e.clientX, e.clientY);
}

function onAimPointerMove(e) {
  const a = app.aim;
  if (!a?.active || e.pointerId !== a.pointerId) return;
  // A mouse button released outside the window ends the drag instead of aiming on.
  if (e.pointerType === 'mouse' && e.buttons === 0) { clearAim(); return; }
  const eng = app.match?.engine;
  if (!eng || eng.phase !== 'play') { clearAim(); return; }
  if (typeof eng.isUserSetPiece === 'function' && !eng.isUserSetPiece()) { clearAim(); return; }
  const info = eng.getSetPieceInfo?.();
  if (!info) { clearAim(); return; }
  a.moved = Math.max(a.moved, Math.hypot(e.clientX - a.startX, e.clientY - a.startY));
  if (e.cancelable) e.preventDefault();
  updateSetPieceAim(eng, info, e.clientX, e.clientY);
}

function onAimPointerUp(e) {
  const a = app.aim;
  if (!a?.active || e.pointerId !== a.pointerId) return;
  const eng = app.match?.engine;
  const aim = a.aim;
  const moved = a.moved;
  const cancelled = e.type === 'pointercancel';
  clearAim();
  if (cancelled || !eng || !aim || moved < 12) return;
  if (typeof eng.isUserSetPiece === 'function' && !eng.isUserSetPiece()) return;
  eng.strikeUserSetPiece?.(aim);
}

function baseTeam(clubId, styleId, players) {
  const club = CLUBS[clubId];
  const sid = styleId ?? club.playstyle;
  return {
    clubId, name: club.name, code: club.code, shortName: club.shortName,
    styleId: sid, style: getStyleEngine(sid), players,
  };
}

function baseNationTeam(nationId, players) {
  const nation = NATIONS[nationId];
  return {
    clubId: nationId, name: nation.name, code: nation.code, shortName: nation.shortName,
    styleId: nation.playstyle, style: getStyleEngine(nation.playstyle), players,
  };
}

// ---------------------------------------------------------------------------
// Screen rendering
// ---------------------------------------------------------------------------

function showcaseClub() {
  const ui = app.ui;
  const s = app.save;
  switch (ui.screen) {
    case 'freeplay-setup': return freeplayState(app).clubId;
    case 'gk-setup': return gkState(app).clubId;
    case 'def-setup': return defState(app).clubId;
    case 'manager-setup': return ui.mgrDraft.clubId;
    case 'manager': return s.manager?.clubId ?? 'man-utd';
    case 'career-setup': return ui.careerDraft.clubId;
    case 'career': return s.career?.pro?.clubId ?? 'man-utd';
    case 'worldcup-setup': return NATIONS[ui.wcNationId] ? ui.wcNationId : 'england';
    case 'worldcup': return s.worldCup?.nationId ?? 'england';
    default: return s.manager?.status === 'active' || s.manager?.status === 'season-end' ? s.manager.clubId : 'man-utd';
  }
}

function topbarHtml() {
  const snd = app.save.settings.sound;
  return `<header class="topbar">
    <button class="brand" data-action="nav-home" aria-label="POLYFC home">
      <span class="brand-mark">${icon('ball', 20)}</span>
      <span class="brand-name">POLY<span>FC</span></span>
    </button>
    <div class="topbar-right">
      <span class="topbar-tag">7-a-side · low-poly football</span>
      <button class="icon-btn" data-action="open-look" aria-label="Customise your character" title="Customise your character">${icon('shirt', 18)}</button>
      <button class="icon-btn" data-action="open-camera" data-from="top" aria-label="Camera settings" title="Camera settings">${icon('tv', 18)}</button>
      <button class="icon-btn" data-action="toggle-sound" aria-label="Toggle sound">${icon(snd ? 'sound' : 'mute', 18)}</button>
    </div>
  </header>`;
}

function screenHtml() {
  const ui = app.ui;
  switch (ui.screen) {
    case 'freeplay-setup': return freeplaySetupScreen(app);
    case 'gk-setup': return gkSetupScreen(app);
    case 'def-setup': return defSetupScreen(app);
    case 'manager-setup': return managerSetupScreen(app);
    case 'manager': return app.save.manager ? managerHub(app) : homeScreen(app);
    case 'career-setup': return careerSetupScreen(app);
    case 'career': return app.save.career ? careerHub(app) : homeScreen(app);
    case 'worldcup-setup': return worldcupSetupScreen(app);
    case 'worldcup': return app.save.worldCup ? worldcupHub(app) : worldcupSetupScreen(app);
    default: return homeScreen(app);
  }
}

function styleConfirmBody(styleId) {
  const st = app.save.manager;
  const s = PLAYSTYLES[styleId];
  const cur = PLAYSTYLES[st.styleId];
  if (!s) return '';
  const arch = getManagerArchetype(st);
  const keep = 26 + (arch.id === 'scholar' ? 8 : 0);
  const est = Math.round(Math.max(28, Math.min(74, keep + st.familiarity * 0.18 + (arch.effect?.familiarity ? 4 : 0))));
  return `<div class="modal-head"><div class="kicker">Tactical switch</div><h2>Move to ${esc(s.name)}?</h2></div>
    <div class="modal-body switch-body">
      <div class="switch-row">
        <div class="switch-from">${stylePill(st.styleId)}<span>${esc(getStyleFamiliarityLabel(st.familiarity))} · ${Math.round(st.familiarity)}%</span></div>
        <span class="switch-arrow">${icon('arrowRight', 18)}</span>
        <div class="switch-to">${stylePill(styleId)}<span>${esc(getStyleFamiliarityLabel(est))} · ${est}% est.</span></div>
      </div>
      <p>${esc(s.description)}</p>
      <ul class="switch-list">
        <li>Tactical IQ <b>−3</b> while the squad unlearns old habits and learns the new shape.</li>
        <li>Familiarity drops to about <b>${est}%</b>${arch.id === 'scholar' ? ' (softened by your Scholar background)' : ''} and grows back with training, team talks and matches.</li>
        <li>${esc(s.title)}: ${esc(s.tagline)} Beats ${s.beats.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}; struggles against ${s.losesTo.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}.</li>
      </ul>
      ${st.prepRound === st.round ? `<div class="hint-line">${icon('info', 13)} This round's training boosts are already locked in; the new shape starts from the next match prep.</div>` : ''}
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-action="close-modal">Keep ${esc(cur.name)}</button>
      <button class="btn btn-lime" data-action="mgr-style-confirm" data-style="${styleId}">${icon('board', 15)} Switch system</button>
    </div>`;
}

function modalHtml() {
  const md = app.ui.modal;
  if (!md) return '';
  let body = '';
  switch (md.type) {
    case 'manager-review': body = managerReviewBody(app, md.review); break;
    case 'manager-season': body = managerSeasonBody(app, md.review); break;
    case 'manager-player': body = managerPlayerModal(app, md.playerId); break;
    case 'style-confirm': body = styleConfirmBody(md.styleId); break;
    case 'career-review': body = careerReviewBody(app, md.review); break;
    case 'career-decision': body = careerDecisionBody(app, md.pending, md.outcome); break;
    case 'career-season': body = careerSeasonBody(app, md.review); break;
    case 'national-review': body = nationalReviewBody(app, md.review); break;
    case 'worldcup-review': body = worldcupReviewBody(app, md.review); break;
    case 'worldcup-player': body = worldcupPlayerModal(app, md.playerId); break;
    case 'pause': body = pauseModalBody(app); break;
    case 'halftime': body = halftimeModalBody(app); break;
    case 'freeplay-result': body = freeplayResultBody(app, app.ui.freeplayResult); break;
    case 'camera': body = cameraModalBody(app, md); break;
    case 'look': body = lookModalBody(app); break;
    default: body = '';
  }
  // The camera panel leaves the live pitch visible on the right so changes preview instantly.
  const camBackdrop = md.type === 'camera' && app.ui.screen === 'match' ? ' cam-backdrop' : '';
  return `<div class="modal-backdrop${camBackdrop}" data-action="backdrop" data-closable="${CLOSABLE.has(md.type) ? '1' : '0'}"><div class="modal m-${md.type}" role="dialog" aria-modal="true">${body}</div></div>`;
}

function render() {
  const ui = app.ui;
  const inMatch = ui.screen === 'match';
  document.body.classList.toggle('in-match', inMatch);
  const hud = $('hud-root');
  if (hud) hud.classList.toggle('hidden', !inMatch);
  const uiRoot = $('ui-root');
  if (uiRoot) uiRoot.innerHTML = inMatch ? '' : topbarHtml() + `<main class="screen screen-${ui.screen}">${screenHtml()}</main>`;
  const modalRoot = $('modal-root');
  if (modalRoot) modalRoot.innerHTML = modalHtml();

  if (!inMatch && app.view) {
    app.view.setShowcase(showcaseClub());
  }
  if (ui.screen !== app._lastScreen) {
    if (!inMatch) window.scrollTo(0, 0);
    app._lastScreen = ui.screen;
  }
  syncLookPreview();
}

function openModal(md) {
  app.ui.modal = md;
  const a = document.activeElement;
  if (a && a !== document.body) a.blur?.();
}

/** Keep the live 3D character preview in sync with the open customisation menu. */
function syncLookPreview() {
  const canvas = document.getElementById('look-canvas');
  if (app.ui.modal?.type === 'look' && canvas) {
    if (!app.lookPreview || app.lookPreview.canvas !== canvas) {
      app.lookPreview?.dispose();
      app.lookPreview = null;
      try {
        app.lookPreview = new PlayerPreview(canvas, {
          kit: lookKit(app), number: lookNumber(app), look: normalizeLook(app.save.look),
        });
      } catch {
        // No WebGL for the small preview: the menu still works without it.
        app.lookPreview = null;
      }
    }
  } else if (app.lookPreview) {
    app.lookPreview.dispose();
    app.lookPreview = null;
  }
}

/** Push the saved character look to the stadium view (used at the next kickoff). */
function applyUserLook() {
  if (app.view?.setUserLook) app.view.setUserLook(app.save.look);
}

/** Update the open look menu in place, without a re-render, so the preview keeps spinning. */
function refreshLook() {
  const look = normalizeLook(app.save.look);
  document.querySelectorAll('[data-action="look-set"]').forEach((btn) => {
    const on = String(look[btn.dataset.key]) === String(btn.dataset.value);
    btn.classList.toggle('selected', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  const num = lookNumber(app);
  const numEl = document.querySelector('[data-look-num]');
  if (numEl) numEl.textContent = String(num);
  const tag = document.querySelector('.look-tag');
  if (tag) tag.textContent = `#${num} · ${lookTeamName(app)}`;
  applyUserLook();
  if (app.lookPreview) app.lookPreview.update({ look, number: num, kit: lookKit(app) });
}

// ---------------------------------------------------------------------------
// Match lifecycle
// ---------------------------------------------------------------------------

function launchMatch(cfg) {
  if (!app.view) {
    showToast('3D view is not available: WebGL could not start in this browser.', false);
    return false;
  }
  const engine = new MatchEngine({
    userTeam: cfg.userTeam,
    oppTeam: cfg.oppTeam,
    minutes: cfg.minutes,
    difficultyId: cfg.difficultyId,
    difficulty: DIFFICULTIES[cfg.difficultyId] ?? DIFFICULTIES.pro,
    preset: cfg.preset ?? 'authentic',
    userControl: cfg.userControl,
    userIsHome: cfg.userIsHome,
    rivalryName: cfg.rivalryName ?? null,
    seed: cfg.seed,
  });
  const ut = cfg.userTeam;
  const ot = cfg.oppTeam;
  app.match = {
    mode: cfg.mode,
    engine,
    minutes: cfg.minutes,
    difficultyId: cfg.difficultyId,
    preset: getPreset(cfg.preset),
    userControl: cfg.userControl,
    isHome: cfg.userIsHome,
    userClub: { id: ut.clubId, name: ut.name, code: ut.code, shortName: ut.shortName },
    oppClub: { id: ot.clubId, name: ot.name, code: ot.code, shortName: ot.shortName },
    label: cfg.label,
    meta: cfg.meta ?? {},
    proPosLabel: cfg.proPosLabel ?? null,
    allEvents: [],
    lastCmAt: 0,
    halfShown: false,
    finished: false,
    sndThrottle: {},
  };
  app.ui.screen = 'match';
  app.ui.modal = null;
  resetInput();
  document.body.classList.add('in-match');
  const hud = $('hud-root');
  if (hud) hud.classList.remove('hidden');
  syncStatic(app);
  app.view.startMatch(engine);
  render();
  updateHud(app, 0);
}

function leaveMatch(targetScreen) {
  app.match = null;
  app.ui.modal = null;
  app.ui.screen = targetScreen;
  app._lastScreen = null;
  resetInput();
  document.body.classList.remove('in-match');
  const hud = $('hud-root');
  if (hud) hud.classList.add('hidden');
  hud?.classList.remove('hud-celebrate', 'replaying', 'setpiece');
}

// ---------------------------------------------------------------------------
// Your character's Personality and PlayStyles (one character per match)
// ---------------------------------------------------------------------------

const starIndex = (l) => l.findIndex((p) => p.role === 'FWD' && p.slot === 0);
const gkIndex = (l) => l.findIndex((p) => p.role === 'GK');
const proIndex = (l) => l.findIndex((p) => p.isPro);

/** Put the saved Personality and PlayStyles on exactly one player of a lineup. */
function attachTraits(lineup, pick, foot = null) {
  const t = normalizeTraits(app.save.traits);
  const i = pick(lineup);
  if (i < 0) return lineup;
  // In the modes without a career pro, your character kicks with the dominant
  // foot saved on your character. The career pro brings his own foot.
  const f = foot ? { foot } : {};
  lineup[i] = { ...lineup[i], personality: t.personality, playstyles: t.playstyles.slice(), ...f };
  return lineup;
}

/** Dominant foot saved for your character in the non-career live modes. */
function userFoot() {
  return normalizeLook(app.save.look).foot;
}

/** Set your character's one dominant foot: the look and a career pro stay in step. */
function setUserFoot(foot) {
  const s = app.save;
  s.look = normalizeLook({ ...s.look, foot });
  if (s.career?.pro) s.career.pro.foot = s.look.foot;
  return s.look.foot;
}

function startFreeplay() {
  const fp = freeplayState(app);
  app.save.freeplay = {
    clubId: fp.clubId, oppId: fp.oppId, styleId: fp.useDna ? null : fp.styleId,
    difficultyId: fp.difficultyId, minutes: fp.minutes, preset: fp.preset,
  };
  persist();
  const club = CLUBS[fp.clubId];
  const opp = CLUBS[fp.oppId];
  const diff = DIFFICULTIES[fp.difficultyId] ?? DIFFICULTIES.pro;
  const riv = getRivalryBetween(fp.clubId, fp.oppId);
  const preset = getPreset(fp.preset);
  app.save.lastMode = 'freeplay';
  persist();
  launchMatch({
    mode: 'freeplay',
    userTeam: baseTeam(fp.clubId, fp.styleId, attachTraits(buildClubLineup(fp.clubId, { styleId: fp.styleId }), starIndex, userFoot())),
    oppTeam: baseTeam(fp.oppId, opp.playstyle, buildClubLineup(fp.oppId, { styleId: opp.playstyle })),
    minutes: fp.minutes,
    difficultyId: fp.difficultyId,
    preset: preset.id,
    userControl: 'team',
    userIsHome: true,
    rivalryName: riv?.name ?? null,
    seed: (Math.floor(Math.random() * 80000) + 137) >>> 0,
    label: `Freeplay · ${club.shortName} vs ${opp.shortName} · ${diff.name} · ${preset.name}`,
    meta: { freeplay: true },
  });
}

function startManagerLive() {
  const st = app.save.manager;
  if (!st || st.status !== 'active') return;
  const setup = getManagerMatchSetup(st);
  if (!setup) return;
  const info = setup.info;
  launchMatch({
    mode: 'manager',
    userTeam: baseTeam(st.clubId, st.styleId, attachTraits(setup.userLineup, starIndex, userFoot())),
    oppTeam: baseTeam(info.oppId, info.opp.playstyle, setup.oppLineup),
    minutes: app.save.settings.matchMinutes ?? 4,
    difficultyId: 'pro',
    preset: 'authentic',
    userControl: 'team',
    userIsHome: info.isHome,
    rivalryName: info.rivalry?.name ?? null,
    seed: ((st.seed * 31 + st.season * 97 + st.round * 13 + 7) >>> 0),
    label: `Manager · Matchday ${st.round} · ${info.label} · Authentic`,
    meta: { fixtureId: info.fixture.id },
  });
}

function startCareerLive() {
  const st = app.save.career;
  if (!st || st.status !== 'active') return;
  const setup = getCareerMatchSetup(st);
  if (!setup) return;
  const info = setup.info;
  // Goalkeeper and defender careers: live matches are the only mode where the
  // opponents are much stronger than your team (sims stay normal).
  const gkCareer = st.pro.role === 'GK';
  const defCareer = st.pro.role === 'DEF';
  let oppLineup = setup.oppLineup;
  let difficultyId = 'pro';
  if (gkCareer) {
    oppLineup = boostLineup(oppLineup, 8);
    difficultyId = 'legend';
  } else if (defCareer) {
    oppLineup = boostLineup(oppLineup, 6);
    difficultyId = 'legend';
  }
  launchMatch({
    mode: 'career',
    userTeam: baseTeam(st.pro.clubId, st.pro.styleId, attachTraits(setup.userLineup, proIndex)),
    oppTeam: baseTeam(info.oppId, info.opp.playstyle, oppLineup),
    minutes: app.save.settings.matchMinutes ?? 4,
    difficultyId,
    preset: 'authentic',
    userControl: gkCareer ? 'gk' : 'pro',
    userIsHome: info.isHome,
    rivalryName: info.rivalry?.name ?? null,
    seed: ((st.seed * 17 + st.season * 131 + st.round * 29 + st.pro.clubId.length * 5) >>> 0),
    label: `Player Career · Matchday ${st.round} · ${info.label} · ${gkCareer ? 'Goalkeeper · ' : defCareer ? 'Defender · ' : ''}Authentic`,
    meta: { fixtureId: info.fixture.id },
    proPosLabel: st.pro.posLabel ?? POSITIONS[st.pro.position]?.label ?? st.pro.role,
  });
}

function startNationalLive() {
  const st = app.save.career;
  const setup = st ? getNationalMatchSetup(st) : null;
  if (!setup) return;
  const info = setup.info;
  const t = setup.tournament;
  launchMatch({
    mode: 'national',
    userTeam: baseNationTeam(t.nationId, attachTraits(setup.userLineup, (l) => l.findIndex((p) => p.isPro))),
    oppTeam: baseNationTeam(info.oppId, setup.oppLineup),
    minutes: app.save.settings.matchMinutes ?? 4,
    difficultyId: 'pro',
    preset: 'authentic',
    userControl: st.pro.role === 'GK' ? 'gk' : 'pro',
    userIsHome: info.isHome,
    rivalryName: null,
    seed: ((st.seed * 23 + t.year * 7 + t.record.played * 101 + 19) >>> 0),
    label: `Player Career · ${t.name} ${t.year} · ${info.roundLabel} · ${info.label}`,
    meta: { fixtureId: info.fixture.id, national: true, venue: nationalVenue(t) },
    proPosLabel: st.pro.posLabel ?? POSITIONS[st.pro.position]?.label ?? st.pro.role,
  });
}

function startWorldCupLive() {
  const st = app.save.worldCup;
  if (!st || st.status !== 'active') return;
  const setup = getWorldCupMatchSetup(st);
  if (!setup) return;
  const info = setup.info;
  launchMatch({
    mode: 'worldcup',
    userTeam: baseNationTeam(st.nationId, attachTraits(setup.userLineup, starIndex, userFoot())),
    oppTeam: baseNationTeam(info.oppId, setup.oppLineup),
    minutes: app.save.settings.matchMinutes ?? 4,
    difficultyId: 'pro',
    preset: 'authentic',
    userControl: 'team',
    userIsHome: info.isHome,
    rivalryName: null,
    seed: ((st.seed * 13 + st.record.played * 97 + 11) >>> 0),
    label: `World Cup · ${info.roundLabel} · ${info.label} · Authentic`,
    meta: { fixtureId: info.fixture.id, worldcup: true },
  });
}

/** Standalone Goalkeeper mode: you are your club's keeper, with the save stick and keeper camera. */
function startGkMatch() {
  const gk = gkState(app);
  app.save.gk = { clubId: gk.clubId, oppId: gk.oppId, minutes: gk.minutes, difficultyId: gk.difficultyId };
  app.save.lastMode = 'gk';
  persist();
  const club = CLUBS[gk.clubId];
  const opp = CLUBS[gk.oppId];
  const diff = DIFFICULTIES[gk.difficultyId] ?? DIFFICULTIES.pro;
  const riv = getRivalryBetween(gk.clubId, gk.oppId);
  launchMatch({
    mode: 'gk',
    userTeam: baseTeam(gk.clubId, club.playstyle, attachTraits(buildClubLineup(gk.clubId, { styleId: club.playstyle }), gkIndex, userFoot())),
    oppTeam: baseTeam(gk.oppId, opp.playstyle, buildClubLineup(gk.oppId, { styleId: opp.playstyle })),
    minutes: gk.minutes,
    difficultyId: gk.difficultyId,
    preset: 'competitive',
    userControl: 'gk',
    userIsHome: true,
    rivalryName: riv?.name ?? null,
    seed: (Math.floor(Math.random() * 80000) + 911) >>> 0,
    label: `Goalkeeper · ${club.shortName} vs ${opp.shortName} · ${diff.name}`,
    meta: { gk: true },
  });
}

/** Index of the best defender in a lineup (used as the controlled player in Defender mode). */
const bestDefIndex = (l) => {
  let best = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < l.length; i++) {
    const p = l[i];
    if (p.role !== 'DEF') continue;
    const score = p.attrs?.defending ?? 0;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
};

/** Standalone Defender mode: you are your club's best defender and the opponent is stronger. */
function startDefMatch() {
  const df = defState(app);
  app.save.def = { clubId: df.clubId, oppId: df.oppId, minutes: df.minutes };
  app.save.lastMode = 'def';
  persist();
  const club = CLUBS[df.clubId];
  const opp = CLUBS[df.oppId];
  const riv = getRivalryBetween(df.clubId, df.oppId);
  const lineup = buildClubLineup(df.clubId, { styleId: club.playstyle });
  const di = bestDefIndex(lineup);
  if (di >= 0) lineup[di] = { ...lineup[di], isPro: true };
  const oppLineup = boostLineup(buildClubLineup(df.oppId, { styleId: opp.playstyle }), 6);
  launchMatch({
    mode: 'def',
    userTeam: baseTeam(df.clubId, club.playstyle, attachTraits(lineup, proIndex, userFoot())),
    oppTeam: baseTeam(df.oppId, opp.playstyle, oppLineup),
    minutes: df.minutes,
    difficultyId: 'legend',
    preset: 'authentic',
    userControl: 'pro',
    userIsHome: true,
    rivalryName: riv?.name ?? null,
    seed: (Math.floor(Math.random() * 80000) + 577) >>> 0,
    label: `Defender · ${club.shortName} vs ${opp.shortName} · Legend · Boosted opponent`,
    meta: { def: true },
    proPosLabel: 'Defender',
  });
}

function extractLiveResult(m) {
  const eng = m.engine;
  const goalsFor = [];
  const goalsAgainst = [];
  for (const e of m.allEvents) {
    if (e.type !== 'goal') continue;
    const g = {
      playerId: e.scorerId, playerName: e.scorerName, assistId: e.assistId, assistName: e.assistName,
      minute: e.minute, clubId: e.team === 0 ? m.userClub.id : m.oppClub.id,
    };
    if (e.ownGoal) g.ownGoal = true;
    if (e.setPiece) g.setPiece = e.setPiece;
    if (e.team === 0) goalsFor.push(g); else goalsAgainst.push(g);
  }
  const s = eng.getMatchStats();
  const pro = eng.proPlayer;
  return {
    fixtureId: m.meta.fixtureId ?? null,
    oppClubId: m.oppClub.id,
    isHome: m.isHome,
    gf: eng.teams[0].score,
    ga: eng.teams[1].score,
    goalsFor,
    goalsAgainst,
    stats: {
      possession: [s.possession[0], s.possession[1]],
      shots: [...s.shots],
      shotsOnTarget: [...s.shotsOnTarget],
      passAccuracy: [...s.passAccuracy],
      corners: [...s.corners],
    },
    simulated: false,
    pro: {
      rating: pro?.rating ?? 6.5,
      goals: pro?.stats.goals ?? 0,
      assists: pro?.stats.assists ?? 0,
      motm: eng.getMotm()?.id === 'pro',
      minutesPlayed: 90,
      freeKickGoals: pro?.stats.freeKickGoals ?? 0,
      penaltyGoals: pro?.stats.penaltyGoals ?? 0,
    },
  };
}

function finalizeLive() {
  const m = app.match;
  if (!m || m.finished) return;
  m.finished = true;
  const eng = m.engine;
  app.sfx.fulltime();
  const base = extractLiveResult(m);

  if (m.mode === 'manager') {
    const st = app.save.manager;
    const rev = st ? finalizeManagerRound(st, base) : null;
    persist();
    leaveMatch('manager');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'manager-review', review: rev });
    render();
    return;
  }
  if (m.mode === 'career') {
    const st = app.save.career;
    const rev = st ? finalizeCareerRound(st, base) : null;
    persist();
    leaveMatch('career');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'career-review', review: rev });
    render();
    return;
  }

  if (m.mode === 'national') {
    const st = app.save.career;
    const rev = st ? finalizeNationalRound(st, base) : null;
    persist();
    leaveMatch('career');
    app.ui.tab = 'nation';
    if (rev) openModal({ type: 'national-review', review: rev });
    render();
    return;
  }

  if (m.mode === 'worldcup') {
    const st = app.save.worldCup;
    const rev = st ? finalizeWorldCupRound(st, base) : null;
    persist();
    leaveMatch('worldcup');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'worldcup-review', review: rev });
    render();
    return;
  }

  // Freeplay
  const motmP = eng.getMotm();
  const userClub = CLUBS[m.userClub.id];
  const oppClub = CLUBS[m.oppClub.id];
  const riv = getRivalryBetween(m.userClub.id, m.oppClub.id);
  const s = eng.getMatchStats();
  app.ui.freeplayResult = {
    ...base,
    fixtureId: undefined,
    userClubId: m.userClub.id,
    oppClubId: m.oppClub.id,
    userClubName: userClub.name,
    minutes: m.minutes,
    rivalry: riv ? { name: riv.name, tagline: riv.tagline, color: riv.color } : null,
    mode: m.mode,
    stats: {
      ...base.stats,
      saves: [s.saves?.[0] ?? 0, s.saves?.[1] ?? 0],
      fouls: [s.fouls?.[0] ?? 0, s.fouls?.[1] ?? 0],
      yellow: [s.yellow?.[0] ?? 0, s.yellow?.[1] ?? 0],
      red: [s.red?.[0] ?? 0, s.red?.[1] ?? 0],
    },
    motm: motmP ? {
      name: motmP.name, rating: motmP.rating,
      teamName: (motmP.teamIndex === 0 ? userClub : oppClub).shortName,
    } : null,
    topRatings: [...eng.getUserRatings()].sort((a, b) => b.rating - a.rating).slice(0, 4),
  };
  leaveMatch('home');
  openModal({ type: 'freeplay-result' });
  app.sfx.crowd('cheer');
  render();
}

function forfeitMatch() {
  const m = app.match;
  if (!m) return;
  if (m.mode === 'manager' && app.save.manager?.status === 'active') {
    const st = app.save.manager;
    const res = simulateManagerMatch(st);
    const rev = res ? finalizeManagerRound(st, res) : null;
    persist();
    leaveMatch('manager');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'manager-review', review: rev });
    app.sfx.whistle(true);
    render();
  } else if (m.mode === 'career' && app.save.career?.status === 'active') {
    const st = app.save.career;
    const res = simulateCareerMatch(st);
    const rev = res ? finalizeCareerRound(st, res) : null;
    persist();
    leaveMatch('career');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'career-review', review: rev });
    app.sfx.whistle(true);
    render();
  } else if (m.mode === 'national' && app.save.career?.national?.current?.status === 'active') {
    const st = app.save.career;
    const res = simulateNationalMatch(st);
    const rev = res ? finalizeNationalRound(st, res) : null;
    persist();
    leaveMatch('career');
    app.ui.tab = 'nation';
    if (rev) openModal({ type: 'national-review', review: rev });
    app.sfx.whistle(true);
    render();
  } else if (m.mode === 'worldcup' && app.save.worldCup?.status === 'active') {
    const st = app.save.worldCup;
    const res = simulateWorldCupMatch(st);
    const rev = res ? finalizeWorldCupRound(st, res) : null;
    persist();
    leaveMatch('worldcup');
    app.ui.tab = 'overview';
    if (rev) openModal({ type: 'worldcup-review', review: rev });
    app.sfx.whistle(true);
    render();
  } else if (m.mode === 'gk') {
    leaveMatch('gk-setup');
    app.sfx.back();
    render();
  } else if (m.mode === 'def') {
    leaveMatch('def-setup');
    app.sfx.back();
    render();
  } else {
    leaveMatch('freeplay-setup');
    app.sfx.back();
    render();
  }
}

// ---------------------------------------------------------------------------
// Match events → commentary, sound, camera
// ---------------------------------------------------------------------------

function processEvents(evs) {
  const m = app.match;
  if (!m) return;
  const eng = m.engine;
  const now = performance.now();
  const userS = m.userClub.shortName;
  const oppS = m.oppClub.shortName;
  const say = (text, tone = 'info', gap = 1200, force = false) => {
    if (!force && now - m.lastCmAt < gap) return;
    m.lastCmAt = now;
    addCommentary(app, text, tone);
  };
  const snd = (key, gap = 0.25) => {
    if ((m.sndThrottle[key] ?? 0) > now) return;
    m.sndThrottle[key] = now + gap * 1000;
    if (app.sfx[key]) app.sfx[key]();
  };

  for (const ev of evs) {
    m.allEvents.push(ev);
    switch (ev.type) {
      case 'kickoff': {
        if (ev.opening) {
          const venue = m.mode === 'worldcup'
            ? 'World Cup Stadium'
            : m.mode === 'national'
              ? (m.meta.venue ?? 'National Stadium')
              : CLUBS[m.isHome ? m.userClub.id : m.oppClub.id].stadium;
          showBanner(app, 'KICK-OFF', 'kick', 1300, `${userS} vs ${oppS} · ${venue} · ${m.preset?.name ?? 'Authentic'}`);
          addCommentary(app, `${userS} vs ${oppS} — we are under way at ${venue}.`, 'info');
          m.lastCmAt = now;
          app.sfx.whistle(false);
        } else if (eng.half === 2) {
          say(`${ev.team === 0 ? userS : oppS} restart for the second half.`, 'info', 400);
        }
        break;
      }
      case 'goal': {
        const isUser = ev.team === 0;
        // Drop a held shot button so it cannot carry over to the kickoff.
        app.input.shootHeld = false;
        releaseTouchButtons();
        const scoreText = `${eng.teams[0].score} – ${eng.teams[1].score}`;
        const score = `${eng.teams[0].score}-${eng.teams[1].score}`;
        const teamCode = ev.team === 0 ? userS : oppS;
        const setPieceSub = ev.setPiece === 'penalty' ? 'Penalty' : ev.setPiece === 'freekick' ? 'Free kick' : null;
        // TV-style goal card over the celebration camera.
        showGoalCard(app, {
          isUser, minute: ev.minute, scorerName: ev.scorerName, assistName: ev.assistName,
          ownGoal: ev.ownGoal, teamCode, scoreText, userS, oppS, setPiece: ev.setPiece ?? null,
        }, isUser ? 3600 : 3200);
        if (isUser) {
          addCommentary(app, `${ev.minute}' GOAL! ${ev.scorerName}${setPieceSub ? ` (${setPieceSub.toLowerCase()})` : ev.ownGoal ? ' (own goal)' : ''}${ev.assistName ? ` — assist ${ev.assistName}` : ''}. ${userS} ${score} ${oppS}.`, 'goal');
          app.sfx.goal();
          app.view.pulse(0.95);
        } else {
          addCommentary(app, `${ev.minute}' Goal for ${oppS}: ${ev.scorerName}${setPieceSub ? ` (${setPieceSub.toLowerCase()})` : ''}${ev.assistName ? ` (assist ${ev.assistName})` : ''}. ${userS} ${score} ${oppS}.`, 'concede');
          app.sfx.crowd('groan');
          app.view.pulse(0.45);
        }
        m.lastCmAt = performance.now();
        break;
      }
      case 'shot': {
        const aerial = ev.shotType === 'header' || ev.shotType === 'volley' ? ev.shotType : null;
        if (ev.user) {
          const p = eng.playersById[ev.playerId];
          const who = p?.name ?? 'you';
          const kickName = FREEKICK_SHOT_LABELS[ev.kickType];
          const setPieceShot = ev.setPiece === 'penalty'
            ? `Penalty struck by ${who}!`
            : ev.setPiece === 'freekick'
              ? (kickName && ev.kickType !== 'normal' ? `${kickName} free kick from ${who}!` : `Free kick from ${who}!`)
              : null;
          const line = setPieceShot ?? (aerial === 'header'
            ? `Header from ${who}!`
            : aerial === 'volley'
              ? `Volley from ${who}!`
              : ev.shotType === 'curve'
                ? (ev.timed ? `Timed curler from ${who}!` : `Curled shot from ${who}!`)
                : ev.shotType === 'power'
                  ? (ev.timed ? `Timed power shot from ${who}!` : `Power shot from ${who}!`)
                  : ev.shotType === 'chip'
                    ? (ev.timed ? `Timed chip from ${who}!` : `Chip shot from ${who}!`)
                    : (ev.timed ? `Timed finish by ${who}!` : `Shot from ${who}!`));
          say(line, 'chance', 700);
          snd('kick', 0.2);
          if (aerial) {
            showHudToast(app, aerial === 'header' ? 'HEADER!' : 'VOLLEY!', 'lime', 1100);
            app.view.pulse(0.12);
          }
          if (ev.timed) {
            const calls = { normal: 'PERFECT TIMED FINISH', curve: 'PERFECT CURVE!', power: 'PERFECT POWER!', chip: 'PERFECT CHIP!' };
            showHudToast(app, calls[ev.shotType] ?? calls.normal, 'lime', 1200);
            app.sfx.timed();
            app.view.pulse(0.14);
          }
        } else if (aerial) {
          const p = eng.playersById[ev.playerId];
          const who = p?.name ?? (ev.team === 0 ? userS : oppS);
          say(`${aerial === 'header' ? 'Header' : 'Volley'} by ${who}!`, ev.team === 0 ? 'chance' : 'warn', 900);
        }
        break;
      }
      case 'save': {
        const gk = eng.playersById[ev.playerId];
        if (ev.team === 1) {
          say(`Saved! ${gk?.name ?? 'The keeper'} keeps it out${ev.catch ? '' : ' — parried away'}.`, 'chance', 500);
          app.sfx.save();
          app.view.pulse(0.2);
        } else {
          say(`Save! ${gk?.name ?? 'Your keeper'} denies ${oppS}.`, 'good', 900);
          snd('save', 0.3);
        }
        break;
      }
      case 'post': {
        say('Off the woodwork!', 'chance', 0, true);
        m.lastCmAt = performance.now();
        showBanner(app, 'OFF THE WOODWORK!', 'chance', 1100);
        app.sfx.post();
        app.sfx.crowd('ooh');
        app.view.pulse(0.5);
        break;
      }
      case 'corner': {
        say(ev.team === 0 ? `Corner to ${userS}. Press PASS to cross, then SHOOT while the ball is in the air for a header or volley.` : `Corner to ${oppS}.`, 'info', 1500);
        break;
      }
      case 'foul': {
        // Referee: banner + commentary; the restart events follow right after.
        const teamName = ev.team === 0 ? userS : oppS;
        showCardBanner(app, ev, ev.card ? 2300 : 1700);
        app.input.shootHeld = false;
        releaseTouchButtons();
        if (ev.card === 'red' || ev.card === 'second-yellow') {
          addCommentary(app, `${ev.minute}' RED CARD! ${ev.playerName} (${teamName}) is sent off.`, ev.team === 1 ? 'good' : 'warn');
        } else if (ev.card === 'yellow') {
          addCommentary(app, `${ev.minute}' Yellow card for ${ev.playerName} (${teamName}).`, 'info');
        } else {
          addCommentary(app, `${ev.minute}' Foul by ${ev.playerName} (${teamName}) on ${ev.victimName}. ${ev.penalty ? 'Penalty!' : 'Free kick.'}`, ev.team === 1 ? 'good' : 'warn');
        }
        snd('whistle', 0.4);
        app.sfx.crowd?.(ev.card === 'yellow' ? 'ooh' : 'groan');
        m.lastCmAt = now;
        break;
      }
      case 'penalty': {
        const userTakes = typeof eng.isUserSetPiece === 'function' && eng.isUserSetPiece();
        say(`Penalty to ${ev.team === 0 ? userS : oppS}! ${ev.takerName} will take it.`, 'chance', 0, true);
        m.lastCmAt = now;
        if (userTakes) say('Penalty! Drag from the ball to where you want it to go, then release.', 'info', 0, true);
        break;
      }
      case 'freekick': {
        const userTakes = typeof eng.isUserSetPiece === 'function' && eng.isUserSetPiece();
        if (userTakes) {
          const info = eng.getSetPieceInfo?.();
          const footName = info?.foot === 'left' ? 'left' : 'right';
          say(`Free kick to ${userS}! ${ev.takerName} will take it with his ${footName} foot. Draw your line.`, 'chance', 0, true);
        } else say(`Free kick to ${ev.team === 0 ? userS : oppS}.`, 'info', 700);
        break;
      }
      case 'block': {
        const p = eng.playersById[ev.playerId];
        if (ev.team === 0) say(`Blocked by ${p?.name ?? userS}!`, 'good', 900);
        else say(`Shot blocked by ${oppS}.`, 'warn', 1100);
        break;
      }
      case 'steal': {
        const p = eng.playersById[ev.playerId];
        if (ev.team === 0) {
          if (ev.kind === 'smother') say(`${p?.name ?? 'Your keeper'} races out and claims it!`, 'good', 1700);
          else say(`Won back by ${p?.name ?? userS}!`, 'good', 1700);
          snd('tackle', 0.3);
        } else if (ev.kind === 'smother') {
          say(`${p?.name ?? 'The keeper'} rushes out and smothers it!`, 'warn', 1700);
        }
        break;
      }
      case 'intercept': {
        const p = eng.playersById[ev.playerId];
        if (ev.team === 0) say(`Intercepted by ${p?.name ?? userS}!`, 'good', 1600);
        else say(`Cut out by ${oppS}.`, 'warn', 1800);
        break;
      }
      case 'tackleStart': {
        const p = eng.playersById[ev.playerId];
        if (p && p.teamIndex === 0) snd('tackle', 0.25);
        break;
      }
      case 'pass': {
        if (ev.user) {
          snd('pass', 0.08);
          if (ev.through) say('Through ball!', 'info', 1400);
        }
        break;
      }
      case 'call': {
        say('You call for the pass!', 'info', 0);
        m.lastCmAt = performance.now();
        break;
      }
      case 'callDenied': {
        say('Too far to call for it.', 'warn', 300);
        break;
      }
      default:
        break;
    }
  }
}

function buildInput() {
  const k = app.keys;
  const inp = app.input;
  const gkMode = app.match?.engine?.userControl === 'gk';
  // Screen-relative intent: sx = right, sy = up.
  let sx = 0;
  let sy = 0;
  if (gkMode) {
    // Goalkeeper mode: WASD moves the keeper. Arrow keys dive, with the right stick.
    if (k.has('KeyD')) sx += 1;
    if (k.has('KeyA')) sx -= 1;
    if (k.has('KeyW')) sy += 1;
    if (k.has('KeyS')) sy -= 1;
  } else {
    if (k.has('KeyD') || k.has('ArrowRight')) sx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) sx -= 1;
    if (k.has('KeyW') || k.has('ArrowUp')) sy += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) sy -= 1;
  }
  let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
  if (app.touch?.active) {
    sx = app.touch.sx;
    sy = app.touch.sy;
    if (!gkMode && Math.hypot(sx, sy) > 0.94) sprint = true;
  }
  const len = Math.hypot(sx, sy);
  if (len > 1) { sx /= len; sy /= len; }
  // The view maps screen directions to the pitch so the controls match the
  // chosen camera: side-on cameras keep right = +z and up = +x; End to End
  // turns the controls with the camera (up = +z, right = -x), and so does
  // the Goalkeeper camera behind your goal.
  const axes = app.view ? app.view.inputToWorld(sx, sy) : { mx: sy, mz: sx };
  const mx = axes.mx;
  const mz = axes.mz;
  // Goalkeeper mode: the right stick (or the arrow keys) sets the save direction.
  // Up on the stick = high, down = low; left and right pick the side.
  let dive = null;
  if (gkMode) {
    let dx = 0;
    let dy = 0;
    if (k.has('ArrowRight')) dx += 1;
    if (k.has('ArrowLeft')) dx -= 1;
    if (k.has('ArrowUp')) dy += 1;
    if (k.has('ArrowDown')) dy -= 1;
    if (app.touch2?.active && (app.touch2.sx || app.touch2.sy)) { dx = app.touch2.sx; dy = app.touch2.sy; }
    const dl = Math.hypot(dx, dy);
    if (dl > 0.01) {
      const nx = dx / dl;
      const ny = dy / dl;
      const daxes = app.view ? app.view.inputToWorld(nx, ny) : { mx: ny, mz: nx };
      dive = { x: nx, y: Math.max(0, ny), wx: daxes.mx, wz: daxes.mz, mag: Math.min(1, dl) };
    } else {
      dive = { x: 0, y: 0, wx: 0, wz: 0, mag: 0 };
    }
  }
  return {
    mx, mz, sprint,
    pass: inp.passEdge,
    through: inp.throughEdge,
    switchPlayer: inp.switchEdge,
    shootHeld: inp.shootHeld,
    shootDown: inp.shootDownEdge,
    shootUp: inp.shootUpEdge,
    shotType: inp.shotType,
    dive,
  };
}

function clearEdges() {
  const inp = app.input;
  inp.passEdge = false;
  inp.switchEdge = false;
  inp.throughEdge = false;
  inp.shootDownEdge = false;
  inp.shootUpEdge = false;
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (!app.view) return;

  if (app.match && app.ui.screen === 'match') {
    const m = app.match;
    const eng = m.engine;
    if (!m.finished && !app.ui.modal && eng.phase !== 'halftime' && eng.phase !== 'fulltime') {
      const input = buildInput(m);
      eng.step(dt, input);
      clearEdges();
      const evs = eng.drainEvents();
      if (evs.length) processEvents(evs);
      if (app.match !== m) return; // safety if finalize changed screens
      if (eng.phase === 'halftime' && !m.halfShown) {
        m.halfShown = true;
        openModal({ type: 'halftime' });
        app.sfx.whistle(false);
        render();
      } else if (eng.phase === 'fulltime' && !m.finished) {
        finalizeLive();
        return;
      }
    }
    if (app.aim?.active && !(eng.isUserSetPiece?.())) clearAim();
    app.view.updateMatch(dt, eng);
    updateHud(app, dt);
  } else if (app.view.mode === 'showcase') {
    app.view.updateShowcase(dt);
  }
  app.view.render();
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function togglePause() {
  if (app.ui.screen !== 'match' || !app.match) return;
  const md = app.ui.modal;
  if (!md || md.type === 'pause') {
    if (!md) { openModal({ type: 'pause' }); resetInput(); } else { app.ui.modal = null; resetInput(); }
    app.sfx.click();
    render();
  }
}

function toggleSound() {
  app.save.settings.sound = !app.save.settings.sound;
  app.sfx.setEnabled(app.save.settings.sound);
  persist();
  refreshHudSound(app);
  app.sfx.click();
  render();
}

/** Saved camera settings, always present and clean. */
function cameraSettings() {
  if (!app.save.settings.camera) app.save.settings.camera = normalizeCameraSettings();
  return app.save.settings.camera;
}

/** Push the camera settings to the live view (takes effect on the next frame). */
function applyCameraSettings() {
  if (app.view?.setCameraSettings) app.view.setCameraSettings(cameraSettings());
}

/** Close the camera panel: back to the pause menu when it was opened there. */
function closeCamera() {
  const md = app.ui.modal;
  if (!md || md.type !== 'camera') return;
  app.ui.modal = md.from === 'pause' && app.match ? { type: 'pause' } : null;
  app.sfx.back();
  render();
}

function handleEsc() {
  const t = document.activeElement;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { t.blur(); return; }
  const md = app.ui.modal;
  if (md) {
    if (md.type === 'camera') { closeCamera(); return; }
    if (md.type === 'pause') { app.ui.modal = null; resetInput(); app.sfx.back(); render(); return; }
    if (CLOSABLE.has(md.type)) { app.ui.modal = null; app.sfx.back(); render(); }
    return;
  }
  if (app.ui.screen === 'match') {
    openModal({ type: 'pause' });
    resetInput();
    app.sfx.click();
    render();
  }
}

function handleAction(action, el, e) {
  const ui = app.ui;
  const save = app.save;
  switch (action) {
    // ---- global -----------------------------------------------------------
    case 'nav-home':
      if (ui.screen === 'match') { leaveMatch('home'); } else { ui.screen = 'home'; ui.modal = null; ui.tab = 'overview'; }
      save.lastMode = null; persist(); app.sfx.back(); render();
      break;
    case 'toggle-sound':
    case 'hud-sound':
      toggleSound();
      break;
    case 'toggle-pause':
      togglePause();
      break;
    case 'close-modal':
      if (ui.modal && CLOSABLE.has(ui.modal.type)) { ui.modal = null; app.sfx.back(); render(); }
      break;
    case 'backdrop':
      if (e.target === el && el.dataset.closable === '1' && ui.modal) { ui.modal = null; app.sfx.back(); render(); }
      break;
    case 'set-minutes': {
      const v = Number(el.dataset.value);
      if ([2, 4, 6].includes(v)) { save.settings.matchMinutes = v; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'hud-touch-toggle': {
      const hud = $('hud-root');
      if (hud) hud.classList.toggle('touch-on');
      app.sfx.click();
      render();
      break;
    }

    // ---- Camera settings (FC 26 style) -------------------------------------
    case 'open-camera':
      openModal({ type: 'camera', from: el.dataset.from || 'top' });
      app.sfx.click();
      render();
      break;
    case 'close-camera':
      closeCamera();
      break;
    case 'cam-type': {
      const cam = cameraSettings();
      if (CAMERA_TYPES[el.dataset.id]) {
        cam.type = el.dataset.id;
        persist(); applyCameraSettings(); app.sfx.click(); render();
      }
      break;
    }
    case 'cam-custom': {
      cameraSettings().custom = el.dataset.value === '1';
      persist(); applyCameraSettings(); app.sfx.click(); render();
      break;
    }
    case 'cam-power': {
      cameraSettings().powerZoom = el.dataset.value === '1';
      persist(); applyCameraSettings(); app.sfx.click(); render();
      break;
    }
    case 'cam-reset': {
      const cam = cameraSettings();
      // Keep the chosen camera, reset the sliders and options to standard.
      Object.assign(cam, normalizeCameraSettings({ type: cam.type }));
      persist(); applyCameraSettings(); app.sfx.click(); render();
      break;
    }

    // ---- Your player (character customisation) -----------------------------
    case 'open-look':
      openModal({ type: 'look' });
      app.sfx.click();
      render();
      break;
    case 'look-tab':
      ui.lookTab = el.dataset.tab === 'traits' ? 'traits' : 'look';
      app.sfx.click();
      render();
      break;
    case 'trait-persona': {
      const tr = normalizeTraits(save.traits);
      const id = el.dataset.id;
      tr.personality = tr.personality === id ? null : id;
      save.traits = tr;
      persist();
      app.sfx.click();
      renderTraitsPanel(app);
      break;
    }
    case 'trait-ps': {
      const tr = normalizeTraits(save.traits);
      const id = el.dataset.id;
      const at = tr.playstyles.indexOf(id);
      if (at >= 0) tr.playstyles.splice(at, 1);
      else if (tr.playstyles.length < TRAIT_SLOTS) tr.playstyles.push(id);
      save.traits = normalizeTraits(tr);
      persist();
      app.sfx.click();
      renderTraitsPanel(app);
      break;
    }
    case 'trait-reset':
      save.traits = normalizeTraits();
      persist();
      app.sfx.click();
      renderTraitsPanel(app);
      break;
    case 'close-look':
      app.ui.modal = null;
      app.sfx.back();
      render();
      break;
    case 'look-set': {
      const key = el.dataset.key;
      const look = normalizeLook(save.look);
      if (!(key in look)) break;
      if (key === 'style' || key === 'accessory' || key === 'foot') look[key] = el.dataset.value;
      else look[key] = Number(el.dataset.value);
      save.look = normalizeLook(look);
      // Your character has one dominant foot: keep a career pro in step too.
      if (key === 'foot') setUserFoot(save.look.foot);
      persist();
      app.sfx.click();
      refreshLook();
      break;
    }
    case 'look-num': {
      const look = normalizeLook(save.look);
      const cur = look.number ?? lookNumber(app);
      const step = Number(el.dataset.step) || 1;
      look.number = Math.max(LOOK_NUMBER_MIN, Math.min(LOOK_NUMBER_MAX, cur + step));
      save.look = normalizeLook(look);
      if (save.career?.pro) { save.career.pro.number = look.number; save.career.pro.preferredNumber = look.number; }
      persist();
      app.sfx.click();
      refreshLook();
      break;
    }
    case 'look-reset': {
      save.look = defaultLook();
      // A career pro goes back to the club's automatic shirt number and the
      // default dominant foot, so the look and the career never disagree.
      setUserFoot(save.look.foot);
      if (save.career?.pro) {
        const auto = pickProNumber(save.career.pro.clubId, save.career.pro.position);
        save.career.pro.number = auto;
        save.career.pro.preferredNumber = auto;
      }
      persist();
      applyUserLook();
      app.sfx.click();
      render();
      break;
    }

    // ---- Manager ----------------------------------------------------------
    case 'open-manager':
      if (!save.manager) break;
      ui.screen = 'manager'; ui.tab = 'overview'; ui.modal = null; save.lastMode = 'manager'; persist(); app.sfx.confirm(); render();
      break;
    case 'new-manager':
      ui.mgrDraft = { name: '', archetypeId: 'motivator', clubId: 'liverpool' };
      ui.mgrReplace = !!save.manager;
      ui.screen = 'manager-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'mgr-arch':
      ui.mgrDraft.archetypeId = el.dataset.id; app.sfx.click(); render();
      break;
    case 'mgr-club':
      ui.mgrDraft.clubId = el.dataset.club; app.sfx.click(); render();
      break;
    case 'start-manager': {
      const st = createManagerState({
        managerName: (ui.mgrDraft.name ?? '').trim() || 'Alex Manager',
        archetypeId: ui.mgrDraft.archetypeId,
        clubId: ui.mgrDraft.clubId,
        seed: (Date.now() % 90000) + 17,
      });
      save.manager = st; save.lastMode = 'manager'; ui.mgrReplace = false; persist();
      ui.screen = 'manager'; ui.tab = 'overview'; ui.modal = null; app.sfx.confirm(); render();
      break;
    }
    case 'mgr-tab':
      ui.tab = el.dataset.tab || 'overview'; app.sfx.click(); render();
      break;
    case 'mgr-play':
      app.sfx.confirm(); startManagerLive();
      break;
    case 'mgr-sim': {
      const st = save.manager;
      if (!st || st.status !== 'active') break;
      const res = simulateManagerMatch(st);
      const rev = res ? finalizeManagerRound(st, res) : null;
      if (rev) {
        persist(); ui.tab = 'overview';
        openModal({ type: 'manager-review', review: rev });
        app.sfx.whistle(false); render();
      }
      break;
    }
    case 'mgr-focus': {
      const st = save.manager; if (!st) break;
      st.trainingFocus = el.dataset.id; persist(); app.sfx.click(); render();
      break;
    }
    case 'mgr-talk': {
      const st = save.manager; if (!st) break;
      st.teamTalk = el.dataset.id; persist(); app.sfx.click(); render();
      break;
    }
    case 'mgr-style': {
      const st = save.manager; if (!st) break;
      const sid = el.dataset.style;
      if (!sid || sid === st.styleId) break;
      openModal({ type: 'style-confirm', styleId: sid }); app.sfx.click(); render();
      break;
    }
    case 'mgr-style-confirm': {
      const st = save.manager; if (!st) break;
      const sid = el.dataset.style;
      const ok = setManagerStyle(st, sid);
      persist();
      ui.modal = null;
      app.sfx[ok ? 'confirm' : 'back']();
      showToast(ok ? `New system: ${styleName(sid)}. Familiarity ${Math.round(st.familiarity)}%.` : 'That system is already in use.', ok);
      render();
      break;
    }
    case 'mgr-player':
      openModal({ type: 'manager-player', playerId: el.dataset.id }); app.sfx.click(); render();
      break;
    case 'mgr-show-season': {
      const st = save.manager;
      if (st?.seasonReview) { openModal({ type: 'manager-season', review: st.seasonReview }); app.sfx.click(); render(); }
      break;
    }
    case 'mgr-next-season': {
      const st = save.manager;
      if (!st) break;
      const ok = startNextManagerSeason(st);
      if (ok) {
        persist(); ui.modal = null; ui.tab = 'overview'; app.sfx.confirm(); render();
      } else app.sfx.back();
      break;
    }

    // ---- Career -----------------------------------------------------------
    case 'open-career':
      if (!save.career) break;
      ui.screen = 'career'; ui.tab = 'overview'; ui.modal = null; save.lastMode = 'career'; persist(); app.sfx.confirm(); render();
      break;
    case 'new-career':
      ui.careerDraft = { name: '', position: 'ST', originId: 'dockyard', styleId: ORIGINS.dockyard.recommendedStyle, clubId: 'liverpool', nationId: 'england', foot: userFoot() };
      ui.carReplace = !!save.career;
      ui.screen = 'career-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'car-random-name': {
      ui.careerDraft.name = randomProName();
      app.sfx.click(); render();
      break;
    }
    case 'car-pos':
      ui.careerDraft.position = el.dataset.id; app.sfx.click(); render();
      break;
    case 'car-draft-foot':
      ui.careerDraft.foot = el.dataset.foot === 'left' ? 'left' : 'right'; app.sfx.click(); render();
      break;
    case 'pro-foot': {
      const st = save.career; if (!st) break;
      const r = setProFoot(st, el.dataset.foot);
      if (r.ok) {
        // Your character has one dominant foot across every mode.
        setUserFoot(st.pro.foot);
        persist(); app.sfx.confirm(); showToast(r.msg, true);
      }
      render();
      break;
    }
    case 'fp-foot': {
      setUserFoot(el.dataset.value);
      persist(); app.sfx.click(); render();
      break;
    }
    case 'car-origin': {
      const id = el.dataset.id;
      const o = ORIGINS[id];
      if (!o) break;
      ui.careerDraft.originId = id;
      ui.careerDraft.styleId = o.recommendedStyle;
      app.sfx.click(); render();
      break;
    }
    case 'car-style':
      if (PLAYSTYLES[el.dataset.style]) { ui.careerDraft.styleId = el.dataset.style; app.sfx.click(); render(); }
      break;
    case 'car-club':
      ui.careerDraft.clubId = el.dataset.club; app.sfx.click(); render();
      break;
    case 'car-nation':
      if (NATIONS[el.dataset.id]) { ui.careerDraft.nationId = el.dataset.id; app.sfx.click(); render(); }
      break;
    case 'start-career': {
      const d = ui.careerDraft;
      const name = (d.name ?? '').trim();
      if (name.length < 2) { showToast('Give your player a name first (2+ letters).', false); break; }
      const foot = d.foot === 'left' ? 'left' : 'right';
      const st = createCareerState({
        name, position: d.position, originId: d.originId, styleId: d.styleId, clubId: d.clubId,
        nationId: NATIONS[d.nationId] ? d.nationId : 'england',
        seed: (Date.now() % 90000) + 23, foot,
      });
      // Your custom shirt number carries into a new career (auto number if unset).
      if (save.look?.number != null) { st.pro.number = save.look.number; st.pro.preferredNumber = save.look.number; }
      save.career = st;
      setUserFoot(foot);
      save.lastMode = 'career'; ui.carReplace = false; persist();
      ui.screen = 'career'; ui.tab = 'overview'; ui.modal = null; app.sfx.confirm(); render();
      break;
    }
    case 'car-tab':
      ui.tab = el.dataset.tab || 'overview'; app.sfx.click(); render();
      break;
    case 'car-play':
      app.sfx.confirm(); startCareerLive();
      break;
    case 'car-sim': {
      const st = save.career;
      if (!st || st.status !== 'active') break;
      const res = simulateCareerMatch(st);
      const rev = res ? finalizeCareerRound(st, res) : null;
      if (rev) {
        persist(); ui.tab = 'overview';
        openModal({ type: 'career-review', review: rev });
        app.sfx.whistle(false); render();
      }
      break;
    }
    case 'upgrade-attr': {
      const st = save.career; if (!st) break;
      const r = upgradeProAttribute(st, el.dataset.key);
      if (r.ok) { persist(); app.sfx.confirm(); showToast(r.msg, true); } else { app.sfx.back(); showToast(r.msg, false); }
      render();
      break;
    }
    case 'car-decision': {
      const st = save.career;
      const md = ui.modal;
      if (!st || !md || md.type !== 'career-decision' || md.outcome) break;
      const out = resolveCareerDecision(st, Number(el.dataset.opt));
      if (!out) break;
      persist();
      ui.modal = { type: 'career-decision', pending: md.pending, outcome: out };
      app.sfx.confirm(); render();
      break;
    }
    case 'car-show-season': {
      const st = save.career;
      if (st?.seasonReview) { openModal({ type: 'career-season', review: st.seasonReview }); app.sfx.click(); render(); }
      break;
    }
    case 'car-next-season': {
      const st = save.career; if (!st) break;
      const clubId = el.dataset.club || null;
      const ok = startNextCareerSeason(st, clubId);
      if (ok) {
        persist(); ui.modal = null; ui.tab = 'overview'; app.sfx.confirm(); render();
      } else {
        app.sfx.back();
        const nat = st.national?.current;
        if (nat?.status === 'active') showToast(`Finish the ${nat.shortName} ${nat.year} with ${NATIONS[st.nationId]?.shortName ?? 'your nation'} first.`, false);
      }
      break;
    }
    case 'car-national-go':
      if (!save.career) break;
      ui.modal = null; ui.tab = 'nation'; app.sfx.click(); render();
      break;
    case 'nat-play':
      app.sfx.confirm(); startNationalLive();
      break;
    case 'nat-sim': {
      const st = save.career;
      if (!st || st.national?.current?.status !== 'active') break;
      const res = simulateNationalMatch(st);
      const rev = res ? finalizeNationalRound(st, res) : null;
      if (rev) {
        persist(); ui.tab = 'nation';
        openModal({ type: 'national-review', review: rev });
        app.sfx.whistle(false); render();
      }
      break;
    }

    // ---- World Cup --------------------------------------------------------
    case 'open-worldcup':
      if (!save.worldCup) { ui.screen = 'worldcup-setup'; ui.modal = null; app.sfx.click(); render(); break; }
      ui.screen = 'worldcup'; ui.tab = 'overview'; ui.modal = null; save.lastMode = 'worldcup'; persist(); app.sfx.confirm(); render();
      break;
    case 'new-worldcup':
      ui.wcNationId = save.worldCup && NATIONS[save.worldCup.nationId] ? save.worldCup.nationId : 'england';
      ui.screen = 'worldcup-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'wc-nation':
      if (NATIONS[el.dataset.id]) { ui.wcNationId = el.dataset.id; app.sfx.click(); render(); }
      break;
    case 'start-worldcup': {
      const nationId = NATIONS[ui.wcNationId] ? ui.wcNationId : 'england';
      const st = createWorldCupState({ nationId, seed: (Date.now() % 90000) + 31 });
      if (!st) { showToast('Pick a nation first.', false); break; }
      save.worldCup = st; save.lastMode = 'worldcup'; persist();
      ui.screen = 'worldcup'; ui.tab = 'overview'; ui.modal = null; app.sfx.confirm(); render();
      break;
    }
    case 'wc-tab':
      ui.tab = el.dataset.tab || 'overview'; app.sfx.click(); render();
      break;
    case 'wc-play':
      app.sfx.confirm(); startWorldCupLive();
      break;
    case 'wc-sim': {
      const st = save.worldCup;
      if (!st || st.status !== 'active') break;
      const res = simulateWorldCupMatch(st);
      const rev = res ? finalizeWorldCupRound(st, res) : null;
      if (rev) {
        persist(); ui.tab = 'overview';
        openModal({ type: 'worldcup-review', review: rev });
        app.sfx.whistle(false); render();
      }
      break;
    }
    case 'wc-player':
      openModal({ type: 'worldcup-player', playerId: el.dataset.id }); app.sfx.click(); render();
      break;
    case 'wc-upgrade': {
      const st = save.worldCup; if (!st) break;
      const r = upgradeSquadAttribute(st, el.dataset.id, el.dataset.key);
      if (r.ok) { persist(); app.sfx.confirm(); showToast(r.msg, true); } else { app.sfx.back(); showToast(r.msg, false); }
      render();
      break;
    }
    case 'wc-new':
      ui.wcNationId = save.worldCup && NATIONS[save.worldCup.nationId] ? save.worldCup.nationId : 'england';
      ui.screen = 'worldcup-setup'; ui.modal = null; app.sfx.click(); render();
      break;

    // ---- Defender mode ----------------------------------------------------
    case 'go-def':
      ui.screen = 'def-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'def-club': {
      const d = defState(app);
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      if (id === d.oppId) d.oppId = d.clubId;
      d.clubId = id;
      save.def = { ...save.def, ...d };
      persist(); app.sfx.click(); render();
      break;
    }
    case 'def-opp': {
      const d = defState(app);
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      if (id === d.clubId) d.clubId = d.oppId;
      d.oppId = id;
      save.def = { ...save.def, ...d };
      persist(); app.sfx.click(); render();
      break;
    }
    case 'def-min': {
      const v = Number(el.dataset.value);
      if ([2, 3, 4, 6].includes(v)) { save.def = { ...defState(app), minutes: v }; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'def-start':
      app.sfx.confirm(); startDefMatch();
      break;

    // ---- Goalkeeper mode --------------------------------------------------
    case 'go-gk':
      ui.screen = 'gk-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'gk-club': {
      const g = gkState(app);
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      if (id === g.oppId) g.oppId = g.clubId;
      g.clubId = id;
      save.gk = { ...save.gk, ...g };
      persist(); app.sfx.click(); render();
      break;
    }
    case 'gk-opp': {
      const g = gkState(app);
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      if (id === g.clubId) g.clubId = g.oppId;
      g.oppId = id;
      save.gk = { ...save.gk, ...g };
      persist(); app.sfx.click(); render();
      break;
    }
    case 'gk-diff': {
      const id = el.dataset.value;
      if (DIFFICULTIES[id]) { save.gk = { ...gkState(app), difficultyId: id }; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'gk-min': {
      const v = Number(el.dataset.value);
      if ([2, 3, 4, 6].includes(v)) { save.gk = { ...gkState(app), minutes: v }; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'gk-start':
      app.sfx.confirm(); startGkMatch();
      break;

    // ---- Freeplay ---------------------------------------------------------
    case 'go-freeplay':
      ui.screen = 'freeplay-setup'; ui.modal = null; app.sfx.click(); render();
      break;
    case 'fp-club': {
      const fp = save.freeplay;
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      fp.clubId = id;
      if (fp.oppId === id) fp.oppId = CLUB_IDS.find((c) => c !== id);
      fp.styleId = null;
      persist(); app.sfx.click(); render();
      break;
    }
    case 'fp-opp': {
      const fp = save.freeplay;
      const id = el.dataset.club;
      if (!CLUBS[id]) break;
      if (id === fp.clubId) {
        const oldOpp = fp.oppId;
        fp.oppId = id; fp.clubId = oldOpp; fp.styleId = null;
      } else fp.oppId = id;
      persist(); app.sfx.click(); render();
      break;
    }
    case 'fp-style': {
      const sid = el.dataset.style || null;
      save.freeplay.styleId = sid && PLAYSTYLES[sid] ? sid : null;
      persist(); app.sfx.click(); render();
      break;
    }
    case 'fp-diff': {
      const id = el.dataset.value;
      if (DIFFICULTIES[id]) { save.freeplay.difficultyId = id; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'fp-min': {
      const v = Number(el.dataset.value);
      if ([2, 3, 4, 6].includes(v)) { save.freeplay.minutes = v; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'fp-preset': {
      const id = el.dataset.value;
      if (GAMEPLAY_PRESETS[id]) { save.freeplay.preset = id; persist(); app.sfx.click(); render(); }
      break;
    }
    case 'start-freeplay':
      app.sfx.confirm(); startFreeplay();
      break;
    case 'fp-rematch': {
      if (app.match) break;
      const wasDef = app.ui.freeplayResult?.mode === 'def' || save.lastMode === 'def';
      const wasGk = app.ui.freeplayResult?.mode === 'gk' || save.lastMode === 'gk';
      ui.modal = null; app.sfx.confirm();
      if (wasDef) startDefMatch(); else if (wasGk) startGkMatch(); else startFreeplay();
      break;
    }
    case 'fp-change': {
      const wasDef = app.ui.freeplayResult?.mode === 'def' || save.lastMode === 'def';
      const wasGk = app.ui.freeplayResult?.mode === 'gk' || save.lastMode === 'gk';
      ui.modal = null; ui.screen = wasDef ? 'def-setup' : wasGk ? 'gk-setup' : 'freeplay-setup'; app.sfx.back(); render();
      break;
    }

    // ---- In-match / post-match --------------------------------------------
    case 'start-second-half': {
      const m = app.match;
      if (!m || ui.modal?.type !== 'halftime') break;
      ui.modal = null;
      resetInput();
      app.sfx.whistle(false);
      m.engine.resumeSecondHalf();
      render();
      break;
    }
    case 'skip-replay': {
      const eng = app.match?.engine;
      if (eng?.skipReplay?.()) {
        resetInput();
        app.sfx.click();
      }
      break;
    }
    case 'quit-match':
      forfeitMatch();
      break;
    case 'post-continue': {
      const md = ui.modal;
      if (!md) break;
      if (md.type === 'manager-review') {
        const st = save.manager;
        if (st && (st.status === 'sacked' || st.status === 'season-end') && st.seasonReview) {
          ui.modal = { type: 'manager-season', review: st.seasonReview };
        } else ui.modal = null;
      } else if (md.type === 'career-review') {
        const st = save.career;
        if (st && st.pendingDecision) ui.modal = { type: 'career-decision', pending: st.pendingDecision };
        else if (st && st.status === 'season-end' && st.seasonReview) ui.modal = { type: 'career-season', review: st.seasonReview };
        else ui.modal = null;
      } else if (md.type === 'national-review') {
        const st = save.career;
        const nat = st?.national?.current;
        // After the final national match the contract offers open.
        if (nat?.status === 'done' && st.status === 'season-end' && st.seasonReview) ui.modal = { type: 'career-season', review: st.seasonReview };
        else ui.modal = null;
      } else ui.modal = null;
      app.sfx.click(); render();
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Delegated events + keyboard
// ---------------------------------------------------------------------------

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  app.sfx.unlock();
  handleAction(el.dataset.action, el, e);
});

// Tap or click the pitch to skip a goal replay.
document.addEventListener('pointerdown', (e) => {
  if (app.ui.screen !== 'match' || app.ui.modal) return;
  const eng = app.match?.engine;
  if (eng?.phase !== 'replay') return;
  if (e.target.closest?.('[data-action], button')) return;
  if (eng.skipReplay()) resetInput();
});

// Draw a line on the pitch to take a penalty or free kick.
window.addEventListener('pointerdown', onAimPointerDown);
window.addEventListener('pointermove', onAimPointerMove, { passive: false });
window.addEventListener('pointerup', onAimPointerUp);
window.addEventListener('pointercancel', onAimPointerUp);

document.addEventListener('input', (e) => {
  // Camera sliders update live without re-rendering the panel (a re-render
  // would drop the drag). The label and the pitch preview change at once.
  const camKey = e.target?.dataset?.camRange;
  if (camKey) {
    const v = Math.round(Number(e.target.value));
    if (!Number.isFinite(v)) return;
    const cam = cameraSettings();
    cam[camKey] = v;
    const valEl = document.querySelector(`[data-cam-val="${camKey}"]`);
    if (valEl) valEl.textContent = String(v);
    const min = Number(e.target.min) || 0;
    const max = Number(e.target.max) || 20;
    e.target.style.setProperty('--p', `${Math.max(0, Math.min(100, ((v - min) / Math.max(1, max - min)) * 100))}%`);
    persist();
    applyCameraSettings();
    return;
  }
  const bind = e.target?.dataset?.bind;
  if (!bind) return;
  const v = e.target.value;
  if (bind === 'mgr-name') app.ui.mgrDraft.name = v;
  else if (bind === 'car-name') {
    app.ui.careerDraft.name = v;
    const nameOk = v.trim().length >= 2;
    const nameEl = document.querySelector('[data-live="pro-name"]');
    if (nameEl) nameEl.textContent = v.trim() || 'Your Pro';
    const warn = document.querySelector('[data-live="name-warn"]');
    if (warn) warn.hidden = nameOk;
    const btn = document.querySelector('[data-live="start"]');
    if (btn) btn.disabled = !nameOk;
  }
});

document.addEventListener('keydown', (e) => {
  const t = e.target;
  const tag = (t?.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || t?.isContentEditable;

  if (e.code === 'Escape') {
    handleEsc();
    return;
  }
  if (app.ui.screen !== 'match' || typing) return;
  const shotType = SHOT_KEY_TO_TYPE[e.code];
  if (e.repeat) {
    if (shotType || ['Space', 'KeyQ', 'KeyV', 'KeyP', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    return;
  }
  if (shotType) {
    // Hold any shot key to charge, release in the green zone for a timed finish.
    app.input.shotType = shotType;
    app.input.shotKey = e.code;
    app.input.shootHeld = true;
    app.input.shootDownEdge = true;
    e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'KeyW': case 'KeyA': case 'KeyS': case 'KeyD':
    case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight':
    case 'ShiftLeft': case 'ShiftRight':
      app.keys.add(e.code);
      e.preventDefault();
      break;
    case 'Space':
      if (e.shiftKey) app.input.throughEdge = true;
      else app.input.passEdge = true;
      e.preventDefault();
      break;
    case 'KeyV':
      app.input.throughEdge = true;
      e.preventDefault();
      break;
    case 'KeyQ':
      app.input.switchEdge = true;
      e.preventDefault();
      break;
    case 'KeyP':
      togglePause();
      e.preventDefault();
      break;
    case 'KeyM':
      toggleSound();
      break;
    default:
      break;
  }
});

document.addEventListener('keyup', (e) => {
  app.keys.delete(e.code);
  if (SHOT_KEY_TO_TYPE[e.code] && app.input.shootHeld && app.input.shotKey === e.code) {
    app.input.shootHeld = false;
    app.input.shootUpEdge = true;
  }
});

window.addEventListener('blur', () => {
  app.keys.clear();
  if (app.aim?.active) clearAim();
  if (app.input.shootHeld) {
    app.input.shootHeld = false;
    app.input.shootUpEdge = true;
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function init() {
  app.sfx = new Sfx();
  app.sfx.setEnabled(app.save.settings.sound !== false);
  try {
    app.view = new MatchView($('stage-canvas'));
    app.view.setCameraSettings(cameraSettings());
    app.view.setUserLook(app.save.look);
  } catch (err) {
    console.error('WebGL could not start:', err);
    app.view = null;
    document.body.classList.add('no-webgl');
    const note = document.createElement('div');
    note.className = 'webgl-note';
    note.setAttribute('role', 'alert');
    note.innerHTML = `${icon('info', 18)} <div><b>3D view is not available.</b><span>POLYFC could not start WebGL in this browser. Turn on hardware acceleration or try another browser, then reload. Simulation modes still work.</span></div>`;
    document.body.appendChild(note);
  }
  mountHud(app);
  render();
  requestAnimationFrame((t) => { lastT = t; requestAnimationFrame(frame); });
}

init();

// Expose for debugging in the console only.
window.__polyfc = app;
