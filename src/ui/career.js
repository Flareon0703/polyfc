// Player Career screens: creation wizard, pro hub tabs, reviews and decisions.

import {
  CLUBS, CLUB_LIST, getRivalryBetween, getClubRivalry, prestigeStars,
} from '../data/clubs.js';
import { PLAYSTYLES, STYLE_ORDER, styleEdge } from '../data/playstyles.js';
import { POSITIONS, POSITION_ORDER, ORIGINS, ORIGIN_ORDER, targetLabel } from '../data/origins.js';
import {
  ATTRIBUTE_KEYS, GK_ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, getPlayerById, deriveFreeKick,
} from '../data/players.js';
import {
  NATIONS, CONTINENT_ORDER, nationsByContinent, getNationContinent,
} from '../data/nations.js';
import {
  CAREER_ROUNDS, CAREER_FAME_MAX, BALLON_DOR, ballonDorWatch, getOrigin, getRivalPlayer, getRivalClubId,
  getCareerNextInfo, getCareerTable, getCareerRoundResults, getProMarketValue, getStyleLevel,
  nextStyleLevel, seasonAvg, careerAvg, rivalSeasonAvg, rivalCareerAvg, STYLE_LEVELS, contributionCount, getCareerTitles,
} from '../engine/career.js';
import {
  NATIONAL_MIN_OVR, nationalFinishLabel, nextTournamentInfo, tournamentName,
  getNationalNextInfo, getNationalProgress,
} from '../engine/national.js';
import { nationTab } from './national.js';
import { buildProPlayer, pickProNumber } from '../engine/lineup.js';
import { getClubPosition, topScorers } from '../engine/league.js';
import {
  crest, icon, stylePill, rivalryBadge, meter, ring, bar, leagueTable, newsCard, esc, formPips,
  styleEdgeChip, emptyState, nl2p, stars, statCompare, prestige,
} from './parts.js';

const DIFF_ORDER = ['casual', 'pro', 'legend'];
export { DIFF_ORDER };

const attrName = (k) => (k === 'stamina' ? 'Stamina' : ATTRIBUTE_LABELS[k] ?? k);

export function randomProName() {
  const first = ['Rowan', 'Milo', 'Zara', 'Kofi', 'Ines', 'Dario', 'Yuki', 'Amara', 'Theo', 'Lina', 'Rafa', 'Nia', 'Ezra', 'Sami', 'Bea', 'Otis', 'Maya', 'Luca'];
  const last = ['Vex', 'Hart', 'Okoro', 'Vale', 'Mercer', 'Sato', 'Reyes', 'Quill', 'Brandt', 'Okafor', 'Lowe', 'Castillo', 'Frost', 'Adeyemi', 'Marlowe', 'Kerr'];
  return `${first[Math.floor(Math.random() * first.length)]} ${last[Math.floor(Math.random() * last.length)]}`;
}

export function careerDraftInfo(app) {
  const d = app.ui.careerDraft;
  const origin = ORIGINS[d.originId] ?? ORIGINS.dockyard;
  const pos = POSITIONS[d.position] ?? POSITIONS.ST;
  const styleId = PLAYSTYLES[d.styleId] ? d.styleId : origin.recommendedStyle;
  const displayName = (d.name ?? '').trim() || 'Your Pro';
  const foot = d.foot === 'left' ? 'left' : 'right';
  const pro = buildProPlayer({ name: displayName, position: d.position, originId: d.originId, styleId, foot });
  const rival = getPlayerById(origin.rivalPlayerId);
  const club = CLUBS[d.clubId] ?? CLUBS.liverpool;
  const number = pickProNumber(d.clubId, d.position);
  const nation = NATIONS[d.nationId] ?? NATIONS.england;
  const continent = getNationContinent(nation.id);
  return { origin, pos, styleId, pro, rival, club, number, displayName, nation, continent };
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export function careerSetupScreen(app) {
  const d = app.ui.careerDraft;
  const { origin, styleId, pro, rival, club, number, nation, continent } = careerDraftInfo(app);
  const style = PLAYSTYLES[styleId];
  const rivalClub = CLUBS[origin.rivalClubId];
  const nameOk = (d.name ?? '').trim().length >= 2;
  const replacing = !!(app.save.career && app.ui.carReplace);
  const bonusText = Object.entries(origin.bonuses)
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${attrName(k)}`)
    .join(', ');
  const fkVal = Number.isFinite(pro.attrs.freeKick) ? pro.attrs.freeKick : deriveFreeKick(pro.attrs);
  const foot = d.foot === 'left' ? 'left' : 'right';

  return `<div class="setup career-setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">Player Career</div>
        <h1>Create your pro</h1>
        <p class="page-sub">Pick an origin, a position and a playstyle. Your backstory, your rival and your first club all start here.</p>
      </div>
    </div>

    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('shirt', 18)} 1 · Who are you?</h2><span class="panel-hint">Your name goes on the back pages.</span></div>
          <div class="name-row">
            <input class="text-input" type="text" maxlength="22" placeholder="Your player name" value="${esc(d.name)}" data-bind="car-name" aria-label="Player name" />
            <button class="btn btn-ghost" data-action="car-random-name">${icon('refresh', 15)} Random name</button>
          </div>
          <div class="panel-head" style="margin-top:20px"><h2>${icon('bolt', 18)} Dominant foot</h2><span class="panel-hint">Free kicks use this foot to pick the shot type.</span></div>
          <div class="seg foot-seg" role="group" aria-label="Dominant foot">
            <button class="seg-btn ${foot !== 'left' ? 'selected' : ''}" data-action="car-draft-foot" data-foot="right">Right foot</button>
            <button class="seg-btn ${foot === 'left' ? 'selected' : ''}" data-action="car-draft-foot" data-foot="left">Left foot</button>
          </div>
          <p class="opt-desc">Right foot: draw left for outside of the foot, right for inside of the foot. Left foot: the other way round. Draw both ways for a knuckleball.</p>
          <div class="panel-head" style="margin-top:20px"><h2>${icon('target', 18)} Position</h2></div>
          <div class="pick-grid five">
            ${POSITION_ORDER.map((id) => {
              const p = POSITIONS[id];
              const top = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']
                .sort((a, b) => (p.base[b] + (origin.bonuses[b] ?? 0)) - (p.base[a] + (origin.bonuses[a] ?? 0))).slice(0, 2);
              return `<button class="pick-card ${d.position === id ? 'selected' : ''}" data-action="car-pos" data-id="${id}">
                <span class="pos-badge">${p.short}</span>
                <b>${esc(p.label)}</b>
                <p>${esc(p.blurb)}</p>
                <span class="pick-perk">${top.map((k) => `${attrName(k)} ${Math.round(p.base[k] + (origin.bonuses[k] ?? 0))}`).join(' · ')}</span>
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('book', 18)} 2 · Choose your origin</h2><span class="panel-hint">Each origin writes a different first chapter — and a different enemy.</span></div>
          <div class="origin-grid">
            ${ORIGIN_ORDER.map((id) => {
              const o = ORIGINS[id];
              const oRival = getPlayerById(o.rivalPlayerId);
              return `<button class="origin-card ${d.originId === id ? 'selected' : ''}" data-action="car-origin" data-id="${id}" style="--oc:${o.accent}">
                <span class="origin-kicker">${esc(o.label)}</span>
                <b>${esc(o.title)}</b>
                <p>${esc(o.blurb)}</p>
                <span class="origin-trait">${icon('spark', 13)} <b>${esc(o.trait.name)}</b> — ${esc(o.trait.desc)}</span>
                <span class="origin-rival">${icon('swords', 13)} Rival: ${esc(oRival.name)} (${esc(CLUBS[o.rivalClubId].shortName)})</span>
                ${d.originId === id ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('board', 18)} 3 · Playstyle</h2><span class="panel-hint">Recommended for ${esc(origin.title)}: ${esc(PLAYSTYLES[origin.recommendedStyle].name)}</span></div>
          <div class="chip-grid">
            ${STYLE_ORDER.map((id) => {
              const s = PLAYSTYLES[id];
              return `<button class="style-chip ${styleId === id ? 'selected' : ''}" data-action="car-style" data-style="${id}" style="--sc:${s.color}">
                <span class="chip-ico">${icon(s.icon, 16)}</span><b>${esc(s.name)}</b><small>${esc(s.title)}${id === origin.recommendedStyle ? ' · ★ origin pick' : ''}</small>
              </button>`;
            }).join('')}
          </div>
          <div class="style-detail" style="--sc:${style.color}">
            <div class="style-detail-head"><span class="style-ico">${icon(style.icon, 20)}</span><b>${esc(style.name)}</b><span class="style-title">“${esc(style.tagline)}”</span></div>
            <p>${esc(style.description)}</p>
            <div class="style-tags">
              <span class="tagline-tag">Boosts ${style.boosts.map((b) => esc(attrName(b).toLowerCase())).join(' + ')} (now and as you master it)</span>
              <span class="tagline-tag">Mastery badge: ${esc(style.masterBadge)}</span>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('flag', 18)} 4 · Your national team</h2><span class="panel-hint">Pick the country you want to play for. Reach ${NATIONAL_MIN_OVR} OVR to get called up.</span></div>
          <p class="dev-lead">A call-up needs ${NATIONAL_MIN_OVR} OVR. The <b>World Cup</b> comes every 4 years; <b>2 years after each World Cup</b> you can play in your continent's cup (for example AFCON for African nations, the Euros for European nations). You keep your place every cycle while you stay ${NATIONAL_MIN_OVR}+ OVR.</p>
          <div class="nat-pick-list">
            ${CONTINENT_ORDER.map((cid) => {
              const cont = getNationContinent(nationsByContinent(cid)[0]?.id);
              return `<div class="nat-pick-group">
                <div class="nat-pick-head"><b>${esc(cont.name)}</b><span>${esc(cont.cup)}</span></div>
                <div class="nat-pick-grid">
                  ${nationsByContinent(cid).map((n) => `<button class="nat-chip ${nation.id === n.id ? 'selected' : ''}" data-action="car-nation" data-id="${n.id}">
                    ${crest(n.id, 24)}<span>${esc(n.shortName)}</span><small>${n.rating}</small>${nation.id === n.id ? `<i class="tile-check">${icon('check', 12)}</i>` : ''}
                  </button>`).join('')}
                </div>
              </div>`;
            }).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('shield', 18)} 5 · Sign your first contract</h2><span class="panel-hint">Every club has a story for you — especially your hometown club and your rival's club.</span></div>
          <div class="club-grid">
            ${CLUB_LIST.map((c) => {
              const tag = c.id === origin.homeClub ? '<span class="club-tag home">Hometown</span>' : c.id === origin.rivalClubId ? '<span class="club-tag rival">Rival\'s club</span>' : '';
              return `<button class="club-tile ${d.clubId === c.id ? 'selected' : ''}" data-action="car-club" data-club="${c.id}">
                ${crest(c.id, 44)}
                <span class="club-tile-body">
                  <b>${esc(c.shortName)} ${tag}</b>
                  <span class="club-tile-sub">${esc(c.nickname)} · ${esc(c.city)}</span>
                  <span class="club-tile-meta">${stylePill(c.playstyle)} ${stars(prestigeStars(c), 5)}</span>
                  <span class="club-tile-sub">${esc(c.expectation.label)}</span>
                </span>
                ${d.clubId === c.id ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
        </section>
      </div>

      <aside class="setup-side">
        <div class="panel pro-preview" style="--oc:${origin.accent}">
          <div class="pp-top">
            <div class="pp-shirt" style="--kc:${club.colors.primary};--kt:${club.colors.secondary}"><span>${number}</span></div>
            <div class="pp-id">
              <div class="kicker">${esc(origin.title)}</div>
              <h2 data-live="pro-name">${esc((d.name ?? '').trim() || 'Your Pro')}</h2>
              <p>${esc(POSITIONS[d.position].label)} · ${esc(club.shortName)} · 18 years · ${pro.foot === 'left' ? 'Left' : 'Right'} foot</p>
            </div>
          </div>
          <div class="warn-box" data-live="name-warn" ${nameOk ? 'hidden' : ''}>${icon('info', 15)} Give your player a name (2+ letters) to sign the contract.</div>
          <div class="pp-numbers">
            <div class="big-ovr">${pro.ovr}<small>OVR</small></div>
            <div class="big-ovr ghost">${pro.potential}<small>POT</small></div>
            <div class="pp-value"><span class="kicker">Market value</span><b>$${Math.round((Math.pow(Math.max(1, pro.ovr - 45), 2) * 2600) / 1000)}k</b></div>
          </div>
          <div class="attrs">${ATTRIBUTE_KEYS.map((k) => `<div class="attr-row"><span>${ATTRIBUTE_LABELS[k]}</span>${bar(pro.attrs[k], { max: 100, tone: pro.attrs[k] >= 72 ? 'lime' : 'cyan' })}<b>${pro.attrs[k]}</b></div>`).join('')}</div>
          ${pro.role === 'GK' ? `<div class="attr-group"><div class="attr-group-title">Goalkeeper</div><div class="attrs">${GK_ATTRIBUTE_KEYS.map((k) => `<div class="attr-row"><span>${ATTRIBUTE_LABELS[k]}</span>${bar(pro.attrs[k], { max: 100, tone: pro.attrs[k] >= 72 ? 'lime' : 'cyan' })}<b>${pro.attrs[k]}</b></div>`).join('')}</div></div>` : ''}
          ${pro.role === 'MID' ? `<div class="attr-group"><div class="attr-group-title">Set pieces</div><div class="attrs"><div class="attr-row"><span>${ATTRIBUTE_LABELS.freeKick}</span>${bar(fkVal, { max: 100, tone: fkVal >= 72 ? 'lime' : 'cyan' })}<b>${fkVal}</b></div></div></div>` : ''}
          <div class="pp-nation">
            <div class="kicker">${icon('flag', 12)} National team · ${esc(continent.name)}</div>
            <div class="pp-nation-row">${crest(nation.id, 34)}<div><b>${esc(nation.name)}</b><span>${esc(nation.nickname)} · ${esc(continent.cup)}</span></div></div>
            <p>Called up at ${NATIONAL_MIN_OVR}+ OVR. World Cup every 4 years; ${esc(continent.cupShort)} 2 years later.</p>
          </div>
          <div class="pp-trait"><span class="kicker">${icon('spark', 12)} Origin trait · ${esc(origin.trait.name)}</span><p>${esc(bonusText)}</p></div>
          <div class="pp-rival">
            <div class="kicker">${icon('swords', 12)} Your personal rival</div>
            <div class="pp-rival-row">${crest(rivalClub.id, 34)}<div><b>${esc(rival.name)}</b><span>${esc(rivalClub.shortName)} · #${rival.number} · ${esc(rival.trait)}</span></div></div>
            <p>${esc(origin.whyRival.length > 170 ? `${origin.whyRival.slice(0, 168)}…` : origin.whyRival)}</p>
          </div>
          ${club.id === origin.rivalClubId ? `<div class="info-box">${icon('fire', 15)} <b>Bold move:</b> you are signing for your rival's club. ${esc(rival.name)} is now your team-mate — and the dressing room will be fascinating.</div>` : ''}
          ${club.id === origin.homeClub ? `<div class="info-box lime">${icon('home', 15)} <b>Hometown hero:</b> you grew up dreaming of ${esc(club.stadium)}. The fans already know your name.</div>` : ''}
          ${replacing ? `<div class="warn-box">${icon('info', 15)} Signing here replaces your current ${esc(CLUBS[app.save.career.pro.clubId]?.shortName ?? '')} player career.</div>` : ''}
          <button class="btn btn-lime btn-xl btn-block" data-action="start-career" data-live="start" ${nameOk ? '' : 'disabled'}>${icon('play', 18)} Sign for ${esc(club.shortName)} & begin</button>
          <p class="pp-foot">Season target: ${POSITIONS[d.position].targetContributions}+ ${targetLabel(d.position).toLowerCase()} and a 7.0 average rating.${d.position === 'GK' ? ' In live Goalkeeper career matches the opponents are much stronger than your team — simulate a match for an even contest.' : ''} Ballon d'Or contender at 89+ OVR with a great season.</p>
        </div>
      </aside>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

const CAR_TABS = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'development', label: 'Development', icon: 'bolt' },
  { id: 'nation', label: 'Nation', icon: 'flag' },
  { id: 'rival', label: 'Rival', icon: 'swords' },
  { id: 'story', label: 'Story', icon: 'book' },
  { id: 'league', label: 'League', icon: 'chart' },
];

export function careerHub(app) {
  const state = app.save.career;
  const pro = state.pro;
  const club = CLUBS[pro.clubId];
  const origin = getOrigin(state);
  const nation = NATIONS[state.nationId] ?? NATIONS.england;
  const natCur = state.national?.current ?? null;
  const natActive = natCur?.status === 'active';
  const tab = CAR_TABS.some((t) => t.id === app.ui.tab) ? app.ui.tab : 'overview';
  const mins = app.save.settings.matchMinutes ?? 4;
  const seasonOver = state.status === 'season-end';
  const earnedTitles = getCareerTitles(state).filter((t) => t.earned);
  const footLabel = pro.foot === 'left' ? 'Left foot' : 'Right foot';

  const head = `<div class="hub-head panel">
    <div class="hub-id">
      <button class="btn btn-ghost btn-sm hub-back" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <span class="hub-crest">${crest(club.id, 60)}</span>
      <div class="hub-title">
        <div class="kicker">Player Career · ${esc(origin.title)} · Season ${state.season}${seasonOver ? ' · Season complete' : ` · Round ${state.round} / ${CAREER_ROUNDS}`}</div>
        <h1>${esc(pro.name)} <span class="hub-nick">#${pro.number} · ${esc(club.shortName)}</span></h1>
        <div class="hub-meta"><span class="meta-chip">${icon('shirt', 12)} ${esc(POSITIONS[pro.position]?.label ?? pro.role)}</span><span class="meta-chip">${icon('star', 12)} ${pro.ovr} OVR · ${pro.potential} POT</span><span class="meta-chip">${icon('flag', 12)} ${esc(nation.shortName)}</span><span class="meta-chip">${icon('bolt', 12)} ${footLabel}</span>${(state.ballonDors ?? 0) > 0 ? `<span class="meta-chip bdor-chip">${icon('trophy', 12)} ${state.ballonDors} Ballon d'Or${state.ballonDors > 1 ? 's' : ''}</span>` : ''}${earnedTitles.map((t) => `<span class="meta-chip title-chip">${icon('trophy', 12)} ${esc(t.name)}</span>`).join('')}${stylePill(pro.styleId)}</div>
      </div>
    </div>
    <div class="hub-actions">
      ${seasonOver ? '' : `<div class="min-seg" title="Match length"><span>Length</span>${[2, 4, 6].map((m) => `<button class="mini-seg ${mins === m ? 'on' : ''}" data-action="set-minutes" data-value="${m}">${m}m</button>`).join('')}</div>
      <button class="btn btn-ghost" data-action="car-sim">${icon('tv', 16)} Sim Match</button>
      <button class="btn btn-lime" data-action="car-play">${icon('play', 16)} Play Match</button>`}
    </div>
  </div>`;

  let banner = '';
  if (natActive) {
    const nextInfo = getNationalNextInfo(natCur);
    banner = `<div class="banner banner-nation">${icon('globe', 18)} <span><b>${esc(natCur.name)} ${natCur.year}:</b> ${esc(nation.shortName)} — ${esc(getNationalProgress(natCur))}.${nextInfo ? ` Next: ${esc(nextInfo.label)}.` : ''}</span>
      <button class="btn btn-ghost btn-sm" data-action="car-tab" data-tab="nation">${icon('flag', 14)} Open ${esc(natCur.shortName)}</button>
      <button class="btn btn-lime btn-sm" data-action="nat-play">${icon('play', 14)} Play Match</button>
      <button class="btn btn-ghost btn-sm" data-action="nat-sim">${icon('tv', 14)} Sim Match</button></div>`;
  } else if (seasonOver && state.seasonReview) {
    banner = `<div class="banner">${icon('trophy', 18)} <span>Season ${state.season} is complete. Check your review and decide where you play next.</span>
        <button class="btn btn-ghost btn-sm" data-action="car-show-season">${icon('book', 14)} View review</button>
        <button class="btn btn-lime btn-sm" data-action="car-show-season">${icon('arrowRight', 14)} Contract offers</button></div>`;
  }

  let body = '';
  if (tab === 'overview') body = carOverview(app, state);
  else if (tab === 'development') body = carDevelopment(app, state);
  else if (tab === 'nation') body = nationTab(app, state);
  else if (tab === 'rival') body = carRival(app, state);
  else if (tab === 'story') body = carStory(app, state);
  else body = carLeague(app, state);

  return `<div class="hub">
    ${head}
    ${banner}
    <div class="tabs" role="tablist">
      ${CAR_TABS.map((t) => `<button class="tab ${tab === t.id ? 'active' : ''}" data-action="car-tab" data-tab="${t.id}">${icon(t.icon, 16)} ${t.label}${t.id === 'development' && state.development.skillPoints > 0 ? `<span class="tab-dot">${state.development.skillPoints}</span>` : ''}${t.id === 'nation' && natActive ? '<span class="tab-dot">!</span>' : ''}</button>`).join('')}
    </div>
    <div class="tab-body">${body}</div>
  </div>`;
}

function carFixtureCard(state) {
  const info = getCareerNextInfo(state);
  if (!info) return emptyState('No fixture scheduled.');
  const pro = state.pro;
  const club = CLUBS[pro.clubId];
  const { opp, rivalry, edge, isRivalMatch, isRivalTeammate, rival } = info;
  const venue = info.isHome ? club.stadium : opp.stadium;
  return `<section class="panel next-fixture">
    <div class="nf-top"><span class="kicker">Matchday ${state.round} · ${CAREER_ROUNDS} rounds</span><span class="venue-pill">${info.isHome ? `${icon('home', 13)} Home · ${esc(venue)}` : `${icon('flag', 13)} Away · ${esc(venue)}`}</span></div>
    <div class="nf-teams">
      <div class="nf-team ${info.isHome ? 'home' : ''}">${crest(club.id, 78)}<b>${esc(club.shortName)}</b><span>${info.isHome ? 'Home' : 'Away'}</span></div>
      <div class="nf-mid"><span class="nf-vs">vs</span>${rivalry ? rivalryBadge(rivalry) : ''}</div>
      <div class="nf-team ${!info.isHome ? 'home' : ''}">${crest(opp.id, 78)}<b>${esc(opp.shortName)}</b><span>${esc(opp.nickname)}</span></div>
    </div>
    <div class="nf-matchup">
      <div class="nf-styles">${stylePill(pro.styleId)}<span class="vs-small">vs</span>${stylePill(opp.playstyle)}</div>
      ${styleEdgeChip(edge)}
    </div>
    ${isRivalMatch ? `<div class="rival-callout">${icon('swords', 18)}<div><b>Rival watch: ${esc(rival.name)}</b><span>Your personal rival plays for ${esc(opp.shortName)}. This is the match the back pages care about.</span></div></div>` : ''}
    ${isRivalTeammate ? `<div class="info-box">${icon('swords', 15)} ${esc(rival.name)} is your team-mate at ${esc(club.shortName)}. Every goal you score is also a message to him.</div>` : ''}
    <p class="nf-blurb">${rivalry ? `${esc(rivalry.name)}: ${esc(rivalry.tagline)}` : `${esc(opp.name)} — managed by ${esc(opp.managerAI.name)} (${opp.managerAI.rating}).`}</p>
  </section>`;
}

function bdorRow(ok, label, value) {
  return `<div class="bdor-row ${ok ? 'ok' : 'miss'}"><span class="bdor-ico">${icon(ok ? 'check' : 'x', 12)}</span><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
}

function ballonDorPanel(state) {
  const w = ballonDorWatch(state);
  const won = state.ballonDors ?? 0;
  return `<section class="panel bdor ${won > 0 ? 'has-win' : ''}">
    <div class="panel-head"><h2>${icon('trophy', 18)} Ballon d'Or race</h2><span class="panel-hint">${won > 0 ? `${won} won` : w.eligible ? 'In the running' : `${w.minOvr}+ OVR needed`}</span></div>
    <div class="bdor-checks">
      ${bdorRow(w.checks.ovr, `Overall ${w.minOvr}+`, `${w.ovr} OVR`)}
      ${bdorRow(w.checks.apps, `${w.minApps}+ matches`, `${w.apps} played`)}
      ${bdorRow(w.checks.avg, `Avg rating ${w.minAvg.toFixed(1)}+`, w.avg.toFixed(2))}
      ${bdorRow(w.checks.contrib, `${w.needContrib}+ goal contributions`, `${w.contrib}`)}
      ${bdorRow(w.checks.target, `Season target (${w.needRating.toFixed(1)} avg)`, w.checks.target ? 'Met' : 'Not yet')}
    </div>
    <div class="info-box lime bdor-reward">${icon('spark', 15)} <span>Win it: <b>+${BALLON_DOR.reward.reputation} reputation</b>, <b>+${BALLON_DOR.reward.fans} fan love</b>, condition <b>${BALLON_DOR.reward.condition}</b>.</span></div>
    <p class="target-note">${w.eligible ? `${icon('check', 13)} Great season so far. Stay above every line until the final matchday to be a Ballon d'Or contender.` : "Hit every line by the end of the season to be a Ballon d'Or contender."}</p>
  </section>`;
}

function nationMiniPanel(state) {
  const nation = NATIONS[state.nationId] ?? NATIONS.england;
  const continent = getNationContinent(nation.id);
  const nat = state.national ?? {};
  const cur = nat.current ?? null;
  const eligible = state.pro.ovr >= NATIONAL_MIN_OVR;
  const nextBase = nextTournamentInfo(state.status === 'season-end' ? state.season + 1 : state.season);
  const next = nextBase ? { ...nextBase, ...tournamentName(nextBase.kind, nation.id) } : null;
  const statusLine = cur
    ? (cur.status === 'active'
      ? `${cur.name} ${cur.year} in progress: ${getNationalProgress(cur)}.`
      : `${cur.name} ${cur.year}: ${cur.finish === 'champion' ? 'Champions!' : nationalFinishLabel(cur.finish)}.`)
    : eligible ? `${NATIONAL_MIN_OVR}+ OVR — eligible for the next call-up.` : `Reach ${NATIONAL_MIN_OVR} OVR to be called up (you are ${state.pro.ovr}).`;
  return `<section class="panel nat-mini">
    <div class="panel-head"><h2>${icon('flag', 18)} National team</h2><span class="panel-hint">${esc(continent.cupShort)}</span></div>
    <div class="nat-mini-row">${crest(nation.id, 46)}<div><b>${esc(nation.name)}</b><span>${esc(nation.nickname)} · ${esc(continent.cup)}</span></div></div>
    <div class="fact-grid four">
      <div><span>Caps</span><b>${nat.caps ?? 0}</b></div>
      <div><span>Goals</span><b>${nat.goals ?? 0}</b></div>
      <div><span>Assists</span><b>${nat.assists ?? 0}</b></div>
      <div><span>OVR</span><b>${state.pro.ovr}</b></div>
    </div>
    <div class="info-box ${eligible || cur ? 'lime' : ''}">${icon(eligible || cur ? 'check' : 'info', 15)} <span>${esc(statusLine)}${next && !cur ? ` Next: ${esc(next.name)} ${next.year} (after Season ${next.season}).` : ''}</span></div>
    <button class="btn btn-ghost btn-block" data-action="car-tab" data-tab="nation">${icon('flag', 15)} Open Nation${cur?.status === 'active' ? ' <span class="tab-dot">!</span>' : ''}</button>
  </section>`;
}

function carOverview(app, state) {
  const pro = state.pro;
  const club = CLUBS[pro.clubId];
  const nation = NATIONS[state.nationId] ?? NATIONS.england;
  const dev = state.development;
  const styleLv = getStyleLevel(dev.styleXP);
  const nextLv = nextStyleLevel(dev.styleXP);
  const avg = seasonAvg(state);
  const last = state.lastReview && state.lastReview.season === state.season ? state.lastReview : null;
  const contrib = contributionCount(state);
  const target = state.seasonTarget;
  const contribPct = Math.min(100, (contrib / Math.max(1, target.contributions)) * 100);
  const ratingPct = Math.min(100, (avg / Math.max(0.1, target.rating)) * 100);

  const proCard = `<section class="panel rating-card">
    <div class="panel-head"><h2>${icon('shirt', 18)} Your condition</h2><span class="panel-hint">${pro.age} years · ${esc(club.shortName)}</span></div>
    <div class="rating-main">
      ${ring(pro.ovr, String(pro.ovr), `POT ${pro.potential}`, 'lime')}
      <div class="rating-side">
        ${meter('Condition', state.ratings.condition, { tone: 'cyan' })}
        ${meter('Morale', state.ratings.morale, { tone: 'coral' })}
        ${meter('Fan love', state.ratings.fans, { tone: 'gold', max: CAREER_FAME_MAX })}
        ${meter('Reputation', state.ratings.reputation, { tone: 'violet', max: CAREER_FAME_MAX })}
      </div>
    </div>
    <div class="record-row">
      <div><b>${state.stats.apps}</b><span>apps</span></div>
      <div><b>${state.stats.goals}</b><span>goals</span></div>
      <div><b>${state.stats.assists}</b><span>assists</span></div>
      <div><b>${avg.toFixed(2)}</b><span>avg rating</span></div>
      <div><b>${state.stats.motm}</b><span>MOTM</span></div>
    </div>
  </section>`;

  const targetCard = `<section class="panel expect-card">
    <div class="panel-head"><h2>${icon('target', 18)} Season target</h2><span class="panel-hint">${state.stats.apps} of ${CAREER_ROUNDS} matches played</span></div>
    <div class="target-row"><div class="target-label"><span>${targetLabel(pro.position)}</span><b>${contrib} / ${target.contributions}</b></div>${bar(contribPct, { tone: 'lime' })}</div>
    <div class="target-row"><div class="target-label"><span>Average rating</span><b>${avg.toFixed(2)} / ${target.rating.toFixed(1)}</b></div>${bar(ratingPct, { tone: 'cyan' })}</div>
    <p class="target-note">${contrib >= target.contributions && avg >= target.rating && state.stats.apps > 0 ? `${icon('check', 13)} Target met — keep it going to raise your potential.` : 'Meet both targets at the end of the season for bonus attribute points, reputation and fan love.'}</p>
    ${last ? `<div class="last-result">
      <div class="lr-head"><span class="tag ${last.outcome === 'W' ? 'win' : last.outcome === 'D' ? 'draw' : 'loss'}">${last.simulated ? 'Simulated' : 'Live'} · Matchday ${last.round}</span><b>${last.pro.rating.toFixed(1)} rating</b></div>
      <h4>${esc(last.headline.title)}</h4>
      <p>${esc(last.headline.body)}</p>
      <div class="delta-chips">
        <span class="delta-chip ${last.deltas.reputation > 0 ? 'up' : last.deltas.reputation < 0 ? 'down' : ''}">Rep ${last.deltas.reputation > 0 ? '+' : ''}${last.deltas.reputation.toFixed(1)}</span>
        <span class="delta-chip ${last.deltas.fans > 0 ? 'up' : last.deltas.fans < 0 ? 'down' : ''}">Fans ${last.deltas.fans > 0 ? '+' : ''}${last.deltas.fans.toFixed(1)}</span>
        <span class="delta-chip up">+${last.deltas.sp} AP</span>
        <span class="delta-chip up">+${last.deltas.styleXP} style XP</span>
      </div>
      ${last.rivalLine?.isRivalMatch ? `<p class="rival-line">${icon('swords', 13)} ${esc(last.rivalLine.text)}</p>` : ''}
    </div>` : ''}
  </section>`;

  const devCard = `<section class="panel">
    <div class="panel-head"><h2>${icon('bolt', 18)} Development</h2><span class="panel-hint">${dev.skillPoints} attribute point${dev.skillPoints === 1 ? '' : 's'} available</span></div>
    <div class="dev-mini">
      <div class="dev-mini-row"><span class="style-mini-ico" style="--sc:${PLAYSTYLES[pro.styleId].color}">${icon(PLAYSTYLES[pro.styleId].icon, 18)}</span><div><b>${esc(PLAYSTYLES[pro.styleId].name)} · ${esc(styleLv.name)}</b><small>${nextLv ? `${dev.styleXP} / ${nextLv.minXP} XP to ${nextLv.name}` : 'Mastery complete'}</small></div><span class="lv-badge">Lv ${styleLv.level}</span></div>
      ${bar(nextLv ? ((dev.styleXP - styleLv.minXP) / Math.max(1, nextLv.minXP - styleLv.minXP)) * 100 : 100, { tone: 'lime' })}
    </div>
    <p class="dev-note">${icon('spark', 13)} ${esc(pro.trait.name)}: ${esc(pro.trait.desc)}</p>
    <button class="btn btn-ghost btn-block" data-action="car-tab" data-tab="development">${icon('bolt', 15)} Open development ${dev.skillPoints > 0 ? `<span class="tab-dot">${dev.skillPoints}</span>` : ''}</button>
  </section>`;

  const news = `<section class="panel">
    <div class="panel-head"><h2>${icon('book', 18)} Your story so far</h2></div>
    <div class="news-list">${state.news.slice(0, 4).map((n) => newsCard(n, { compact: true })).join('')}</div>
  </section>`;

  return `<div class="grid-2">
    <div class="col-main">${carFixtureCard(state)}${targetCard}${news}</div>
    <div class="col-side">${proCard}${ballonDorPanel(state)}${nationMiniPanel(state)}${devCard}
      <section class="panel club-facts">
        <div class="panel-head"><h2>${icon('info', 18)} Pro file</h2></div>
        <div class="fact-grid">
          <div><span>Position</span><b>${esc(POSITIONS[pro.position]?.label ?? pro.role)}</b></div>
          <div><span>Shirt</span><b>#${pro.number}</b></div>
          <div><span>Age</span><b>${pro.age}</b></div>
          <div><span>Value</span><b>$${(getProMarketValue(state) / 1000).toFixed(0)}k</b></div>
          <div><span>Wage</span><b>$${(pro.wage / 1000).toFixed(1)}k/w</b></div>
          <div><span>Career apps</span><b>${state.careerTotals.apps}</b></div>
          <div><span>Nation</span><b>${esc(nation.shortName)}</b></div>
          <div><span>Caps</span><b>${state.national?.caps ?? 0}</b></div>
        </div>
      </section>
    </div>
  </div>`;
}

function carDevelopment(app, state) {
  const pro = state.pro;
  const dev = state.development;
  const style = PLAYSTYLES[pro.styleId];
  const styleLv = getStyleLevel(dev.styleXP);
  const nextLv = nextStyleLevel(dev.styleXP);
  const atPotential = pro.ovr >= pro.potential;
  const pct = nextLv ? ((dev.styleXP - styleLv.minXP) / Math.max(1, nextLv.minXP - styleLv.minXP)) * 100 : 100;
  const titles = getCareerTitles(state);
  const attrUpgradeRow = (k) => {
    const val = pro.attrs[k];
    const can = dev.skillPoints > 0 && val < 99 && !atPotential;
    return `<div class="attr-upgrade">
      <span class="au-name">${ATTRIBUTE_LABELS[k]}</span>
      ${bar(val, { max: 100, tone: val >= 80 ? 'lime' : val >= 65 ? 'cyan' : 'muted' })}
      <b class="au-val">${val}</b>
      <button class="btn btn-lime btn-sm au-btn" data-action="upgrade-attr" data-key="${k}" ${can ? '' : 'disabled'} title="${can ? `Upgrade ${ATTRIBUTE_LABELS[k]}` : (atPotential ? 'At potential' : dev.skillPoints <= 0 ? 'No attribute points' : 'Maxed')}">${icon('plus', 14)} 1 AP</button>
    </div>`;
  };

  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel">
        <div class="panel-head"><h2>${icon('bolt', 18)} Attributes</h2><span class="panel-hint">${dev.skillPoints} attribute point${dev.skillPoints === 1 ? '' : 's'} · ${pro.ovr} OVR / ${pro.potential} POT</span></div>
        <p class="dev-lead">Spend attribute points to raise attributes. A point raises overall only when it lands in a position's key attributes.${pro.role === 'GK' ? ' Goalkeeper attributes drive your keeper in Goalkeeper mode and Goalkeeper career.' : ''}${pro.role === 'MID' ? ' Free kick accuracy places your free kicks.' : ''}${atPotential ? ' You have hit your current potential — strong performances can raise it.' : ''}</p>
        <div class="attr-group">
          <div class="attr-group-title">Outfield</div>
          <div class="attr-upgrade-list">
            ${ATTRIBUTE_KEYS.map((k) => attrUpgradeRow(k)).join('')}
          </div>
        </div>
        ${pro.role === 'GK' ? `<div class="attr-group">
          <div class="attr-group-title">Goalkeeper</div>
          <div class="attr-upgrade-list">
            ${GK_ATTRIBUTE_KEYS.map((k) => attrUpgradeRow(k)).join('')}
          </div>
        </div>` : ''}
        ${pro.role === 'MID' ? `<div class="attr-group">
          <div class="attr-group-title">Set pieces</div>
          <div class="attr-upgrade-list">
            ${attrUpgradeRow('freeKick')}
          </div>
        </div>` : ''}
        <div class="attr-group">
          <div class="attr-group-title">Dominant foot</div>
          <div class="seg foot-seg" role="group" aria-label="Dominant foot">
            <button class="seg-btn ${pro.foot !== 'left' ? 'selected' : ''}" data-action="pro-foot" data-foot="right">${icon('bolt', 14)} Right foot</button>
            <button class="seg-btn ${pro.foot === 'left' ? 'selected' : ''}" data-action="pro-foot" data-foot="left">${icon('bolt', 14)} Left foot</button>
          </div>
          <p class="dev-lead">Free kicks: ${pro.foot === 'left' ? 'draw right for outside of the foot, left for inside of the foot' : 'draw left for outside of the foot, right for inside of the foot'}. Draw both ways for a knuckleball; go over the bar and then dip for a knuckleball dip.</p>
        </div>
        <div class="record-row">
          <div><b>${dev.xp}</b><span>career XP</span></div>
          <div><b>${dev.styleXP}</b><span>style XP</span></div>
          <div><b>${dev.skillPoints}</b><span>attribute points</span></div>
          <div><b>${pro.ovr}</b><span>overall</span></div>
          <div><b>${pro.potential}</b><span>potential</span></div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon(style.icon, 18)} ${esc(style.name)} mastery</h2><span class="panel-hint">${esc(style.title)} — “${esc(style.tagline)}”</span></div>
        <div class="mastery-top">
          ${ring(pct, `Lv ${styleLv.level}`, styleLv.name, 'lime')}
          <div>
            <p>${esc(style.description)}</p>
            <p class="mastery-bonus">${icon('spark', 13)} Current bonus: <b>+${styleLv.bonus}</b> to ${style.boosts.map((b) => esc(attrName(b).toLowerCase())).join(' and ')} in every match.</p>
            <p class="mastery-next">${nextLv ? `${nextLv.minXP - dev.styleXP} style XP until <b>${esc(nextLv.name)}</b> (+${nextLv.bonus} bonus).` : `Mastery complete. Badge earned: <b>${esc(style.masterBadge)}</b>.`}</p>
          </div>
        </div>
        <div class="level-track">
          ${STYLE_LEVELS.map((lvl) => `<div class="level-step ${dev.styleXP >= lvl.minXP ? 'done' : ''} ${lvl.level === styleLv.level ? 'current' : ''}">
            <span class="lv-num">${lvl.level}</span><b>${esc(lvl.name)}</b><small>${lvl.minXP} XP · +${lvl.bonus}</small>
          </div>`).join('')}
        </div>
        <p class="dev-note">${icon('star', 13)} Master ${esc(style.name)} to earn the <b>${esc(style.masterBadge)}</b> badge.</p>
      </section>
    </div>
    <div class="col-side">
      <section class="panel">
        <div class="panel-head"><h2>${icon('spark', 18)} Origin trait</h2></div>
        <div class="job-box">
          <div class="job-box-label">${esc(getOrigin(state).title)} · ${esc(getOrigin(state).trait.name)}</div>
          <p>${esc(getOrigin(state).trait.desc)}</p>
        </div>
        <div class="job-box">
          <div class="job-box-label">${icon('info', 13)} How to earn attribute points</div>
          <p>Every match gives 1 AP, plus bonus AP for wins, goals, 7.5+ ratings and Man of the Match. Meeting your season target adds +3 AP.</p>
        </div>
        <button class="btn btn-ghost btn-block" data-action="car-tab" data-tab="story">${icon('book', 15)} Read your backstory</button>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('trophy', 18)} Titles</h2><span class="panel-hint">Career milestones</span></div>
        <div class="title-list">
          ${titles.map((t) => `<div class="title-row ${t.earned ? 'earned' : ''}">
            <div class="title-info"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></div>
            <span class="title-state">${t.earned ? `${icon('check', 12)} Earned` : `${t.count} / ${t.target} ${esc(t.unit)}`}</span>
          </div>`).join('')}
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('info', 18)} Season record</h2></div>
        <div class="fact-grid">
          <div><span>Apps</span><b>${state.stats.apps}</b></div>
          <div><span>Goals</span><b>${state.stats.goals}</b></div>
          <div><span>Assists</span><b>${state.stats.assists}</b></div>
          <div><span>MOTM</span><b>${state.stats.motm}</b></div>
          <div><span>Record</span><b>${state.stats.wins}W ${state.stats.draws}D ${state.stats.losses}L</b></div>
          <div><span>Avg rating</span><b>${seasonAvg(state).toFixed(2)}</b></div>
        </div>
      </section>
    </div>
  </div>`;
}

function carRival(app, state) {
  const origin = getOrigin(state);
  const rival = getRivalPlayer(state);
  const rivalClub = CLUBS[getRivalClubId(state)];
  const myAvg = seasonAvg(state);
  const rAvg = rivalSeasonAvg(state);
  const myC = state.careerTotals;
  const rC = state.rivalStats.career;
  const myScore = state.stats.goals + state.stats.assists + myAvg * 2;
  const rScore = state.rivalStats.season.goals + state.rivalStats.season.assists + rAvg * 2;
  const edge = state.stats.apps === 0 && rC.apps === 0 ? 'level' : myScore > rScore + 0.05 ? 'you' : rScore > myScore + 0.05 ? 'rival' : 'level';
  const nextMeeting = state.fixtures
    .filter((f) => !f.played && f.round >= state.round && (f.home === rivalClub.id || f.away === rivalClub.id) && (f.home === state.pro.clubId || f.away === state.pro.clubId))
    .sort((a, b) => a.round - b.round)[0];
  const lastLine = state.lastReview?.rivalLine;

  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel rival-hero">
        <div class="rh-top">
          ${crest(rivalClub.id, 78)}
          <div class="rh-id">
            <div class="kicker">Personal rival · ${esc(rivalClub.name)}</div>
            <h2>${esc(rival.name)} <span class="rh-num">#${rival.number}</span></h2>
            <p>${esc(rival.pos)} · ${rival.age} years · ${esc(rival.nation)} · ${esc(rival.trait)} · ${rival.ovr} OVR</p>
          </div>
          <div class="rh-edge ${edge}">${edge === 'you' ? 'You lead' : edge === 'rival' ? 'Rival leads' : 'All square'}</div>
        </div>
        ${rival.quote ? `<blockquote class="pm-quote">“${esc(rival.quote)}”</blockquote>` : ''}
        <div class="story-text">${nl2p(rival.backstory)}</div>
        <div class="job-box">
          <div class="job-box-label">${icon('swords', 13)} Why ${esc(rival.name)} is your rival</div>
          <p>${esc(origin.whyRival)}</p>
        </div>
        ${state.pro.clubId === rivalClub.id ? `<div class="info-box">${icon('info', 15)} ${esc(rival.name)} is your team-mate now. The duel is fought in training and in the headlines — every goal you score counts on the personal scoreboard.</div>` : ''}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('chart', 18)} Head to head</h2><span class="panel-hint">${edge === 'you' ? 'You are ahead on the personal scoreboard' : edge === 'rival' ? `${esc(rival.name)} is ahead right now` : 'Level pegging'}</span></div>
        <div class="h2h-grid">
          <div class="h2h-card">
            <span class="kicker">This season</span>
            <div class="h2h-row"><span>Goals</span><b>${state.stats.goals}</b><i>${state.rivalStats.season.goals}</i></div>
            <div class="h2h-row"><span>Assists</span><b>${state.stats.assists}</b><i>${state.rivalStats.season.assists}</i></div>
            <div class="h2h-row"><span>Average rating</span><b>${myAvg.toFixed(2)}</b><i>${rAvg.toFixed(2)}</i></div>
            <div class="h2h-head"><span>You</span><span>${esc(rival.name.split(' ').slice(-1)[0])}</span></div>
          </div>
          <div class="h2h-card">
            <span class="kicker">Career</span>
            <div class="h2h-row"><span>Appearances</span><b>${myC.apps}</b><i>${rC.apps}</i></div>
            <div class="h2h-row"><span>Goals</span><b>${myC.goals}</b><i>${rC.goals}</i></div>
            <div class="h2h-row"><span>Assists</span><b>${myC.assists}</b><i>${rC.assists}</i></div>
            <div class="h2h-row"><span>Average rating</span><b>${careerAvg(state).toFixed(2)}</b><i>${rivalCareerAvg(state).toFixed(2)}</i></div>
            <div class="h2h-head"><span>You</span><span>${esc(rival.name.split(' ').slice(-1)[0])}</span></div>
          </div>
        </div>
        ${lastLine ? `<p class="rival-line">${icon('swords', 13)} ${esc(lastLine.text)}</p>` : ''}
      </section>
    </div>
    <div class="col-side">
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} Next meetings</h2></div>
        ${nextMeeting ? (() => {
    const isHome = nextMeeting.home === state.pro.clubId;
    return `<div class="next-meeting">
            <div class="nm-round">Round ${nextMeeting.round}</div>
            <div class="nm-teams">${crest(state.pro.clubId, 44)}<span>vs</span>${crest(rivalClub.id, 44)}</div>
            <b>${isHome ? `${esc(CLUBS[state.pro.clubId].shortName)} vs ${esc(rivalClub.shortName)}` : `${esc(rivalClub.shortName)} vs ${esc(CLUBS[state.pro.clubId].shortName)}`}</b>
            <span>${isHome ? `at ${esc(CLUBS[state.pro.clubId].stadium)}` : `at ${esc(rivalClub.stadium)}`}</span>
            ${getRivalryBetween(state.pro.clubId, rivalClub.id) ? rivalryBadge(getRivalryBetween(state.pro.clubId, rivalClub.id)) : ''}
          </div>`;
  })() : `<p class="muted-text">${state.pro.clubId === rivalClub.id ? 'You share a dressing room with your rival. The duel runs all season.' : 'No more meetings with your rival this season. The personal scoreboard is set.'}</p>`}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('star', 18)} Rival file</h2></div>
        <div class="fact-grid">
          <div><span>Club</span><b>${esc(rivalClub.shortName)}</b></div>
          <div><span>Prestige</span><b>${stars(prestigeStars(rivalClub), 5)}</b></div>
          <div><span>Style</span><b>${esc(PLAYSTYLES[rivalClub.playstyle].name)}</b></div>
          <div><span>Overall</span><b>${rival.ovr}</b></div>
        </div>
        <div class="job-box">
          <div class="job-box-label">${icon('fire', 13)} Rival's form this season</div>
          <p>${state.rivalStats.season.apps} apps · ${state.rivalStats.season.goals} goals · ${state.rivalStats.season.assists} assists · ${rAvg.toFixed(2)} avg rating.</p>
        </div>
      </section>
    </div>
  </div>`;
}

function carStory(app, state) {
  const origin = getOrigin(state);
  const hints = [null, 'Play your first senior match to unlock.', 'Face your rival or score 2 career goals to unlock.'];
  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel story-panel">
        <div class="panel-head"><h2>${icon('book', 18)} ${esc(origin.title)}</h2><span class="panel-hint">${esc(origin.label)} · ${state.chapter + 1} of ${origin.chapters.length} chapters unlocked</span></div>
        <div class="chapter-list">
          ${origin.chapters.map((ch, idx) => {
            const unlocked = idx <= state.chapter;
            return `<article class="chapter ${unlocked ? 'unlocked' : 'locked'}">
              <div class="chapter-head"><span class="chapter-num">${idx + 1}</span><h3>${esc(ch.title)}</h3>${unlocked ? `<span class="badge-lime">${icon('check', 12)} Unlocked</span>` : `<span class="badge-lock">${icon('lock', 12)} Locked</span>`}</div>
              ${unlocked ? `<div class="story-text">${nl2p(ch.text)}</div>` : `<div class="chapter-locked">${icon('lock', 20)}<p>${esc(hints[idx] ?? 'Keep playing to unlock this chapter.')}</p></div>`}
            </article>`;
          }).join('')}
        </div>
      </section>
    </div>
    <div class="col-side">
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} Timeline</h2></div>
        <div class="news-list timeline">${state.news.map((n) => newsCard(n)).join('')}</div>
      </section>
    </div>
  </div>`;
}

function carLeague(app, state) {
  const table = getCareerTable(state);
  const scorers = topScorers(state.scorers, 8);
  const results = getCareerRoundResults(state, state.round);
  const schedule = state.fixtures.filter((f) => f.home === state.pro.clubId || f.away === state.pro.clubId).sort((a, b) => a.round - b.round);
  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel">
        <div class="panel-head"><h2>${icon('chart', 18)} Poly League table</h2><span class="panel-hint">Season ${state.season}</span></div>
        ${leagueTable(table, { highlightClub: state.pro.clubId })}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} Matchday ${state.round} results</h2></div>
        <div class="fixture-list">
          ${results.map((f) => `<div class="fixture-row ${f.home === state.pro.clubId || f.away === state.pro.clubId ? 'mine' : ''}">
            <span class="fx-side home">${esc(f.homeName)} ${crest(f.home, 20)}</span>
            <span class="fx-score">${f.played ? `${f.scoreH} - ${f.scoreA}` : 'vs'}</span>
            <span class="fx-side away">${crest(f.away, 20)} ${esc(f.awayName)}</span>
          </div>`).join('')}
        </div>
      </section>
    </div>
    <div class="col-side">
      <section class="panel">
        <div class="panel-head"><h2>${icon('star', 18)} Golden Boot race</h2></div>
        ${scorers.length ? `<div class="scorer-list">${scorers.map((s, i) => `<div class="scorer-row ${s.playerId === 'pro' ? 'mine pro' : s.clubId === state.pro.clubId ? 'mine' : ''}">
          <span class="sc-pos">${i + 1}</span>
          ${crest(s.clubId ?? state.pro.clubId, 22)}
          <span class="scorer-name">${esc(s.playerId === 'pro' ? state.pro.name : s.name)}${s.playerId === 'pro' ? ' <small>(you)</small>' : ''}</span>
          <span class="scorer-stat">${s.goals}G ${s.assists}A</span>
        </div>`).join('')}</div>` : emptyState('No goals scored yet this season.')}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} ${esc(CLUBS[state.pro.clubId].shortName)} fixtures</h2></div>
        <div class="schedule-list">
          ${schedule.map((f) => {
    const isHome = f.home === state.pro.clubId;
    const oppId = isHome ? f.away : f.home;
    const mine = isHome ? f.scoreH : f.scoreA;
    const theirs = isHome ? f.scoreA : f.scoreH;
    const res = f.played ? (mine > theirs ? 'W' : mine === theirs ? 'D' : 'L') : null;
    const rivalClubId = getRivalClubId(state);
    const isRival = oppId === rivalClubId && state.pro.clubId !== rivalClubId;
    return `<div class="schedule-row ${f.round === state.round ? 'next' : ''} ${isRival ? 'derby' : ''}">
              <span class="sch-round">R${f.round}</span>
              <span class="sch-venue">${isHome ? 'H' : 'A'}</span>
              ${crest(oppId, 22)}
              <span class="sch-opp">${esc(CLUBS[oppId].shortName)}${isRival ? ` ${icon('swords', 11)}` : ''}</span>
              <span class="sch-res">${f.played ? `<i class="pip ${res === 'W' ? 'w' : res === 'D' ? 'd' : 'l'}">${res}</i> ${mine}-${theirs}` : (f.round === state.round ? '<span class="next-tag">Next</span>' : '—')}</span>
            </div>`;
  }).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Post-match review
// ---------------------------------------------------------------------------

export function careerReviewBody(app, review) {
  const state = app.save.career;
  if (!state) return '';
  const club = CLUBS[review.clubId];
  const opp = CLUBS[review.oppId];
  const s = review.stats;
  const pro = review.pro;
  const goalRow = (g, mine) => `<div class="goal-row ${mine ? 'for' : 'against'}">
    <span class="goal-min">${g.minute}'</span><span class="goal-ball">${icon('ball', 14)}</span>
    <span class="goal-name"><b>${esc(g.playerName)}</b>${g.assistName ? `<small>assist ${esc(g.assistName)}</small>` : ''}</span>
  </div>`;
  return `<div class="modal-head">
      <div class="kicker">${review.simulated ? 'Simulated match' : 'Full-time'} · Matchday ${review.round} · Season ${review.season}</div>
      <h2>${esc(review.headline.title)}</h2>
      ${review.rivalry ? rivalryBadge({ name: review.rivalry.name, color: '#FF6A4A' }) : ''}
    </div>
    <div class="modal-body review-body">
      <div class="score-banner">
        <div class="sb-team">${crest(club.id, 62)}<b>${esc(club.shortName)}</b><span>${review.isHome ? 'Home' : 'Away'}</span></div>
        <div class="sb-score"><span>${review.gf}</span><i>–</i><span>${review.ga}</span></div>
        <div class="sb-team">${crest(opp.id, 62)}<b>${esc(opp.shortName)}</b><span>${review.isHome ? 'Away' : 'Home'}</span></div>
      </div>

      <div class="pro-strip">
        <div class="ps-rating"><b>${pro.rating.toFixed(1)}</b><span>Your rating</span></div>
        <div class="ps-stat"><b>${pro.goals}</b><span>Goals</span></div>
        <div class="ps-stat"><b>${pro.assists}</b><span>Assists</span></div>
        <div class="ps-stat"><b>${pro.minutes}</b><span>Minutes</span></div>
        ${pro.motm ? `<div class="ps-motm">${icon('star', 15)} Man of the Match</div>` : ''}
      </div>
      <p class="review-text">${esc(review.headline.body)}</p>

      ${(review.goalsFor.length || review.goalsAgainst.length) ? `<div class="goal-list">
        ${review.goalsFor.map((g) => goalRow(g, true)).join('')}
        ${review.goalsAgainst.map((g) => goalRow(g, false)).join('')}
      </div>` : ''}

      <div class="stat-grid">
        ${statCompare('Possession', s.possession[0], s.possession[1], { suffix: '%' })}
        ${statCompare('Shots', s.shots[0], s.shots[1])}
        ${statCompare('On target', s.shotsOnTarget[0], s.shotsOnTarget[1])}
        ${statCompare('Pass accuracy', s.passAccuracy[0], s.passAccuracy[1], { suffix: '%' })}
        ${statCompare('Corners', s.corners[0], s.corners[1])}
      </div>

      <div class="review-ratings">
        <div class="rr-head"><h3>${icon('spark', 16)} Rewards & changes</h3><span class="grade-pill">${review.deltas.sp} AP · ${review.deltas.xp} XP</span></div>
        <div class="delta-chips big">
          <span class="delta-chip up">Style XP <b>+${review.deltas.styleXP}</b></span>
          <span class="delta-chip ${review.deltas.reputation > 0 ? 'up' : review.deltas.reputation < 0 ? 'down' : ''}">Reputation <b>${review.deltas.reputation > 0 ? '+' : ''}${review.deltas.reputation.toFixed(1)}</b></span>
          <span class="delta-chip ${review.deltas.fans > 0 ? 'up' : review.deltas.fans < 0 ? 'down' : ''}">Fans <b>${review.deltas.fans > 0 ? '+' : ''}${review.deltas.fans.toFixed(1)}</b></span>
          <span class="delta-chip ${review.deltas.morale > 0 ? 'up' : review.deltas.morale < 0 ? 'down' : ''}">Morale <b>${review.deltas.morale > 0 ? '+' : ''}${review.deltas.morale.toFixed(1)}</b></span>
          <span class="delta-chip ${review.deltas.condition > 0 ? 'up' : review.deltas.condition < 0 ? 'down' : ''}">Condition <b>${review.deltas.condition > 0 ? '+' : ''}${review.deltas.condition.toFixed(1)}</b></span>
        </div>
        ${review.newStyleLevel ? `<div class="info-box lime">${icon('spark', 15)} <b>${esc(PLAYSTYLES[state.pro.styleId].name)} mastery up:</b> you are now ${esc(review.newStyleLevel.name)} (+${review.newStyleLevel.bonus} to ${PLAYSTYLES[state.pro.styleId].boosts.join(' & ')}).</div>` : ''}
        ${review.rivalLine?.text ? `<p class="rival-line">${icon('swords', 13)} ${esc(review.rivalLine.text)}</p>` : ''}
        ${review.newMilestones.length ? `<div class="milestone-list">${review.newMilestones.map((m) => `<div class="milestone"><span class="tag">${esc(m.tag)}</span><b>${esc(m.title)}</b><p>${esc(m.text)}</p></div>`).join('')}</div>` : ''}
        ${review.unlockedChapter !== null ? `<div class="info-box">${icon('book', 15)} New backstory chapter unlocked: <b>${esc(getOrigin(state).chapters[review.unlockedChapter]?.title ?? '')}</b>. Read it in the Story tab.</div>` : ''}
        ${review.seasonEnd ? `<div class="info-box lime">${icon('trophy', 15)} That was the final matchday. Your season review is ready.</div>` : ''}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-lime btn-block" data-action="post-continue">Continue</button>
    </div>`;
}

// ---------------------------------------------------------------------------
// Career decision modal
// ---------------------------------------------------------------------------

export function careerDecisionBody(app, pending, outcome = null) {
  if (outcome) {
    const changes = Object.entries(outcome.attrChanges ?? {}).map(([k, v]) => `${ATTRIBUTE_LABELS[k] ?? k} +${v}`);
    return `<div class="modal-head">
        <div class="kicker">${esc(pending.kicker)} · Decision made</div>
        <h2>${esc(outcome.label)}</h2>
      </div>
      <div class="modal-body decision-body">
        <p class="review-text">${esc(outcome.outcome)}</p>
        ${changes.length ? `<div class="delta-chips">${changes.map((c) => `<span class="delta-chip up">${esc(c)}</span>`).join('')}</div>` : ''}
        ${outcome.styleLevelUp ? `<div class="info-box lime">${icon('spark', 15)} Playstyle mastery up: ${esc(outcome.styleLevelUp.name)}.</div>` : ''}
      </div>
      <div class="modal-foot"><button class="btn btn-lime btn-block" data-action="post-continue">Continue</button></div>`;
  }
  return `<div class="modal-head">
      <div class="kicker">${esc(pending.kicker)} · Career decision</div>
      <h2>${esc(pending.title)}</h2>
    </div>
    <div class="modal-body decision-body">
      <p class="review-text">${esc(pending.body)}</p>
      <div class="decision-options">
        ${pending.options.map((o, i) => `<button class="decision-opt" data-action="car-decision" data-opt="${i}">
          <b>${esc(o.label)}</b>
          <span>${esc(o.detail)}</span>
          <em>${icon('arrowRight', 15)}</em>
        </button>`).join('')}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Season review + contract offers
// ---------------------------------------------------------------------------

export function careerSeasonBody(app, review, { embedded = false } = {}) {
  const state = app.save.career;
  const pro = state.pro;
  const club = CLUBS[review.clubId];
  const rival = getRivalPlayer(state);
  const offers = review.offers ?? [];
  const awards = review.awards ?? {};
  const ballonDor = review.ballonDor ?? null;
  const international = review.international ?? null;
  const natCur = state.national?.current ?? null;
  const natPending = !!(natCur && natCur.status === 'active');
  const natDone = !!(natCur && natCur.status === 'done');
  const nation = NATIONS[state.nationId] ?? NATIONS.england;

  const head = `<div class="season-hero tone-${review.position === 1 ? 'lime' : review.targetMet ? 'cyan' : 'gold'}">
      <div class="sh-badge">${ring(review.avgRating * 10, review.avgRating.toFixed(2), 'Avg rating', review.targetMet ? 'lime' : 'cyan')}</div>
      <div class="sh-text">
        <div class="kicker">Season ${review.season} review · ${esc(club.name)}</div>
        <h2>${esc(club.shortName)} finish ${ordinal(review.position)} <span class="sh-pos">${review.targetMet ? 'Target met' : 'Target missed'}</span></h2>
        <p>${esc(review.verdict)}</p>
        <div class="delta-chips">
          <span class="delta-chip ${awards.goldenBoot ? 'up' : ''}">${icon('star', 12)} ${awards.goldenBoot ? 'Golden Boot winner' : 'Golden Boot: no'}</span>
          <span class="delta-chip ${awards.teamPOTY ? 'up' : ''}">${icon('heart', 12)} ${awards.teamPOTY ? 'Players\' Player of the Season' : 'Team POTY: no'}</span>
          <span class="delta-chip ${awards.champion ? 'up' : ''}">${icon('trophy', 12)} ${awards.champion ? 'League champion' : `${esc(CLUBS[review.championId].shortName)} champions`}</span>
          ${review.extraSP ? `<span class="delta-chip up">+${review.extraSP} bonus AP</span>` : ''}
          ${review.potentialGain ? `<span class="delta-chip up">Potential +${review.potentialGain}</span>` : ''}
          ${ballonDor?.won ? `<span class="delta-chip up bdor-chip">${icon('trophy', 12)} Ballon d'Or winner</span>` : ballonDor?.contender ? `<span class="delta-chip up">${icon('trophy', 12)} Ballon d'Or nominee · #${ballonDor.rank}</span>` : ''}
          ${international?.calledUp ? `<span class="delta-chip up">${icon('flag', 12)} Called up: ${esc(international.name)} ${international.year}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="grid-2 tight">
      <div class="col-main">
        <h3 class="mini-head">${icon('chart', 16)} Final table</h3>
        ${leagueTable(review.table, { highlightClub: review.clubId })}
      </div>
      <div class="col-side">
        <h3 class="mini-head">${icon('info', 16)} Your season</h3>
        <div class="fact-grid four">
          <div><span>Apps</span><b>${review.stats.apps}</b></div>
          <div><span>Goals</span><b>${review.stats.goals}</b></div>
          <div><span>Assists</span><b>${review.stats.assists}</b></div>
          <div><span>MOTM</span><b>${review.stats.motm}</b></div>
          <div><span>${review.role === 'GK' ? 'Clean sheets' : 'Contributions'}</span><b>${review.contributions} / ${review.target.contributions}</b></div>
          <div><span>Club record</span><b>${review.won}W ${review.drawn}D ${review.lost}L</b></div>
        </div>
        <h3 class="mini-head">${icon('swords', 16)} Rival scoreboard</h3>
        <div class="h2h-card">
          <div class="h2h-row"><span>Goals</span><b>${review.stats.goals}</b><i>${review.rival.goals}</i></div>
          <div class="h2h-row"><span>Assists</span><b>${review.stats.assists}</b><i>${review.rival.assists}</i></div>
          <div class="h2h-row"><span>Average rating</span><b>${review.avgRating.toFixed(2)}</b><i>${review.rival.avgRating.toFixed(2)}</i></div>
          <div class="h2h-head"><span>You</span><span>${esc(review.rival.name.split(' ').slice(-1)[0])}</span></div>
        </div>
        <p class="rival-line">${icon('swords', 13)} ${esc(review.rival.note)}</p>
      </div>
    </div>`;

  const bdorCard = ballonDor?.contender ? `<section class="panel bdor-result ${ballonDor.won ? 'won' : ''}">
      <div class="bdor-result-head">
        <span class="bdor-trophy">${icon('trophy', 26)}</span>
        <div>
          <div class="kicker">Ballon d'Or · Season ${review.season} vote</div>
          <h3>${ballonDor.won ? `${esc(pro.name)} wins the Ballon d'Or!` : `${esc(pro.name)} finishes ${ordinal(ballonDor.rank)} in the vote`}</h3>
          <p>${ballonDor.won
    ? `${esc(pro.name)} was voted the best player of the season at ${pro.ovr} OVR.${ballonDor.reward ? ` Reputation +${Number(ballonDor.reward.reputation).toFixed(1)}, fan love +${Number(ballonDor.reward.fans).toFixed(1)}, condition set to ${ballonDor.reward.condition}.${ballonDor.reward.maxed ? ` (The award is worth +${BALLON_DOR.reward.reputation} reputation and +${BALLON_DOR.reward.fans} fan love; you are at the ${CAREER_FAME_MAX} fame maximum.)` : ''}` : ''}`
    : `${esc(ballonDor.winnerName)} takes the trophy this year. A great season put ${esc(pro.name)} among the contenders.`}</p>
        </div>
      </div>
      ${ballonDor.won && ballonDor.reward ? `<div class="delta-chips big">
        <span class="delta-chip up">Reputation <b>+${Number(ballonDor.reward.reputation).toFixed(1)}</b></span>
        <span class="delta-chip up">Fan love <b>+${Number(ballonDor.reward.fans).toFixed(1)}</b></span>
        <span class="delta-chip up">Condition <b>${ballonDor.reward.condition}</b></span>
      </div>` : ''}
      <div class="bdor-vote-list">
        ${(ballonDor.table ?? []).map((r, i) => {
    const rClub = CLUBS[r.clubId];
    return `<div class="bdor-vote-row ${r.isPro ? 'mine' : ''} ${i === 0 ? 'top' : ''}">
            <span class="bdor-rank">${i + 1}</span>
            ${rClub ? crest(rClub.id, 20) : ''}
            <span class="bdor-name">${esc(r.name)}${r.isPro ? ' <small>(you)</small>' : ''}${rClub ? ` <small>${esc(rClub.shortName)}</small>` : ''}</span>
            <span class="bdor-stats">${r.goals}G ${r.assists}A</span>
            <span class="bdor-score">${Number(r.score).toFixed(1)}</span>
          </div>`;
  }).join('')}
      </div>
    </section>` : '';

  let intlCard = '';
  if (international) {
    if (international.calledUp) {
      intlCard = `<div class="info-box lime nat-callup-box">${icon('flag', 15)} <div><b>Called up! ${esc(nation.name)} · ${esc(international.name)} ${international.year}</b><span>${esc(pro.name)} is in the ${esc(nation.shortName)} squad for Group ${esc(international.group ?? '-')}${international.rivals?.length ? ` with ${esc(international.rivals.join(', '))}` : ''}. Report for duty, play or simulate your ${esc(nation.shortName)} matches, then choose your next club.</span></div></div>`;
    } else {
      intlCard = `<div class="warn-box">${icon('info', 15)} <b>Not called up for the ${esc(international.name)} ${international.year}.</b> A call-up needs ${NATIONAL_MIN_OVR} OVR; you finished the season on ${state.pro.ovr} OVR. Your ${esc(nation.shortName)} debut can come at the next tournament.</div>`;
    }
  }
  if (natDone && natCur) {
    intlCard += `<div class="info-box">${icon('trophy', 15)} <b>${esc(natCur.name)} ${natCur.year}:</b> ${natCur.userFinish === 'champion' ? 'Champions!' : esc(nationalFinishLabel(natCur.userFinish))}. ${natCur.proStats.goals} goal${natCur.proStats.goals === 1 ? '' : 's'} in ${natCur.proStats.apps} match${natCur.proStats.apps === 1 ? '' : 'es'}. Contract offers are open below.</div>`;
  }

  const contractSection = !natPending ? `<div class="contract-section">
      <h3 class="mini-head">${icon('shirt', 16)} Where next season?</h3>
      <p class="contract-lead">Your contract at ${esc(club.shortName)} runs out. Stay and build, or accept one of the offers on the table. Your rival will be watching either way.</p>
      <div class="offer-grid">
        <div class="offer-card stay">
          <div class="offer-top">${crest(club.id, 52)}<div><span class="kicker">Stay</span><h4>${esc(club.shortName)}</h4><span>${stars(prestigeStars(club), 5)}</span></div></div>
          <p class="offer-reason">Loyalty bonus, the fans sing your name, and the project keeps growing around you.</p>
          <div class="offer-nums"><span>Wage <b>$${(review.contract.wage / 1000).toFixed(1)}k/w</b></span><span>Fans <b>+4</b></span></div>
          <button class="btn btn-ghost btn-block" data-action="car-next-season" data-club="">${icon('home', 15)} Stay at ${esc(club.shortName)}</button>
        </div>
        ${offers.map((o) => {
    const c = CLUBS[o.clubId];
    return `<div class="offer-card">
            <div class="offer-top">${crest(o.clubId, 52)}<div><span class="kicker">Offer</span><h4>${esc(c.shortName)}</h4><span>${stars(prestigeStars(c), 5)}</span></div></div>
            <p class="offer-reason">${esc(o.reason)}</p>
            <div class="offer-nums"><span>Wage <b>$${(o.wage / 1000).toFixed(1)}k/w</b></span><span>Signing bonus <b>$${(o.bonus / 1000).toFixed(0)}k</b></span></div>
            <button class="btn btn-lime btn-block" data-action="car-next-season" data-club="${o.clubId}">${icon('arrowRight', 15)} Sign for ${esc(c.shortName)}</button>
          </div>`;
  }).join('')}
      </div>
    </div>` : '';

  if (embedded) {
    return `<div class="season-embedded panel">${head}${bdorCard}${intlCard}${contractSection}</div>`;
  }
  return `<div class="modal-head">
      <div class="kicker">Season complete${awards.champion ? ' · Champions' : ''}${ballonDor?.won ? ' · Ballon d\'Or winner' : ''}</div>
      <h2>Season ${review.season} review</h2>
    </div>
    <div class="modal-body season-body">${head}${bdorCard}${intlCard}${contractSection}</div>
    <div class="modal-foot">
      ${natPending && natCur
    ? `<button class="btn btn-lime btn-block" data-action="car-national-go">${icon('flag', 16)} Report for ${esc(natCur.shortName)} duty</button>`
    : `<button class="btn btn-ghost" data-action="post-continue">Close</button>`}
    </div>`;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const _carUiRefs = { DIFF_ORDER, CAREER_ROUNDS, getClubPosition, getClubRivalry, styleEdge };
