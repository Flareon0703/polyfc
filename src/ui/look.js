// "Your player" character customisation menu: swatches, chips, shirt number
// and the data behind the live 3D preview.

import {
  LOOK_SKINS, LOOK_HAIRS, LOOK_STYLES, LOOK_BOOTS, LOOK_ACCESSORIES, normalizeLook,
} from '../data/look.js';
import {
  PERSONALITIES, PERSONALITY_ORDER, PLAYSTYLE_GROUPS, PLAYSTYLE_MAP, TRAIT_SLOTS, normalizeTraits,
} from '../data/traits.js';
import { CLUBS } from '../data/clubs.js';
import { getTeam } from '../data/teams.js';
import { icon, esc } from './parts.js';

/** Team whose kit the preview shows: your career club, manager club, nation or freeplay club. */
function lookTeamId(app) {
  const s = app.save;
  if (s.career?.pro?.clubId && CLUBS[s.career.pro.clubId]) return s.career.pro.clubId;
  if (s.manager?.clubId && CLUBS[s.manager.clubId]) return s.manager.clubId;
  if (s.worldCup?.nationId && getTeam(s.worldCup.nationId)) return s.worldCup.nationId;
  if (s.freeplay?.clubId && CLUBS[s.freeplay.clubId]) return s.freeplay.clubId;
  return 'liverpool';
}

export function lookKit(app) {
  const team = getTeam(lookTeamId(app)) ?? getTeam('liverpool');
  const c = team.colors;
  return { shirt: c.primary, trim: c.secondary, shorts: c.shorts, socks: c.socks, keeper: c.keeper };
}

export function lookTeamName(app) {
  return getTeam(lookTeamId(app))?.shortName ?? 'POLYFC';
}

/** Shirt number shown for your player: your pick, else the career number, else 9. */
export function lookNumber(app) {
  const look = normalizeLook(app.save.look);
  if (look.number != null) return look.number;
  if (app.save.career?.pro?.number) return app.save.career.pro.number;
  return 9;
}

function swatchRow(title, key, list, selected) {
  return `<div class="look-row">
    <span class="look-label">${esc(title)}</span>
    <div class="look-swatches" role="group" aria-label="${esc(title)}">
      ${list.map((o, i) => `<button class="look-swatch ${i === selected ? 'selected' : ''}" data-action="look-set" data-key="${key}" data-value="${i}" style="--c:${o.color}" aria-label="${esc(o.name)}" aria-pressed="${i === selected}" title="${esc(o.name)}"></button>`).join('')}
    </div>
  </div>`;
}

function chipRow(title, key, list, selected) {
  return `<div class="look-row">
    <span class="look-label">${esc(title)}</span>
    <div class="look-chips" role="group" aria-label="${esc(title)}">
      ${list.map((o) => `<button class="look-chip ${o.id === selected ? 'selected' : ''}" data-action="look-set" data-key="${key}" data-value="${o.id}" aria-pressed="${o.id === selected}">${esc(o.name)}</button>`).join('')}
    </div>
  </div>`;
}

function traitSlotsHtml(traits) {
  const picks = traits.playstyles.map((id) => `<span class="ts-pick">${esc(PLAYSTYLE_MAP[id]?.name ?? id)}</span>`).join('');
  const empty = Array.from({ length: Math.max(0, TRAIT_SLOTS - traits.playstyles.length) })
    .map(() => '<span class="ts-pick empty">Empty slot</span>').join('');
  return `<div class="trait-slots" data-trait-slots>
    <span class="ts-head">${icon('spark', 13)} PlayStyle slots <b data-trait-count>${traits.playstyles.length}/${TRAIT_SLOTS}</b></span>
    <div class="ts-row">${picks}${empty}</div>
  </div>`;
}

function traitsPanel(traits) {
  const full = traits.playstyles.length >= TRAIT_SLOTS;
  const personaCards = PERSONALITY_ORDER.map((id) => {
    const t = PERSONALITIES[id];
    return `<button class="persona-card ${traits.personality === id ? 'selected' : ''}" data-action="trait-persona" data-id="${id}" style="--pc:${t.color}" aria-pressed="${traits.personality === id}">
      <span class="persona-ico">${icon(t.icon, 18)}</span>
      <span class="persona-body"><b>${esc(t.name)}</b><small>${esc(t.tagline)}</small><span class="persona-desc">${esc(t.desc)}</span></span>
      ${traits.personality === id ? `<span class="persona-check">${icon('check', 12)}</span>` : ''}
    </button>`;
  }).join('');
  const groups = PLAYSTYLE_GROUPS.map((g) => `
    <div class="ps-group">
      <div class="ps-group-head"><b>${esc(g.name)}</b><span>${g.items.length} PlayStyles · ${esc(g.tagline)}</span></div>
      <div class="ps-chips">
        ${g.items.map((it) => {
          const on = traits.playstyles.includes(it.id);
          const locked = full && !on;
          return `<button class="ps-chip ${on ? 'selected' : ''}" data-action="trait-ps" data-id="${it.id}" data-group="${g.id}" aria-pressed="${on}" ${locked ? 'disabled' : ''} title="${esc(it.desc)}">
            <b>${esc(it.name)}</b><small>${esc(it.desc)}</small>
          </button>`;
        }).join('')}
      </div>
    </div>`).join('');
  return `<div class="trait-opts" data-traits-root="1">
    <div class="trait-note">${icon('info', 13)} These apply to one character only: your pro in Career, your keeper in Goalkeeper, or your striker in other live matches. Pick a Personality and up to ${TRAIT_SLOTS} PlayStyles.</div>
    <div class="trait-head"><h3>Personality</h3><span>Pick one. Tap it again to clear.</span></div>
    <div class="persona-grid" data-persona-grid>${personaCards}</div>
    <div class="trait-head"><h3>PlayStyles</h3><span>Choose up to ${TRAIT_SLOTS} from the six groups.</span></div>
    <div data-trait-slots-wrap>${traitSlotsHtml(traits)}</div>
    <div class="ps-groups" data-ps-groups>${groups}</div>
  </div>`;
}

export function lookModalBody(app) {
  const look = normalizeLook(app.save.look);
  const traits = normalizeTraits(app.save.traits);
  const num = lookNumber(app);
  const tab = app.ui.lookTab === 'traits' ? 'traits' : 'look';
  const opts = tab === 'traits'
    ? traitsPanel(traits)
    : `<div class="look-opts">
        ${swatchRow('Skin tone', 'skin', LOOK_SKINS, look.skin)}
        ${swatchRow('Hair colour', 'hair', LOOK_HAIRS, look.hair)}
        ${chipRow('Hair style', 'style', LOOK_STYLES, look.style)}
        ${swatchRow('Boots', 'boots', LOOK_BOOTS, look.boots)}
        ${chipRow('Accessory', 'accessory', LOOK_ACCESSORIES, look.accessory)}
        ${chipRow('Dominant foot', 'foot', [{ id: 'right', name: 'Right foot' }, { id: 'left', name: 'Left foot' }], look.foot)}
        <div class="look-row">
          <span class="look-label">Shirt number</span>
          <div class="look-num" role="group" aria-label="Shirt number">
            <button class="look-step" data-action="look-num" data-step="-1" aria-label="Lower shirt number">−</button>
            <b data-look-num>${num}</b>
            <button class="look-step" data-action="look-num" data-step="1" aria-label="Higher shirt number">+</button>
          </div>
        </div>
      </div>`;
  return `<div class="modal-head">
      <div class="kicker">Your player</div>
      <h2>Customise your character</h2>
      <p class="modal-sub">Your look, dominant foot and PlayStyles show on one character: your pro in Career, your keeper in Goalkeeper mode, or your striker in other live matches.</p>
    </div>
    <div class="look-tabs" role="tablist">
      <button class="look-tab ${tab === 'look' ? 'selected' : ''}" data-action="look-tab" data-tab="look" role="tab" aria-selected="${tab === 'look'}">Look</button>
      <button class="look-tab ${tab === 'traits' ? 'selected' : ''}" data-action="look-tab" data-tab="traits" role="tab" aria-selected="${tab === 'traits'}">Personality &amp; PlayStyles</button>
    </div>
    <div class="modal-body look-body ${tab === 'traits' ? 'look-body-traits' : ''}">
      <div class="look-stage">
        <canvas id="look-canvas" aria-label="3D preview of your player"></canvas>
        <span class="look-tag">#${num} · ${esc(lookTeamName(app))}</span>
      </div>
      ${opts}
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost btn-sm" data-action="${tab === 'traits' ? 'trait-reset' : 'look-reset'}">${icon('refresh', 14)} ${tab === 'traits' ? 'Reset traits' : 'Reset look'}</button>
      <button class="btn btn-lime btn-sm" data-action="close-look">${icon('check', 15)} Done</button>
    </div>`;
}

/** Redraw the PlayStyles panel in place after a Personality or PlayStyle change. */
export function renderTraitsPanel(app) {
  const root = document.querySelector('[data-traits-root]');
  if (!root) return;
  const traits = normalizeTraits(app.save.traits);
  const tmp = document.createElement('div');
  tmp.innerHTML = traitsPanel(traits);
  const next = tmp.firstElementChild;
  if (next) root.replaceWith(next);
}
