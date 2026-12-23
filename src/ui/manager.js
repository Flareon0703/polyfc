// Manager Mode screens: job setup, club hub tabs, player modal, reviews.

import {
  CLUBS, CLUB_IDS, CLUB_LIST, RIVALRY_LIST, RIVALRIES, getClubRivalry, getRivalryBetween, prestigeStars,
} from '../data/clubs.js';
import { PLAYSTYLES, STYLE_ORDER, styleName } from '../data/playstyles.js';
import {
  MANAGER_ARCHETYPES, MANAGER_ARCHETYPE_ORDER, TRAINING_FOCUS, TRAINING_ORDER, TEAM_TALKS, TEAM_TALK_ORDER, DIFFICULTIES,
} from '../data/origins.js';
import {
  ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, getMarqueeForClub, getPlayerById, getSquad,
} from '../data/players.js';
import {
  RATING_KEYS, RATING_LABELS, ROUNDS_PER_SEASON, boardMood, getManagerArchetype, getManagerDerbyRecord,
  getManagerMatchBoosts, getManagerNextInfo, getManagerRoundResults, getManagerSchedule, getManagerSquadRows,
  getManagerTable, getStyleFamiliarityLabel, getTeamTalk, getTrainingFocus, managerGrade, managerOverall, ordinal,
} from '../engine/manager.js';
import { getClubPosition, topScorers } from '../engine/league.js';
import {
  crest, icon, stylePill, rivalryBadge, meter, ring, bar, leagueTable, newsCard, esc, formPips,
  styleEdgeChip, emptyState, nl2p, stars, statCompare, prestige, rivalryStrip,
} from './parts.js';

const ROLE_NAMES = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };
const DIFF_ORDER = ['casual', 'pro', 'legend'];

function boostList(boosts) {
  const out = [];
  for (const key of Object.keys(boosts)) {
    if (Math.abs(boosts[key]) < 0.01) continue;
    const label = key === 'stamina' ? 'Stamina' : (ATTRIBUTE_LABELS[key] ?? key);
    out.push(`${label} +${Number(boosts[key]).toFixed(1).replace(/\.0$/, '')}`);
  }
  return out;
}

function attrsBlock(attrs) {
  return `<div class="attrs">${ATTRIBUTE_KEYS.map((k) => `
    <div class="attr-row"><span>${ATTRIBUTE_LABELS[k]}</span>${bar(attrs[k], { max: 100, tone: attrs[k] >= 80 ? 'lime' : attrs[k] >= 65 ? 'cyan' : 'muted' })}<b>${attrs[k]}</b></div>
  `).join('')}</div>`;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

export function managerSetupScreen(app) {
  const draft = app.ui.mgrDraft;
  const club = CLUBS[draft.clubId] ?? CLUBS.liverpool;
  const arch = MANAGER_ARCHETYPES[draft.archetypeId] ?? MANAGER_ARCHETYPES.motivator;
  const style = PLAYSTYLES[club.playstyle];
  const star = getMarqueeForClub(club.id);
  const rivalry = getClubRivalry(club.id);
  const rivalClub = CLUBS[club.rival];
  const replacing = app.save.manager && app.ui.mgrReplace;

  return `<div class="setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">Manager Mode</div>
        <h1>Take a job</h1>
        <p class="page-sub">Choose who you are and which club trusts you with their season. The board's expectation is already on your desk.</p>
      </div>
    </div>

    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('users', 18)} Your name</h2></div>
          <input class="text-input" type="text" maxlength="24" placeholder="e.g. Alex Morgan" value="${esc(draft.name)}" data-bind="mgr-name" aria-label="Manager name" />
          <div class="panel-head" style="margin-top:20px"><h2>${icon('whistle', 18)} Your background</h2></div>
          <div class="pick-grid three">
            ${MANAGER_ARCHETYPE_ORDER.map((id) => {
              const a = MANAGER_ARCHETYPES[id];
              return `<button class="pick-card ${draft.archetypeId === id ? 'selected' : ''}" data-action="mgr-arch" data-id="${id}">
                <span class="pick-ico">${icon(a.icon, 22)}</span>
                <b>${esc(a.name)}</b>
                <span class="pick-kicker">${esc(a.label)}</span>
                <p>${esc(a.blurb)}</p>
                <span class="pick-perk">${icon('spark', 13)} ${esc(a.perk)}</span>
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>${icon('shield', 18)} Choose your club</h2><span class="panel-hint">Prestige shapes the board's patience — and the squad you inherit.</span></div>
          <div class="club-grid">
            ${CLUB_LIST.map((c) => {
              const mq = getMarqueeForClub(c.id);
              return `<button class="club-tile ${draft.clubId === c.id ? 'selected' : ''}" data-action="mgr-club" data-club="${c.id}">
                ${crest(c.id, 44)}
                <span class="club-tile-body">
                  <b>${esc(c.shortName)}</b>
                  <span class="club-tile-sub">${esc(c.nickname)} · ${esc(c.city)}</span>
                  <span class="club-tile-meta">${stylePill(c.playstyle)} ${stars(prestigeStars(c), 5)}</span>
                  <span class="club-tile-sub">${esc(mq?.name ?? '')} leads the line · ${esc(c.expectation.label)}</span>
                </span>
                ${draft.clubId === c.id ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
        </section>
      </div>

      <aside class="setup-side">
        <div class="panel job-card">
          <div class="job-top">
            ${crest(club.id, 84)}
            <div>
              <div class="kicker">${esc(club.city)} · since ${club.founded}</div>
              <h2>${esc(club.name)}</h2>
              <p class="job-nick">${esc(club.nickname)} · ${esc(club.stadium)}</p>
              <div class="job-tags">${stylePill(club.playstyle)} ${stars(prestigeStars(club), 5)}</div>
            </div>
          </div>
          <p class="job-motto">“${esc(club.motto)}”</p>

          <div class="job-box">
            <div class="job-box-label">${icon('target', 14)} Board expectation</div>
            <b>${esc(club.expectation.label)}</b>
            <p>${esc(club.expectation.detail)}</p>
          </div>
          <div class="job-box">
            <div class="job-box-label">${icon('board', 14)} Your starting idea: ${esc(style.name)}</div>
            <p>${esc(style.tagline)} ${esc(style.description)}</p>
            <div class="style-tags">
              <span class="tagline-tag good">Beats ${style.beats.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
              <span class="tagline-tag bad">Struggles vs ${style.losesTo.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
            </div>
          </div>
          ${star ? `<div class="job-star">
            <div class="job-box-label">${icon('star', 14)} Dressing-room leader</div>
            <b>${esc(star.name)} <span>#${star.number} · ${esc(star.trait)} · ${star.ovr} OVR</span></b>
            ${star.quote ? `<p>“${esc(star.quote)}”</p>` : ''}
          </div>` : ''}
          <div class="job-box">
            <div class="job-box-label">${icon('swords', 14)} ${esc(rivalry?.name ?? 'Rivalry')}</div>
            <p>${esc(rivalry?.tagline ?? '')} ${esc(rivalClub.shortName)} are waiting.</p>
          </div>
          <div class="job-box">
            <div class="job-box-label">${icon(arch.icon, 14)} ${esc(arch.name)}</div>
            <p>${esc(arch.perk)}</p>
          </div>
          ${replacing ? `<div class="warn-box">${icon('info', 15)} Starting a new job replaces your current ${esc(CLUBS[app.save.manager.clubId].shortName)} save.</div>` : ''}
          <button class="btn btn-lime btn-xl btn-block" data-action="start-manager">${icon('whistle', 18)} ${replacing ? 'Start new career' : 'Take the job'}</button>
        </div>
      </aside>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

const MGR_TABS = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'squad', label: 'Squad', icon: 'users' },
  { id: 'tactics', label: 'Tactics', icon: 'board' },
  { id: 'league', label: 'League', icon: 'chart' },
  { id: 'rivalries', label: 'Rivalries', icon: 'swords' },
];

export function managerHub(app) {
  const state = app.save.manager;
  const club = CLUBS[state.clubId];
  const info = getManagerNextInfo(state);
  const tab = MGR_TABS.some((t) => t.id === app.ui.tab) ? app.ui.tab : 'overview';
  const mins = app.save.settings.matchMinutes ?? 4;
  const seasonOver = state.status === 'season-end';
  const sacked = state.status === 'sacked';

  const head = `<div class="hub-head panel">
    <div class="hub-id">
      <button class="btn btn-ghost btn-sm hub-back" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <span class="hub-crest">${crest(club.id, 60)}</span>
      <div class="hub-title">
        <div class="kicker">Manager Mode · ${esc(state.managerName)} · Season ${state.season}${sacked ? ' · Dismissed' : ` · Round ${state.round} / ${ROUNDS_PER_SEASON}`}</div>
        <h1>${esc(club.shortName)} <span class="hub-nick">${esc(club.nickname)}</span></h1>
        <div class="hub-meta">${stylePill(state.styleId)} <span class="meta-chip">${icon('whistle', 12)} ${esc(getStyleFamiliarityLabel(state.familiarity))} ${Math.round(state.familiarity)}%</span><span class="meta-chip">${icon('target', 12)} ${esc(club.expectation.label)}</span></div>
      </div>
    </div>
    <div class="hub-actions">
      ${sacked ? '' : `<div class="min-seg" title="Match length"><span>Length</span>${[2, 4, 6].map((m) => `<button class="mini-seg ${mins === m ? 'on' : ''}" data-action="set-minutes" data-value="${m}">${m}m</button>`).join('')}</div>`}
      ${seasonOver || sacked ? '' : `<button class="btn btn-ghost" data-action="mgr-sim">${icon('tv', 16)} Sim Match</button>
      <button class="btn btn-lime" data-action="mgr-play">${icon('play', 16)} Play Match</button>`}
      ${sacked ? `<button class="btn btn-ghost" data-action="nav-home">${icon('home', 16)} Home</button><button class="btn btn-lime" data-action="new-manager">${icon('refresh', 16)} New career</button>` : ''}
    </div>
  </div>`;

  if (sacked && state.seasonReview) {
    return `<div class="hub">${head}${managerSeasonBody(app, state.seasonReview, { embedded: true })}</div>`;
  }

  const banner = seasonOver
    ? `<div class="banner">${icon('trophy', 18)} <span>Season ${state.season} is complete. Review the campaign and start the next one when you are ready.</span>
        <button class="btn btn-ghost btn-sm" data-action="mgr-show-season">${icon('book', 14)} View review</button>
        <button class="btn btn-lime btn-sm" data-action="mgr-next-season">${icon('play', 14)} Start season ${state.season + 1}</button></div>`
    : '';

  let body = '';
  if (tab === 'overview') body = mgrOverview(app, state, info);
  else if (tab === 'squad') body = mgrSquad(app, state);
  else if (tab === 'tactics') body = mgrTactics(app, state, info);
  else if (tab === 'league') body = mgrLeague(app, state);
  else body = mgrRivalries(app, state);

  return `<div class="hub">
    ${head}
    ${banner}
    <div class="tabs" role="tablist">
      ${MGR_TABS.map((t) => `<button class="tab ${tab === t.id ? 'active' : ''}" data-action="mgr-tab" data-tab="${t.id}">${icon(t.icon, 16)} ${t.label}</button>`).join('')}
    </div>
    <div class="tab-body">${body}</div>
  </div>`;
}

function fixtureCard(app, state, info) {
  if (!info) return emptyState('No fixture is scheduled.');
  const { fixture, isHome, opp, rivalry, edge } = info;
  const club = CLUBS[state.clubId];
  const venue = isHome ? club.stadium : opp.stadium;
  const oppStar = getMarqueeForClub(opp.id);
  return `<section class="panel next-fixture">
    <div class="nf-top"><span class="kicker">Matchday ${state.round} · ${ROUNDS_PER_SEASON} rounds</span><span class="venue-pill">${isHome ? `${icon('home', 13)} Home · ${esc(venue)}` : `${icon('flag', 13)} Away · ${esc(venue)}`}</span></div>
    <div class="nf-teams">
      <div class="nf-team ${isHome ? 'home' : ''}">${crest(club.id, 78)}<b>${esc(club.shortName)}</b><span>${isHome ? 'Home' : 'Away'}</span></div>
      <div class="nf-mid"><span class="nf-vs">vs</span>${rivalry ? rivalryBadge(rivalry) : ''}</div>
      <div class="nf-team ${!isHome ? 'home' : ''}">${crest(opp.id, 78)}<b>${esc(opp.shortName)}</b><span>${esc(opp.nickname)}</span></div>
    </div>
    <div class="nf-matchup">
      <div class="nf-styles">${stylePill(state.styleId)}<span class="vs-small">vs</span>${stylePill(opp.playstyle)}</div>
      ${styleEdgeChip(edge)}
    </div>
    <p class="nf-blurb">${rivalry
      ? `${esc(rivalry.name)}: ${esc(rivalry.tagline)} ${esc(rivalry.history.split('. ')[0])}.`
      : `Next up: ${esc(opp.name)}. Their manager ${esc(opp.managerAI.name)} is rated ${opp.managerAI.rating}. “${esc(opp.managerAI.note)}”`}</p>
    ${oppStar ? `<div class="nf-danger">${icon('fire', 14)} <span>Watch out for <b>${esc(oppStar.name)}</b> (${esc(oppStar.trait)}, ${oppStar.ovr} OVR).</span></div>` : ''}
    <div class="nf-prep">
      <div><span class="kicker">Training</span><b>${esc(getTrainingFocus(state).name)}</b></div>
      <div><span class="kicker">Team talk</span><b>${esc(getTeamTalk(state).name)}</b></div>
      <div><span class="kicker">Match boosts</span><b>${esc(boostList(getManagerMatchBoosts(state)).join(' · ') || 'None')}</b></div>
    </div>
  </section>`;
}

function mgrOverview(app, state, info) {
  const club = CLUBS[state.clubId];
  const overall = managerOverall(state.ratings);
  const grade = managerGrade(overall);
  const last = state.lastReview && state.lastReview.season === state.season ? state.lastReview : null;
  const showDeltas = last && last.round === state.round - 1 ? last.deltas : null;
  const table = getManagerTable(state);
  const row = getClubPosition(table, state.clubId);
  const record = state.record;

  const ratingCard = `<section class="panel rating-card">
    <div class="panel-head"><h2>${icon('whistle', 18)} Manager rating</h2><span class="panel-hint">${esc(boardMood(state.ratings.board))} board</span></div>
    <div class="rating-main">
      ${ring(overall, overall.toFixed(1), `Grade ${grade}`)}
      <div class="rating-side">
        ${RATING_KEYS.map((k) => meter(RATING_LABELS[k], state.ratings[k], { delta: showDeltas ? showDeltas[k] : null, tone: k === 'board' ? 'lime' : k === 'fans' ? 'coral' : k === 'tactical' ? 'cyan' : k === 'media' ? 'gold' : 'violet' })).join('')}
      </div>
    </div>
    <div class="rating-sub">
      ${meter('Squad morale', state.morale, { suffix: '', tone: 'coral', delta: last && last.round === state.round - 1 ? last.moraleDelta : null })}
      ${meter(`${styleName(state.styleId)} familiarity · ${getStyleFamiliarityLabel(state.familiarity)}`, state.familiarity, { suffix: '%', tone: 'cyan', delta: last && last.round === state.round - 1 ? last.familiarityDelta : null })}
    </div>
    <div class="record-row">
      <div><b>${record.played}</b><span>played</span></div>
      <div><b>${record.won}</b><span>won</span></div>
      <div><b>${record.drawn}</b><span>drawn</span></div>
      <div><b>${record.lost}</b><span>lost</span></div>
      <div><b>${record.trophies}</b><span>trophies</span></div>
    </div>
  </section>`;

  const expectCard = `<section class="panel expect-card">
    <div class="panel-head"><h2>${icon('target', 18)} Board expectation</h2><span class="panel-hint">currently ${ordinal(row?.pos ?? 8)} · ${row?.pts ?? 0} pts</span></div>
    <div class="expect-line"><b>${esc(club.expectation.label)}</b><span class="expect-target">Target: top ${club.expectation.target} · Minimum: top ${club.expectation.min}</span></div>
    <p>${esc(club.expectation.detail)}</p>
    ${last?.boardWarning ? `<div class="warn-box">${icon('info', 15)} ${esc(last.boardWarning)}</div>` : ''}
    ${last ? `<div class="last-result">
      <div class="lr-head"><span class="tag ${last.outcome === 'W' ? 'win' : last.outcome === 'D' ? 'draw' : 'loss'}">${last.simulated ? 'Simulated' : 'Live'} · Matchday ${last.round}</span><b>${last.outcome === 'W' ? 'Win' : last.outcome === 'D' ? 'Draw' : 'Loss'}</b></div>
      <h4>${esc(last.headline.title)}</h4>
      <p>${esc(last.headline.body)}</p>
      <div class="delta-chips">${RATING_KEYS.map((k) => `<span class="delta-chip ${last.deltas[k] > 0 ? 'up' : last.deltas[k] < 0 ? 'down' : ''}">${esc(RATING_LABELS[k].split(' ')[0])} ${last.deltas[k] > 0 ? '+' : ''}${last.deltas[k].toFixed(1)}</span>`).join('')}</div>
    </div>` : ''}
  </section>`;

  const news = `<section class="panel">
    <div class="panel-head"><h2>${icon('book', 18)} Around the club</h2></div>
    <div class="news-list">${state.news.slice(0, 4).map((n) => newsCard(n, { compact: true })).join('')}</div>
  </section>`;

  return `<div class="grid-2">
    <div class="col-main">${fixtureCard(app, state, info)}${expectCard}${news}</div>
    <div class="col-side">${ratingCard}
      <section class="panel club-facts">
        <div class="panel-head"><h2>${icon('info', 18)} Club file</h2></div>
        <p class="fact-motto">“${esc(club.motto)}”</p>
        <p>${esc(club.stadiumFact)}</p>
        <div class="fact-grid">
          <div><span>Stadium</span><b>${esc(club.stadium)}</b></div>
          <div><span>Founded</span><b>${club.founded}</b></div>
          <div><span>Rival</span><b>${esc(CLUBS[club.rival].shortName)}</b></div>
          <div><span>Prestige</span><b>${stars(prestigeStars(club), 5)}</b></div>
        </div>
      </section>
    </div>
  </div>`;
}

function mgrSquad(app, state) {
  const rows = getManagerSquadRows(state);
  const capId = CLUBS[state.clubId].starPlayerId;
  const top = topScorers(state.scorers, 30).filter((s) => s.clubId === state.clubId)[0];
  return `<div class="panel">
    <div class="panel-head"><h2>${icon('users', 18)} First-team squad</h2><span class="panel-hint">${rows.length} players · captain ${esc(getPlayerById(capId)?.name ?? '—')}${top ? ` · top scorer ${esc(top.name)} (${top.goals})` : ''}</span></div>
    <div class="player-grid">
      ${rows.map((p) => {
        const form = p.form > 0.4 ? 'hot' : p.form < -0.4 ? 'cold' : 'flat';
        return `<button class="player-card" data-action="mgr-player" data-id="${p.id}">
          <span class="pc-num">${p.number}</span>
          <span class="pc-body">
            <b>${esc(p.name)} ${p.isCaptain ? `<span class="cap-tag">${icon('star', 11)} Captain</span>` : ''}</b>
            <span class="pc-meta">${ROLE_NAMES[p.role]} · ${p.age}y · ${esc(p.nation)}</span>
            <span class="pc-trait">${esc(p.trait)}</span>
          </span>
          <span class="pc-stats">
            <span class="pc-ovr">${p.ovr}<small>OVR</small></span>
            <span class="pc-line">${p.apps} apps · ${p.goals}G ${p.assists}A</span>
            <span class="form-dot ${form}">${p.form > 0.4 ? 'On form' : p.form < -0.4 ? 'Off colour' : 'Steady'}</span>
          </span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function mgrTactics(app, state, info) {
  const fam = state.familiarity;
  const arch = getManagerArchetype(state);
  const boosts = boostList(getManagerMatchBoosts(state));
  const style = PLAYSTYLES[state.styleId];
  const focus = getTrainingFocus(state);
  const talk = getTeamTalk(state);
  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel">
        <div class="panel-head"><h2>${icon('board', 18)} Playstyle</h2><span class="panel-hint">Your current system: ${esc(style.name)}</span></div>
        <div class="tactic-list">
          ${STYLE_ORDER.map((id) => {
            const s = PLAYSTYLES[id];
            const active = id === state.styleId;
            const dna = s.dna.map((c) => CLUBS[c]?.shortName).filter(Boolean).join(' & ');
            return `<div class="tactic-style ${active ? 'active' : ''}" style="--sc:${s.color}">
              <div class="ts-head">
                <span class="style-ico">${icon(s.icon, 20)}</span>
                <div class="ts-name"><b>${esc(s.name)}</b><span class="style-title">${esc(s.title)} — “${esc(s.tagline)}”</span></div>
                ${active ? `<span class="badge-lime">${icon('check', 12)} In use</span>` : `<button class="btn btn-ghost btn-sm" data-action="mgr-style" data-style="${id}">Switch</button>`}
              </div>
              <p>${esc(s.description)}</p>
              <div class="style-tags">
                <span class="tagline-tag good">Beats ${s.beats.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
                <span class="tagline-tag bad">Loses to ${s.losesTo.map((b) => esc(PLAYSTYLES[b].name)).join(', ') || '—'}</span>
                <span class="tagline-tag">Boosts ${s.boosts.map((b) => esc(b)).join(' + ')}${dna ? ` · DNA: ${esc(dna)}` : ''}</span>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>
    </div>
    <div class="col-side">
      <section class="panel">
        <div class="panel-head"><h2>${icon('spark', 18)} System familiarity</h2></div>
        <div class="fam-row">
          ${ring(fam, `${Math.round(fam)}%`, getStyleFamiliarityLabel(fam), 'cyan')}
          <p>${esc(style.name)} is <b>${esc(getStyleFamiliarityLabel(fam).toLowerCase())}</b>. Familiarity grows with training, team talks and every match. From 80% a fully drilled system adds a Tactical IQ bonus after every match; at 85% your players move on instinct.</p>
        </div>
        <div class="hint-line">${icon('info', 13)} Switching systems resets familiarity to roughly 30–55% and costs 3 Tactical IQ.${arch.id === 'scholar' ? ' Your Scholar background softens the blow.' : ''}</div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon('target', 18)} Training focus</h2><span class="panel-hint">${esc(focus.name)}</span></div>
        <div class="pick-list">
          ${TRAINING_ORDER.map((id) => {
            const f = TRAINING_FOCUS[id];
            return `<button class="pick-row ${state.trainingFocus === id ? 'selected' : ''}" data-action="mgr-focus" data-id="${id}">
              <span class="pick-ico sm">${icon(f.icon, 16)}</span>
              <span class="pick-row-body"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></span>
              ${state.trainingFocus === id ? `<span class="tick">${icon('check', 14)}</span>` : ''}
            </button>`;
          }).join('')}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon('heart', 18)} Team talk</h2><span class="panel-hint">${esc(talk.name)}</span></div>
        <div class="pick-list">
          ${TEAM_TALK_ORDER.map((id) => {
            const t = TEAM_TALKS[id];
            return `<button class="pick-row ${state.teamTalk === id ? 'selected' : ''}" data-action="mgr-talk" data-id="${id}">
              <span class="pick-row-body"><b>${esc(t.name)} · <span class="talk-line">${esc(t.line)}</span></b><small>${esc(t.desc)}</small></span>
              ${state.teamTalk === id ? `<span class="tick">${icon('check', 14)}</span>` : ''}
            </button>`;
          }).join('')}
        </div>
        <div class="boost-preview">${icon('bolt', 14)} <span>Next match boosts: <b>${esc(boosts.join(' · ') || 'none')}</b></span></div>
        ${state.prepRound === state.round ? `<div class="hint-line">${icon('info', 13)} This round's preparation is already in the players' legs.</div>` : ''}
      </section>
    </div>
  </div>`;
}

function mgrLeague(app, state) {
  const table = getManagerTable(state);
  const scorers = topScorers(state.scorers, 8);
  const results = getManagerRoundResults(state, state.round);
  const schedule = getManagerSchedule(state);
  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel">
        <div class="panel-head"><h2>${icon('chart', 18)} Poly League table</h2><span class="panel-hint">Season ${state.season} · after matchday ${Math.min(ROUNDS_PER_SEASON, state.round - 1 + (results.every((f) => f.played) ? 1 : 0))}</span></div>
        ${leagueTable(table, { highlightClub: state.clubId })}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} Matchday ${state.round} results</h2></div>
        <div class="fixture-list">
          ${results.map((f) => `<div class="fixture-row ${f.home === state.clubId || f.away === state.clubId ? 'mine' : ''}">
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
        ${scorers.length ? `<div class="scorer-list">${scorers.map((s, i) => `<div class="scorer-row ${s.clubId === state.clubId ? 'mine' : ''}">
          <span class="sc-pos">${i + 1}</span>
          ${crest(s.clubId, 22)}
          <span class="scorer-name">${esc(s.name)}</span>
          <span class="scorer-stat">${s.goals}G ${s.assists}A</span>
        </div>`).join('')}</div>` : emptyState('No goals scored yet this season.')}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>${icon('calendar', 18)} Your fixtures</h2></div>
        <div class="schedule-list">
          ${schedule.map((f) => {
            const isHome = f.home === state.clubId;
            const oppId = isHome ? f.away : f.home;
            const mine = isHome ? f.scoreH : f.scoreA;
            const theirs = isHome ? f.scoreA : f.scoreH;
            const res = f.played ? (mine > theirs ? 'W' : mine === theirs ? 'D' : 'L') : null;
            const riv = getRivalryBetween(state.clubId, oppId);
            return `<div class="schedule-row ${f.round === state.round ? 'next' : ''} ${riv ? 'derby' : ''}">
              <span class="sch-round">R${f.round}</span>
              <span class="sch-venue">${isHome ? 'H' : 'A'}</span>
              ${crest(oppId, 22)}
              <span class="sch-opp">${esc(CLUBS[oppId].shortName)}${riv ? ` ${icon('swords', 11)}` : ''}</span>
              <span class="sch-res">${f.played ? `<i class="pip ${res === 'W' ? 'w' : res === 'D' ? 'd' : 'l'}">${res}</i> ${mine}-${theirs}` : (f.round === state.round ? '<span class="next-tag">Next</span>' : '—')}</span>
            </div>`;
          }).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

function mgrRivalries(app, state) {
  const myClub = state.clubId;
  const upcoming = state.fixtures.filter((f) => !f.played && (f.home === myClub || f.away === myClub));
  return `<div class="rivalry-page">
    <div class="rivalry-grid">
      ${RIVALRY_LIST.map((r) => {
        const heat = state.rivalHeat[r.id] ?? r.heat;
        const mine = r.clubs.includes(myClub);
        const rec = mine ? getManagerDerbyRecord(state, r.id) : null;
        const nextMine = mine ? upcoming.find((f) => r.clubs.includes(f.home === myClub ? f.away : f.home)) : null;
        return `<section class="panel rivalry-card ${mine ? 'mine' : ''}" style="--rc:${r.color}">
          <div class="rv-top">
            <div class="rv-crests">${crest(r.clubs[0], 54)}<span class="rv-vs">${icon('swords', 16)}</span>${crest(r.clubs[1], 54)}</div>
            <div class="rv-name"><span class="kicker">Since ${r.since} · ${esc(r.trophy)}</span><h3>${esc(r.name)}</h3><span class="rv-tag">${esc(r.tagline)}</span></div>
            ${mine ? `<span class="badge-lime">Your derby</span>` : ''}
          </div>
          <p>${esc(r.history)}</p>
          <div class="heat-row"><span>Rivalry heat</span>${bar(heat, { max: 100, tone: 'coral' })}<b>${Math.round(heat)}</b></div>
          ${mine ? `<div class="rv-record">
            <div><b>${rec.played}</b><span>played</span></div><div><b>${rec.won}</b><span>won</span></div><div><b>${rec.drawn}</b><span>drawn</span></div><div><b>${rec.lost}</b><span>lost</span></div>
            <div class="rv-next">${nextMine ? `${icon('calendar', 13)} Next: Round ${nextMine.round} (${nextMine.home === myClub ? 'home' : 'away'})` : `${icon('check', 13)} Season meetings complete`}</div>
          </div>` : ''}
        </section>`;
      }).join('')}
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Player detail modal
// ---------------------------------------------------------------------------

export function managerPlayerModal(app, playerId) {
  const state = app.save.manager;
  if (!state) return '';
  const base = getPlayerById(playerId);
  if (!base) return '';
  const dyn = state.playerDyn[playerId] ?? { goals: 0, assists: 0, apps: 0, form: 0 };
  const club = CLUBS[base.clubId];
  const captain = base.id === club.starPlayerId || base.isCaptain;
  const value = base.value ? `$${(base.value / 1000).toFixed(0)}k` : '—';
  const wage = base.wage ? `$${(base.wage / 1000).toFixed(1)}k/w` : '—';
  return `<div class="modal-head">
      <div class="kicker">${esc(club.name)} · #${base.number}</div>
      <h2>${esc(base.name)} ${captain ? `<span class="cap-tag">${icon('star', 11)} Captain</span>` : ''}</h2>
      <p class="modal-sub">${ROLE_NAMES[base.role]} · ${base.pos} · ${base.age} years · ${esc(base.nation)} · ${base.height}cm · ${base.foot} foot</p>
    </div>
    <div class="modal-body player-modal">
      <div class="pm-left">
        <div class="pm-ovr">
          <div class="big-ovr">${base.ovr}<small>OVR</small></div>
          <div class="big-ovr ghost">${base.potential}<small>POT</small></div>
          <div class="pm-trait"><span class="kicker">Trait</span><b>${esc(base.trait)}</b></div>
        </div>
        ${attrsBlock(base.attrs)}
        <div class="pm-grid">
          <div><span>Value</span><b>${value}</b></div>
          <div><span>Wage</span><b>${wage}</b></div>
          <div><span>Apps</span><b>${dyn.apps}</b></div>
          <div><span>Goals</span><b>${dyn.goals}</b></div>
          <div><span>Assists</span><b>${dyn.assists}</b></div>
          <div><span>Form</span><b>${dyn.form > 0.4 ? 'Hot' : dyn.form < -0.4 ? 'Cold' : 'Steady'}</b></div>
        </div>
      </div>
      <div class="pm-right">
        ${base.quote ? `<blockquote class="pm-quote">“${esc(base.quote)}”</blockquote>` : ''}
        <div class="story-text">${nl2p(base.backstory)}</div>
      </div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-action="close-modal">Close</button></div>`;
}

// ---------------------------------------------------------------------------
// Review modal body (post-match)
// ---------------------------------------------------------------------------

export function managerReviewBody(app, review) {
  const state = app.save.manager;
  const club = CLUBS[review.clubId];
  const opp = CLUBS[review.oppId];
  const s = review.stats;
  const gfGoals = review.goalsFor ?? [];
  const gaGoals = review.goalsAgainst ?? [];
  const goalRow = (g, mine) => `<div class="goal-row ${mine ? 'for' : 'against'}">
    <span class="goal-min">${g.minute}'</span>
    <span class="goal-ball">${icon('ball', 14)}</span>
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
      <p class="review-text">${esc(review.headline.body)}</p>

      ${(gfGoals.length || gaGoals.length) ? `<div class="goal-list">
        ${gfGoals.map((g) => goalRow(g, true)).join('')}
        ${gaGoals.map((g) => goalRow(g, false)).join('')}
      </div>` : ''}

      <div class="stat-grid">
        ${statCompare('Possession', s.possession[0], s.possession[1], { suffix: '%' })}
        ${statCompare('Shots', s.shots[0], s.shots[1])}
        ${statCompare('On target', s.shotsOnTarget[0], s.shotsOnTarget[1])}
        ${statCompare('Pass accuracy', s.passAccuracy[0], s.passAccuracy[1], { suffix: '%' })}
        ${statCompare('Corners', s.corners[0], s.corners[1])}
      </div>

      <div class="review-ratings">
        <div class="rr-head"><h3>${icon('whistle', 16)} Your rating moves</h3><span class="grade-pill">${review.overall.toFixed(1)} · ${review.grade}</span></div>
        <div class="delta-chips big">
          ${RATING_KEYS.map((k) => {
            const d = review.deltas[k];
            return `<span class="delta-chip ${d > 0 ? 'up' : d < 0 ? 'down' : ''}" title="${esc(RATING_LABELS[k])}: ${review.beforeRatings[k]} → ${review.afterRatings[k]}">
              ${esc(RATING_LABELS[k])} <b>${d > 0 ? '+' : ''}${d.toFixed(1)}</b> <small>${review.afterRatings[k].toFixed(0)}</small>
            </span>`;
          }).join('')}
        </div>
        <div class="delta-chips">
          <span class="delta-chip ${review.moraleDelta > 0 ? 'up' : review.moraleDelta < 0 ? 'down' : ''}">Morale ${review.moraleDelta > 0 ? '+' : ''}${review.moraleDelta.toFixed(1)}</span>
          <span class="delta-chip up">Familiarity +${review.familiarityDelta.toFixed(1)} → ${Math.round(review.newFamiliarity)}%</span>
          <span class="delta-chip">League position: ${ordinal(review.tableRow?.pos ?? 0)}</span>
        </div>
        ${review.boardWarning ? `<div class="warn-box">${icon('info', 15)} ${esc(review.boardWarning)}</div>` : ''}
        ${review.seasonEnd ? `<div class="info-box">${icon('trophy', 15)} That was the final matchday. The season review is ready.</div>` : ''}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-lime btn-block" data-action="post-continue">Continue</button>
    </div>`;
}

// ---------------------------------------------------------------------------
// Season review body
// ---------------------------------------------------------------------------

export function managerSeasonBody(app, review, { embedded = false } = {}) {
  const state = app.save.manager;
  const club = CLUBS[review.clubId];
  const tone = review.trophy ? 'lime' : review.sacked ? 'coral' : review.verdictGrade === 'A' || review.verdictGrade === 'B+' ? 'cyan' : 'gold';
  const head = `<div class="season-hero tone-${tone}">
      <div class="sh-badge">${ring(review.overall, review.managerGrade, 'Your grade', tone)}</div>
      <div class="sh-text">
        <div class="kicker">Season ${review.season} review · ${esc(review.clubName)}</div>
        <h2>${review.trophy ? 'Champions!' : review.sacked ? 'Dismissed' : esc(review.verdict)} <span class="sh-pos">${ordinal(review.position)}</span></h2>
        <p>${esc(review.message)}</p>
        <div class="delta-chips">
          <span class="delta-chip ${review.boardDelta >= 0 ? 'up' : 'down'}">Board ${review.boardDelta > 0 ? '+' : ''}${review.boardDelta}</span>
          <span class="delta-chip ${review.fanDelta >= 0 ? 'up' : 'down'}">Fans ${review.fanDelta > 0 ? '+' : ''}${review.fanDelta}</span>
          <span class="delta-chip">Verdict ${esc(review.verdictGrade)} · ${esc(review.verdict)}</span>
        </div>
      </div>
    </div>
    <div class="grid-2 tight">
      <div class="col-main">
        <h3 class="mini-head">${icon('chart', 16)} Final table</h3>
        ${leagueTable(review.table, { highlightClub: review.clubId })}
      </div>
      <div class="col-side">
        <h3 class="mini-head">${icon('info', 16)} Season numbers</h3>
        <div class="fact-grid four">
          <div><span>Position</span><b>${ordinal(review.position)}</b></div>
          <div><span>Points</span><b>${review.points}</b></div>
          <div><span>Record</span><b>${review.won}W ${review.drawn}D ${review.lost}L</b></div>
          <div><span>Goals</span><b>${review.gf}:${review.ga}</b></div>
          <div><span>Champions</span><b>${esc(CLUBS[review.championId].shortName)}</b></div>
          <div><span>Board mood</span><b>${esc(review.boardMood)}</b></div>
        </div>
        <h3 class="mini-head">${icon('star', 16)} Golden Boot race</h3>
        <div class="scorer-list">${review.topScorers.map((s, i) => `<div class="scorer-row ${s.clubId === review.clubId ? 'mine' : ''}">
          <span class="sc-pos">${i + 1}</span>${crest(s.clubId, 22)}<span class="scorer-name">${esc(s.name)}</span><span class="scorer-stat">${s.goals}G ${s.assists}A</span>
        </div>`).join('')}</div>
        ${state.history?.length ? `<h3 class="mini-head">${icon('book', 16)} Your seasons</h3>
          <div class="history-list">${state.history.map((h) => `<div class="history-row"><span>S${h.season} · ${esc(CLUBS[h.clubId].shortName)}</span><b>${ordinal(h.position)} · ${h.points} pts</b><i class="tagline-tag ${h.trophy ? 'good' : h.sacked ? 'bad' : ''}">${esc(h.trophy ? 'Champions' : h.verdict)}</i></div>`).join('')}</div>` : ''}
      </div>
    </div>`;

  if (embedded) {
    return `<div class="season-embedded panel">${head}
      <div class="season-actions"><button class="btn btn-ghost" data-action="new-manager">${icon('refresh', 15)} Start a new career</button></div></div>`;
  }
  return `<div class="modal-head">
      <div class="kicker">${review.trophy ? 'Champions' : review.sacked ? 'End of the road' : 'Season complete'}</div>
      <h2>Season ${review.season} review</h2>
    </div>
    <div class="modal-body season-body">${head}</div>
    <div class="modal-foot">
      ${review.sacked
    ? `<button class="btn btn-ghost" data-action="post-continue">Close</button><button class="btn btn-lime" data-action="new-manager">${icon('refresh', 16)} New manager career</button>`
    : `<button class="btn btn-ghost" data-action="post-continue">Close</button><button class="btn btn-lime" data-action="mgr-next-season">${icon('play', 16)} Start season ${review.season + 1}</button>`}
    </div>`;
}

// Unused import lint guard for future helpers.
export const _mgrUiRefs = { RIVALRIES, RIVALRY_LIST, DIFFICULTIES, DIFF_ORDER, TRAINING_FOCUS, boosts: boostList };
