// "Your player" character customisation menu: swatches, chips, shirt number
// and the data behind the live 3D preview.

import {
  LOOK_SKINS, LOOK_HAIRS, LOOK_STYLES, LOOK_BOOTS, LOOK_ACCESSORIES, normalizeLook,
} from '../data/look.js';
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

export function lookModalBody(app) {
  const look = normalizeLook(app.save.look);
  const num = lookNumber(app);
  return `<div class="modal-head">
      <div class="kicker">Your player</div>
      <h2>Customise your character</h2>
      <p class="modal-sub">Your look shows on your pro in Career and on your striker in other live matches.</p>
    </div>
    <div class="modal-body look-body">
      <div class="look-stage">
        <canvas id="look-canvas" aria-label="3D preview of your player"></canvas>
        <span class="look-tag">#${num} · ${esc(lookTeamName(app))}</span>
      </div>
      <div class="look-opts">
        ${swatchRow('Skin tone', 'skin', LOOK_SKINS, look.skin)}
        ${swatchRow('Hair colour', 'hair', LOOK_HAIRS, look.hair)}
        ${chipRow('Hair style', 'style', LOOK_STYLES, look.style)}
        ${swatchRow('Boots', 'boots', LOOK_BOOTS, look.boots)}
        ${chipRow('Accessory', 'accessory', LOOK_ACCESSORIES, look.accessory)}
        <div class="look-row">
          <span class="look-label">Shirt number</span>
          <div class="look-num" role="group" aria-label="Shirt number">
            <button class="look-step" data-action="look-num" data-step="-1" aria-label="Lower shirt number">−</button>
            <b data-look-num>${num}</b>
            <button class="look-step" data-action="look-num" data-step="1" aria-label="Higher shirt number">+</button>
          </div>
        </div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost btn-sm" data-action="look-reset">${icon('refresh', 14)} Reset look</button>
      <button class="btn btn-lime btn-sm" data-action="close-look">${icon('check', 15)} Done</button>
    </div>`;
}
