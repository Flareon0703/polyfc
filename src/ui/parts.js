// Shared UI building blocks: SVG icons, club crests, meters and small widgets.

import { CLUBS, RIVALRY_LIST, prestigeStars } from '../data/clubs.js';
import { TEAMS } from '../data/teams.js';
import { PLAYSTYLES } from '../data/playstyles.js';

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

export function nl2p(text) {
  return String(text ?? '')
    .split(/\n\n+/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// ---------------------------------------------------------------------------
// Icons (24x24 stroke icons)
// ---------------------------------------------------------------------------
const ICONS = {
  whistle: '<circle cx="9" cy="14" r="6"/><path d="M14 11h7v5h-5"/><circle cx="9" cy="14" r="1.5" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.4A3.9 3.9 0 0 1 12 8.2a3.9 3.9 0 0 1 7 2.4c0 5-7 9.4-7 9.4Z"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/><circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1.5" fill="currentColor" stroke="none"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  shield: '<path d="M12 3 19 6v6c0 4.2-3 7-7 9-4-2-7-4.8-7-9V6l7-3Z"/>',
  bolt: '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9Z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  press: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7"/>',
  tikitaka: '<circle cx="5" cy="17" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="6" r="1.8" fill="currentColor" stroke="none"/><circle cx="19" cy="16" r="1.8" fill="currentColor" stroke="none"/><path d="M6.2 15.4 10.8 7.8M13.4 7.5l4.3 6.8M7 17.4h10"/>',
  counter: '<path d="M3 12h12M11 6l6 6-6 6M20 6v12"/>',
  wing: '<path d="M5 21V4M5 5h13l-3.5 4L18 13H5"/>',
  total: '<path d="M4.5 12a7.5 7.5 0 0 1 13-5M19.5 12a7.5 7.5 0 0 1-13 5"/><path d="M17.5 3.5V7.5h-4M6.5 20.5v-4h4"/>',
  lowblock: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 12h18M9 6v6M15 6v6M6 12v6M12 12v6M18 12v6"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6v3H9z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8L12 3Z"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 3-1.5 4.8h-5L8 10.5l4-3ZM12 3v4.5M20.6 9.6l-4.6.9M18.2 19.2l-3.4-3.9M5.8 19.2l3.4-3.9M3.4 9.6l4.6.9"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  play: '<path d="M8 5l11 7-11 7V5Z" fill="currentColor" stroke="none"/>',
  arrowRight: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  swords: '<path d="M4 4l10 10M14 4 4 14M12 14l4 4M17 15l3 3M7 19l3-3M14 10l6 6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13M8 7h7"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8M20 16v-3"/>',
  glove: '<path d="M7 21v-4l-2-4V7a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v7l-2 6H7Z"/>',
  shirt: '<path d="M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3a3 3 0 0 1-8 0Z"/>',
  spark: '<path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5.5 5.5 0 0 1 4 5.8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',
  flag: '<path d="M5 21V4M5 5h13l-3 4 3 4H5"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2.2-4.8C9.6 10 11 8 12 3Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M12 18v3M8 3l4 3 4-3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18"/>',
};

export function icon(name, size = 20, cls = '') {
  const p = ICONS[name] ?? ICONS.ball;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// ---------------------------------------------------------------------------
// Club crests
// ---------------------------------------------------------------------------
const CREST_GLYPHS = {
  bridge: '<path d="M2 18h20M4 18V9h4v9M16 18V9h4v9M4 11c2.5-4 5-5.5 8-5.5s5.5 1.5 8 5.5"/>',
  crown: '<path d="M4 18 3 8l5 3.6L12 5l4 6.6L21 8l-1 10H4Z"/>',
  anchor: '<path d="M12 6v14M8 9h8M5 14c0 4 3 6 7 6s7-2 7-6"/><circle cx="12" cy="5" r="1.6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  anvil: '<path d="M4 8h17l-3 4h-4v3h5v4H6v-4h5v-3H8L4 8Z"/>',
  leaf: '<path d="M5 19C5 9 11 5 20 5c0 9-5 14-13 14M5 19l9-9"/>',
  wave: '<path d="M3 9c2.5-3 5-3 7.5 0S16 12 21 9M3 14c2.5-3 5-3 7.5 0s5.5 3 10.5 0M3 19c2.5-3 5-3 7.5 0s5.5 3 10.5 0"/>',
  bolt: '<path d="M13 3 6 13h5l-1 8 8-11h-5l1-7Z"/>',
  cross: '<path d="M12 4v16M6 9h12"/>',
  star: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 16.5 6.8 19.3l1-5.9L3.5 9.2l5.9-.8L12 3Z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3.2 3 13.8 0 17M12 3.5c-3 3.2-3 13.8 0 17"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2.2-4.8C9.6 10 11 8 12 3Z"/>',
  moon: '<path d="M15.5 4a8.5 8.5 0 1 0 4.3 14.6A7 7 0 0 1 15.5 4Z"/>',
  shield: '<path d="M12 3l7 3v6c0 4.2-3 7-7 9-4-2-7-4.8-7-9V6l7-3Z"/>',
  eagle: '<path d="M3 8l6 2 3-4 3 4 6-2-2 5-4 1-3 4-3-4-4-1-2-5Z"/>',
};

let crestSeq = 0;

export function crest(clubId, size = 48, cls = '') {
  const c = TEAMS[clubId];
  if (!c) return '';
  const id = `crest-clip-${++crestSeq}`;
  const { primary, secondary, accent } = c.colors;
  let pattern = '';
  switch (c.pattern) {
    case 'stripes':
      pattern = `<rect x="17" y="0" width="7" height="74" fill="${secondary}"/><rect x="40" y="0" width="7" height="74" fill="${secondary}"/>`;
      break;
    case 'hoops':
      pattern = `<rect x="0" y="19" width="64" height="10" fill="${secondary}"/><rect x="0" y="41" width="64" height="10" fill="${secondary}"/>`;
      break;
    case 'sash':
      pattern = `<polygon points="0,27 64,5 64,23 0,45" fill="${secondary}"/>`;
      break;
    case 'halves':
      pattern = `<rect x="32" y="0" width="32" height="74" fill="${secondary}"/>`;
      break;
    case 'diagonal':
      pattern = `<polygon points="0,0 38,0 0,46" fill="${secondary}"/><polygon points="64,40 64,74 22,74" fill="${secondary}"/>`;
      break;
    case 'pinstripes':
      pattern = `<rect x="13" y="0" width="2.4" height="74" fill="${secondary}"/><rect x="23" y="0" width="2.4" height="74" fill="${secondary}"/><rect x="37" y="0" width="2.4" height="74" fill="${secondary}"/><rect x="47" y="0" width="2.4" height="74" fill="${secondary}"/>`;
      break;
    case 'cross':
      pattern = `<rect x="27" y="0" width="10" height="74" fill="${secondary}"/><rect x="0" y="26" width="64" height="10" fill="${secondary}"/>`;
      break;
    default:
      pattern = '';
  }
  const glyph = CREST_GLYPHS[c.crestIcon] ?? CREST_GLYPHS.ball;
  const shield = 'M32 2 L60 9 V36 C60 52 47 63 32 70 C17 63 4 52 4 36 V9 Z';
  return `<svg class="crest ${cls}" width="${size}" height="${Math.round(size * 72 / 64)}" viewBox="0 0 64 72" aria-label="${esc(c.name)} crest">
    <defs><clipPath id="${id}"><path d="${shield}"/></clipPath></defs>
    <path d="${shield}" fill="${primary}"/>
    <g clip-path="url(#${id})">${pattern}</g>
    <circle cx="32" cy="33" r="17" fill="rgba(8,14,12,.5)"/>
    <g transform="translate(19.5 20.5) scale(1.04)" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
    <g transform="translate(19.5 20.5) scale(1.04)" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
    <path d="${shield}" fill="none" stroke="${accent}" stroke-width="2.6"/>
  </svg>`;
}

export function crestPair(clubA, clubB, size = 44) {
  return `<span class="crest-pair">${crest(clubA, size)}${crest(clubB, size)}</span>`;
}

// ---------------------------------------------------------------------------
// Small widgets
// ---------------------------------------------------------------------------

export function stars(n, max = 5) {
  let out = '';
  for (let i = 0; i < max; i++) out += `<span class="star ${i < n ? 'on' : ''}">${icon('star', 12)}</span>`;
  return `<span class="stars">${out}</span>`;
}

export function bar(value, { max = 100, tone = 'lime', small = false, delta = null } = {}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const dtxt = delta == null ? '' : `<span class="bar-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}">${delta > 0 ? '+' : ''}${Number(delta).toFixed(1).replace(/\.0$/, '')}</span>`;
  return `<span class="bar ${tone} ${small ? 'sm' : ''}"><span class="bar-fill" style="width:${pct.toFixed(1)}%"></span></span>${dtxt}`;
}

export function meter(label, value, opts = {}) {
  const max = opts.max ?? 100;
  const shown = opts.shown ?? Math.round(value);
  return `<div class="meter">
    <div class="meter-head"><span>${esc(label)}</span><b>${shown}${opts.suffix ?? ''}${opts.delta != null ? `<span class="bar-delta ${opts.delta > 0 ? 'up' : opts.delta < 0 ? 'down' : ''}"> ${opts.delta > 0 ? '+' : ''}${Number(opts.delta).toFixed(1).replace(/\.0$/, '')}</span>` : ''}</b></div>
    ${bar(value, { max, tone: opts.tone ?? 'lime' })}
  </div>`;
}

export function ring(value, label, sub = '', tone = 'lime', extra = '') {
  const pct = Math.max(0, Math.min(100, value));
  return `<div class="ring tone-${tone}" style="--pct:${pct.toFixed(1)}">
    <div class="ring-in">
      <div class="ring-val">${label}</div>
      ${sub ? `<div class="ring-sub">${sub}</div>` : ''}
      ${extra}
    </div>
  </div>`;
}

export function formPips(form = []) {
  if (!form.length) return '<span class="form-pips empty">—</span>';
  return `<span class="form-pips">${form.map((f) => `<i class="pip ${f === 'W' ? 'w' : f === 'D' ? 'd' : 'l'}" title="${f}">${f}</i>`).join('')}</span>`;
}

export function stylePill(styleId) {
  const s = PLAYSTYLES[styleId];
  if (!s) return '';
  return `<span class="style-pill" style="--sc:${s.color}">${icon(s.icon, 14)} ${esc(s.name)}</span>`;
}

export function styleEdgeChip(edge) {
  if (edge > 0) return `<span class="edge good">${icon('spark', 13)} Tactical edge</span>`;
  if (edge < 0) return `<span class="edge bad">${icon('info', 13)} Tough matchup</span>`;
  return `<span class="edge even">Even tactical battle</span>`;
}

export function prestige(club) {
  return stars(prestigeStars(club), 5);
}

export function newsCard(n, { compact = false } = {}) {
  const body = n.body ?? n.text ?? '';
  return `<article class="news-card ${compact ? 'compact' : ''} type-${esc(n.type ?? 'info')}">
    <div class="news-top"><span class="tag">${esc(n.tag ?? 'News')}</span><span class="news-meta">S${n.season ?? 1} · R${n.round ?? '-'}</span></div>
    <h4>${esc(n.title ?? '')}</h4>
    ${body ? (compact ? `<p>${esc(body.length > 150 ? `${body.slice(0, 148)}…` : body)}</p>` : nl2p(body)) : ''}
  </article>`;
}

export function leagueTable(rows, { highlightClub = null, teamCol = null } = {}) {
  if (!rows?.length) return '';
  const cols = ['P', 'W', 'D', 'L', 'GF', 'GA', 'GD'];
  return `<div class="table-wrap"><table class="league-table">
    <thead><tr><th class="pos">#</th><th class="club">Club</th>${cols.map((c) => `<th>${c}</th>`).join('')}<th>Pts</th><th class="form-col">Form</th></tr></thead>
    <tbody>${rows.map((r) => {
      const c = CLUBS[r.clubId];
      const mine = r.clubId === highlightClub || r.clubId === teamCol;
      const champ = r.pos === 1;
      return `<tr class="${mine ? 'mine' : ''} ${champ ? 'champ' : ''}">
        <td class="pos">${r.pos}</td>
        <td class="club"><span class="tbl-crest">${crest(r.clubId, 22)}</span><span class="tbl-name">${esc(c.shortName)}</span></td>
        <td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td>
        <td>${r.gf}</td><td>${r.ga}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td>
        <td class="pts">${r.pts}</td>
        <td class="form-col">${formPips(r.form)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

export function rivalryBadge(rivalry, small = false) {
  if (!rivalry) return '';
  return `<span class="rivalry-badge ${small ? 'sm' : ''}" style="--rc:${rivalry.color}">${icon('swords', small ? 12 : 14)} ${esc(rivalry.name)}</span>`;
}

export function rivalryStrip() {
  return RIVALRY_LIST.map((r) => {
    const [a, b] = r.clubs;
    return `<div class="rivalry-mini" style="--rc:${r.color}">
      <div class="rivalry-mini-crests">${crest(a, 34)}<span class="vs">${icon('swords', 14)}</span>${crest(b, 34)}</div>
      <div class="rivalry-mini-name">${esc(r.name)}</div>
      <div class="rivalry-mini-tag">${esc(r.tagline)}</div>
      <div class="heat-mini"><span style="width:${r.heat}%"></span></div>
    </div>`;
  }).join('');
}

export function statCompare(label, a, b, { suffix = '', pctA = null, pctB = null } = {}) {
  const total = Math.max(1, (pctA ?? a) + (pctB ?? b));
  const wa = ((pctA ?? a) / total) * 100;
  return `<div class="stat-compare">
    <div class="sc-head"><span class="sc-a">${a}${suffix}</span><span class="sc-label">${esc(label)}</span><span class="sc-b">${b}${suffix}</span></div>
    <div class="sc-bars"><span class="sc-fill a" style="width:${wa.toFixed(1)}%"></span><span class="sc-fill b" style="width:${(100 - wa).toFixed(1)}%"></span></div>
  </div>`;
}

export function emptyState(text) {
  return `<div class="empty">${icon('info', 18)} <span>${esc(text)}</span></div>`;
}
