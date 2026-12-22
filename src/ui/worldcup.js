// World Cup screens: nation setup, tournament hub (overview, squad,
// tournament), player upgrade modal and match review.

import { NATIONS, NATION_ORDER } from '../data/nations.js';
import { ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, getPlayerById } from '../data/players.js';
import {
  stageTitle, worldCupFinishLabel, worldCupFinishSentence, getWorldCupNextInfo, getWorldCupGroupTables, computeGroupTable,
  getWorldCupProgress, getWorldCupStarters, getSquadOvr, getWorldCupBracket, getUserFixtures,
  getFixtureOutcome, winnerOf, getWorldCupTopScorers,
} from '../engine/worldcup.js';
import {
  crest, icon, stylePill, styleEdgeChip, bar, esc, statCompare, emptyState,
} from './parts.js';

const ROLE_LONG = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };

// ---------------------------------------------------------------------------
// Setup: choose your nation
// ---------------------------------------------------------------------------

export function worldcupSetupScreen(app) {
  const current = app.save.worldCup;
  const selectedId = NATIONS[app.ui.wcNationId] ? app.ui.wcNationId : 'england';
  const nation = NATIONS[selectedId];
  const marquee = (nation.marqueeIds ?? []).map((id) => getPlayerById(id)).filter(Boolean);
  const existing = current && current.status === 'active' ? current : null;
  const mins = app.save.settings.matchMinutes ?? 4;

  const tile = (n) => `<button class="club-tile wc-nation-tile ${n.id === selectedId ? 'selected' : ''}" data-action="wc-nation" data-id="${n.id}">
      ${crest(n.id, 42)}
      <span class="club-tile-body">
        <b>${esc(n.shortName)} <small class="wc-code">${esc(n.code)}</small></b>
        <span class="club-tile-sub">${esc(n.nickname)}</span>
        <span class="club-tile-meta">${stylePill(n.playstyle)}<span class="wc-rating">${n.rating}</span></span>
      </span>
      ${n.id === selectedId ? `<span class="tile-check">${icon('check', 14)}</span>` : ''}
    </button>`;

  return `<div class="setup">
    <div class="page-head">
      <button class="btn btn-ghost btn-sm" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <div>
        <div class="kicker">World Cup</div>
        <h1>Choose your nation</h1>
        <p class="page-sub">16 nations. Four groups. One trophy. Pick a country, go through the group stage and the knockouts, and earn attribute points to make your squad stronger.</p>
      </div>
    </div>

    <div class="setup-grid">
      <div class="setup-main">
        <section class="panel">
          <div class="panel-head"><h2>${icon('globe', 18)} The 16 nations</h2><span class="panel-hint">Sorted by seed · rating shows squad strength</span></div>
          <div class="club-grid wc-nation-grid">${NATION_ORDER.map((id) => tile(NATIONS[id])).join('')}</div>
        </section>
      </div>

      <aside class="setup-side">
        <div class="panel wc-intro">
          <div class="panel-head"><h2>${icon('trophy', 18)} World Cup</h2><span class="panel-hint">16 teams · 4 groups</span></div>
          <div class="wc-pick-preview">
            ${crest(nation.id, 64)}
            <div>
              <b>${esc(nation.name)}</b>
              <span>${esc(nation.nickname)} · Coach ${esc(nation.coach)}</span>
              <span class="wc-rating-line">Squad rating ${nation.rating} · ${stylePill(nation.playstyle)}</span>
            </div>
          </div>
          <p class="job-motto">“${esc(nation.motto)}”</p>
          ${marquee.length ? `<div class="job-box"><div class="job-box-label">${icon('star', 13)} Star player${marquee.length > 1 ? 's' : ''}</div><p>${marquee.map((p) => `${esc(p.name)} (${p.ovr} OVR)`).join(' · ')}</p></div>` : ''}
          <div class="wc-format">
            <div><span class="wc-step">1</span><div><b>Group stage</b><small>3 matches. Top two in each group reach the quarter-finals.</small></div></div>
            <div><span class="wc-step">2</span><div><b>Knockouts</b><small>Quarter-final, semi-final, final. Draws go to penalties.</small></div></div>
            <div><span class="wc-step">3</span><div><b>Attribute points</b><small>Earn AP and upgrade your players' attributes.</small></div></div>
          </div>
          ${existing ? `<div class="info-box">${icon('info', 15)} You have a World Cup in progress with ${esc(NATIONS[existing.nationId].shortName)}. Starting a new one replaces it.</div>
            <button class="btn btn-ghost btn-block" data-action="open-worldcup">${icon('play', 15)} Continue with ${esc(NATIONS[existing.nationId].shortName)}</button>` : ''}
          <button class="btn btn-lime btn-xl btn-block" data-action="start-worldcup">${icon('trophy', 18)} Start the World Cup</button>
          <p class="pp-foot">Authentic preset · ${mins}-minute matches · Progress saves in this browser.</p>
        </div>
      </aside>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

const WC_TABS = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'squad', label: 'Squad', icon: 'users' },
  { id: 'tournament', label: 'Tournament', icon: 'trophy' },
];

export function worldcupHub(app) {
  const state = app.save.worldCup;
  if (!state) return worldcupSetupScreen(app);
  const nation = NATIONS[state.nationId];
  const tab = WC_TABS.some((t) => t.id === app.ui.tab) ? app.ui.tab : 'overview';
  const active = state.status === 'active';
  const nextInfo = getWorldCupNextInfo(state);
  const mins = app.save.settings.matchMinutes ?? 4;

  const head = `<div class="hub-head panel">
    <div class="hub-id">
      <button class="btn btn-ghost btn-sm hub-back" data-action="nav-home">${icon('arrowLeft', 15)} Home</button>
      <span class="hub-crest">${crest(nation.id, 60)}</span>
      <div class="hub-title">
        <div class="kicker">World Cup · ${esc(getWorldCupProgress(state))}</div>
        <h1>${esc(nation.name)} <span class="hub-nick">${esc(nation.nickname)}</span></h1>
        <div class="hub-meta">
          <span class="meta-chip">${icon('star', 12)} Squad ${getSquadOvr(state)} OVR</span>
          ${stylePill(nation.playstyle)}
          <span class="meta-chip">${icon('bolt', 12)} ${state.ap} attribute point${state.ap === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
    <div class="hub-actions">
      ${active && nextInfo ? `<div class="min-seg" title="Match length"><span>Length</span>${[2, 4, 6].map((m) => `<button class="mini-seg ${mins === m ? 'on' : ''}" data-action="set-minutes" data-value="${m}">${m}m</button>`).join('')}</div>
      <button class="btn btn-ghost" data-action="wc-sim">${icon('tv', 16)} Sim Match</button>
      <button class="btn btn-lime" data-action="wc-play">${icon('play', 16)} Play Match</button>` : `<button class="btn btn-lime" data-action="wc-new">${icon('refresh', 16)} New World Cup</button>`}
    </div>
  </div>`;

  const banner = !active
    ? `<div class="banner">${icon('trophy', 18)} <span>${state.userFinish === 'champion'
      ? `World Champions! ${esc(nation.shortName)} lifted the World Cup.`
      : `World Cup complete. ${esc(nation.shortName)} ${esc(worldCupFinishSentence(state.userFinish))}; ${esc(NATIONS[state.champion]?.name ?? 'the champion')} won the trophy.`}</span>
      <button class="btn btn-ghost btn-sm" data-action="wc-tab" data-tab="tournament">${icon('chart', 14)} View bracket</button>
      <button class="btn btn-lime btn-sm" data-action="wc-new">${icon('refresh', 14)} New World Cup</button></div>`
    : '';

  let body = '';
  if (tab === 'overview') body = wcOverview(app, state, nextInfo);
  else if (tab === 'squad') body = wcSquadTab(app, state);
  else body = wcTournamentTab(app, state);

  return `<div class="hub">
    ${head}
    ${banner}
    <div class="tabs" role="tablist">
      ${WC_TABS.map((t) => `<button class="tab ${tab === t.id ? 'active' : ''}" data-action="wc-tab" data-tab="${t.id}">${icon(t.icon, 16)} ${t.label}${t.id === 'squad' && state.ap > 0 && active ? `<span class="tab-dot">${state.ap}</span>` : ''}</button>`).join('')}
    </div>
    <div class="tab-body">${body}</div>
  </div>`;
}

function newsCardWc(n) {
  return `<article class="news-card compact type-${esc(n.type ?? 'info')}">
    <div class="news-top"><span class="tag">${esc(n.tag ?? 'World Cup')}</span><span class="news-meta">World Cup</span></div>
    <h4>${esc(n.title ?? '')}</h4>
    ${n.text ? `<p>${esc(n.text)}</p>` : ''}
  </article>`;
}

function wcOverview(app, state, nextInfo) {
  const active = state.status === 'active';
  return `<div class="grid-2">
    <div class="col-main">
      ${active && nextInfo ? wcNextCard(state, nextInfo) : wcDoneCard(state)}
      <section class="panel">
        <div class="panel-head"><h2>${icon('book', 18)} World Cup news</h2></div>
        <div class="news-list">${state.news.slice(0, 5).map(newsCardWc).join('') || emptyState('No news yet.')}</div>
      </section>
    </div>
    <div class="col-side">
      ${wcApPanel(state)}
      <section class="panel">
        <div class="panel-head"><h2>${icon('chart', 18)} Group ${state.userGroup}</h2><span class="panel-hint">Top two go through</span></div>
        ${wcGroupTable(computeGroupTable(state, state.userGroup), state.nationId)}
      </section>
    </div>
  </div>`;
}

function wcNextCard(state, info) {
  const me = info.me;
  const opp = info.opp;
  const note = info.stage === 'group' ? 'Top two in each group reach the quarter-finals.'
    : info.stage === 'qf' ? 'Win and you reach the semi-finals.'
      : info.stage === 'sf' ? 'Win and you play in the World Cup final.'
        : 'Win and you lift the World Cup. A draw goes to penalties.';
  return `<section class="panel next-fixture">
    <div class="nf-top"><span class="kicker">${esc(info.roundLabel)}</span><span class="venue-pill">${icon('globe', 13)} World Cup Stadium</span></div>
    <div class="nf-teams">
      <div class="nf-team home">${crest(me.id, 78)}<b>${esc(me.shortName)}</b><span>You</span></div>
      <div class="nf-mid"><span class="nf-vs">vs</span>${info.stage !== 'group' ? `<span class="tag">${esc(stageTitle(info.stage))}</span>` : ''}</div>
      <div class="nf-team">${crest(opp.id, 78)}<b>${esc(opp.shortName)}</b><span>${esc(opp.nickname)}</span></div>
    </div>
    <div class="nf-matchup">
      <div class="nf-styles">${stylePill(me.playstyle)}<span class="vs-small">vs</span>${stylePill(opp.playstyle)}</div>
      ${styleEdgeChip(info.edge)}
    </div>
    <p class="nf-blurb">${esc(opp.name)} — coached by ${esc(opp.coach)}. Squad rating ${opp.rating}. ${esc(note)}</p>
    <div class="wc-next-tip">${icon('info', 13)} <span>${activeTip(state)}</span></div>
  </section>`;
}

function activeTip(state) {
  const next = getWorldCupNextInfo(state);
  const oppLine = next ? `${next.opp.shortName} are next. ` : '';
  if (state.status === 'done') return 'The tournament is complete.';
  return `${oppLine}Play the match live or simulate it. You keep any attribute points you earn.`;
}

function wcDoneCard(state) {
  const nation = NATIONS[state.nationId];
  const fin = state.userFinish;
  const rec = state.record;
  const champ = state.champion ? NATIONS[state.champion] : null;
  const isChamp = fin === 'champion';
  const title = isChamp ? 'Kings of the world'
    : fin === 'runner-up' ? 'One match from glory'
      : fin === 'sf' ? 'So close to the final'
        : fin === 'qf' ? 'A run to remember'
          : 'The group stage ends';
  const blurb = isChamp
    ? `${nation.shortName} beat the best teams in the world and lifted the World Cup trophy.`
    : fin === 'runner-up'
      ? `${nation.shortName} reached the final. ${champ?.name ?? 'The champions'} took the trophy, but this squad made history.`
      : `${nation.shortName} ${worldCupFinishSentence(fin)}. ${champ?.name ?? 'The champions'} won the tournament.`;
  return `<section class="panel wc-done ${isChamp ? 'is-champ' : ''}">
    <div class="panel-head"><h2>${icon('trophy', 18)} ${isChamp ? 'World Champions' : 'World Cup review'}</h2><span class="panel-hint">${esc(worldCupFinishLabel(fin))}</span></div>
    <div class="wc-done-hero">
      <span class="wc-done-crest">${crest(nation.id, 72)}</span>
      <div>
        <div class="kicker">${esc(nation.name)} · ${esc(nation.nickname)}</div>
        <h3>${esc(title)}</h3>
        <p>${esc(blurb)}</p>
      </div>
    </div>
    <div class="record-row">
      <div><b>${rec.played}</b><span>played</span></div>
      <div><b>${rec.won}</b><span>won</span></div>
      <div><b>${rec.drawn}</b><span>drawn</span></div>
      <div><b>${rec.lost}</b><span>lost</span></div>
      <div><b>${rec.gf}-${rec.ga}</b><span>goals</span></div>
    </div>
    <div class="wc-done-foot">
      <p class="target-note">${icon('bolt', 13)} <span>Attribute points: <b>${state.apEarned}</b> earned, <b>${Math.max(0, state.apEarned - state.ap)}</b> spent, <b>${state.ap}</b> left.</span></p>
      <div class="wc-done-actions">
        <button class="btn btn-lime" data-action="wc-new">${icon('refresh', 15)} New World Cup</button>
        <button class="btn btn-ghost" data-action="wc-tab" data-tab="tournament">${icon('chart', 15)} View bracket</button>
      </div>
    </div>
  </section>`;
}

function wcApPanel(state) {
  const active = state.status === 'active';
  return `<section class="panel wc-ap-card">
    <div class="panel-head"><h2>${icon('bolt', 18)} Attribute points</h2><span class="panel-hint">${state.ap} available</span></div>
    <div class="wc-ap-row">
      <div class="wc-ap-big">${state.ap}</div>
      <div>
        <b>${active && state.ap > 0 ? 'Upgrade your squad' : active ? 'Earn more AP' : 'Points earned'}</b>
        <p>${active
    ? (state.ap > 0 ? 'Spend AP on any player in your squad. Each point adds +1 to one attribute.' : 'Play the next match to earn more attribute points.')
    : `${state.apEarned} attribute points earned across your World Cup run.`}</p>
      </div>
    </div>
    <div class="wc-ap-tips"><span>+2 every match</span><span>+2 win</span><span>+1 draw</span><span>+1 for 2+ goals</span><span>+5 final win</span></div>
    ${active && state.ap > 0 ? `<button class="btn btn-lime btn-block" data-action="wc-tab" data-tab="squad">${icon('users', 15)} Spend attribute points</button>` : ''}
  </section>`;
}

function wcGroupTable(rows, highlightId) {
  return `<div class="table-wrap"><table class="league-table wc-table">
    <thead><tr><th class="pos">#</th><th class="club">Team</th><th>P</th><th>GD</th><th>Pts</th></tr></thead>
    <tbody>${rows.map((r) => {
    const n = NATIONS[r.nationId];
    const mine = r.nationId === highlightId;
    return `<tr class="${mine ? 'mine' : ''} ${r.qualified ? 'qual' : ''}">
        <td class="pos">${r.pos}</td>
        <td class="club"><span class="tbl-crest">${crest(r.nationId, 20)}</span><span class="tbl-name">${esc(n.shortName)}</span></td>
        <td>${r.played}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="pts">${r.pts}</td>
      </tr>`;
  }).join('')}</tbody>
  </table></div>`;
}

// ---------------------------------------------------------------------------
// Squad tab
// ---------------------------------------------------------------------------

function wcSquadTab(app, state) {
  const starters = getWorldCupStarters(state);
  const starterIds = new Set(starters.map((p) => p.id));
  const roleOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  const byRole = (a, b) => roleOrder[a.role] - roleOrder[b.role] || b.ovr - a.ovr || a.name.localeCompare(b.name);
  const startersList = state.squad.filter((p) => starterIds.has(p.id)).sort(byRole);
  const subsList = state.squad.filter((p) => !starterIds.has(p.id)).sort(byRole);
  const active = state.status === 'active';

  const row = (p) => `<button class="wc-player-row" data-action="wc-player" data-id="${esc(p.id)}">
      <span class="wc-pnum">${p.number}</span>
      <span class="wc-pmain"><b>${esc(p.name)}</b><small>${esc(p.pos && p.pos !== p.role ? `${p.pos} · ` : '')}${ROLE_LONG[p.role] ?? p.role}${p.isMarquee ? ' · Star' : ''}</small></span>
      <span class="wc-povr">${p.ovr}<small>OVR</small></span>
      <span class="wc-parrow">${icon('arrowRight', 15)}</span>
      <span class="wc-pattrs">
        <i>PAC <b>${p.attrs.pace}</b></i><i>SHO <b>${p.attrs.shooting}</b></i><i>PAS <b>${p.attrs.passing}</b></i><i>DRI <b>${p.attrs.dribbling}</b></i><i>DEF <b>${p.attrs.defending}</b></i><i>PHY <b>${p.attrs.physical}</b></i>
      </span>
    </button>`;

  return `<div class="grid-2">
    <div class="col-main">
      <section class="panel">
        <div class="panel-head"><h2>${icon('users', 18)} Your squad</h2><span class="panel-hint">${state.ap} attribute point${state.ap === 1 ? '' : 's'} · Squad ${getSquadOvr(state)} OVR</span></div>
        <p class="dev-lead">Spend attribute points to raise any attribute of any player. Tap a player to open their attributes.${active ? '' : ' This World Cup is over, so upgrades are closed.'}</p>
        <div class="wc-squad-label">Starting VII</div>
        <div class="wc-player-list">${startersList.map(row).join('')}</div>
        <div class="wc-squad-label">Substitutes</div>
        <div class="wc-player-list">${subsList.map(row).join('')}</div>
      </section>
    </div>
    <div class="col-side">
      ${wcApPanel(state)}
      <section class="panel">
        <div class="panel-head"><h2>${icon('info', 18)} How it works</h2></div>
        <div class="job-box"><div class="job-box-label">${icon('bolt', 13)} Earning AP</div><p>+2 for every match, +2 for a win, +1 for a draw, +1 when you score 2 or more goals, and +5 for winning the final.</p></div>
        <div class="job-box"><div class="job-box-label">${icon('users', 13)} Spending AP</div><p>1 AP raises one attribute by +1 (max 99). Overall rises when the upgrade lands on a key attribute for the player's role. Upgrades apply to your next match straight away.</p></div>
      </section>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Tournament tab
// ---------------------------------------------------------------------------

function wcTournamentTab(app, state) {
  return `<div class="grid-2">
    <div class="col-main">
      ${wcGroupsPanel(state)}
      ${wcResultsPanel(state)}
    </div>
    <div class="col-side">
      ${wcBracketPanel(state)}
      ${wcScorersPanel(state)}
    </div>
  </div>`;
}

function wcGroupsPanel(state) {
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('chart', 18)} Group tables</h2><span class="panel-hint">Top two in each group go through</span></div>
    <div class="wc-group-grid">${getWorldCupGroupTables(state).map(({ group, rows }) => `<div class="wc-group-card">
      <div class="wc-group-title">Group ${group}</div>
      ${wcGroupTable(rows, state.nationId)}
    </div>`).join('')}</div>
  </section>`;
}

function wcResultsPanel(state) {
  const rows = getUserFixtures(state).filter((f) => f.played);
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('calendar', 18)} Your matches</h2><span class="panel-hint">${rows.length} played</span></div>
    ${rows.length ? `<div class="wc-results">${rows.map((f) => {
    const h = NATIONS[f.home];
    const a = NATIONS[f.away];
    const out = getFixtureOutcome(f, state.nationId) ?? 'D';
    const stageLbl = f.stage === 'group' ? `Group ${f.group} · MD${f.round}` : stageTitle(f.stage);
    return `<div class="wc-result-row">
        <span class="wc-res-stage">${esc(stageLbl)}</span>
        <span class="wc-res-team home">${crest(f.home, 20)}<b>${esc(h.code)}</b></span>
        <span class="wc-res-score">${f.scoreH}–${f.scoreA}${f.penH != null ? `<small>pens ${f.penH}–${f.penA}</small>` : ''}</span>
        <span class="wc-res-team away"><b>${esc(a.code)}</b>${crest(f.away, 20)}</span>
        <span class="tag ${out === 'W' ? 'win' : out === 'D' ? 'draw' : 'loss'}">${out}</span>
      </div>`;
  }).join('')}</div>` : emptyState('No matches played yet.')}
  </section>`;
}

function wcTieRow(fx, emptyA, emptyB, userId) {
  if (!fx) {
    return `<div class="wc-tie tbd"><span class="wc-tie-team">${esc(emptyA)}</span><span class="wc-tie-mid">vs</span><span class="wc-tie-team away">${esc(emptyB)}</span></div>`;
  }
  const h = NATIONS[fx.home];
  const a = NATIONS[fx.away];
  const win = winnerOf(fx);
  return `<div class="wc-tie ${fx.played ? 'played' : ''}">
    <div class="wc-tie-row">
      <span class="wc-tie-team ${fx.home === userId ? 'mine' : ''} ${win === fx.home ? 'win' : ''}" title="${esc(h.name)}">${crest(fx.home, 22)}<b>${esc(h.code)}</b></span>
      <span class="wc-tie-mid">${fx.played ? `${fx.scoreH}–${fx.scoreA}` : 'vs'}${fx.penH != null ? `<small>pens ${fx.penH}–${fx.penA}</small>` : ''}</span>
      <span class="wc-tie-team away ${fx.away === userId ? 'mine' : ''} ${win === fx.away ? 'win' : ''}" title="${esc(a.name)}"><b>${esc(a.code)}</b>${crest(fx.away, 22)}</span>
    </div>
  </div>`;
}

function wcBracketPanel(state) {
  const b = getWorldCupBracket(state);
  const qfDefaults = [
    ['1A', '2B'], ['1C', '2D'], ['1B', '2A'], ['1D', '2C'],
  ];
  const section = (title, ties, defaults) => `<div class="wc-round">
      <div class="wc-round-title">${esc(title)}</div>
      ${ties.map((t, i) => wcTieRow(t.fixture, defaults?.[i]?.[0] ?? t.empty[0], defaults?.[i]?.[1] ?? t.empty[1], state.nationId)).join('')}
    </div>`;
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('trophy', 18)} Knockout bracket</h2><span class="panel-hint">Draws go to penalties</span></div>
    ${section('Quarter-finals', b.qf, qfDefaults)}
    ${section('Semi-finals', b.sf)}
    ${section('Final', b.final)}
    ${state.champion ? `<div class="wc-champion-line">${icon('trophy', 15)} <span>World Champions: <b>${esc(NATIONS[state.champion].name)}</b></span></div>` : ''}
  </section>`;
}

function wcScorersPanel(state) {
  const rows = getWorldCupTopScorers(state, 6);
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('star', 18)} Golden Boot race</h2></div>
    ${rows.length ? `<div class="scorer-list">${rows.map((s, i) => {
    const n = s.clubId ? NATIONS[s.clubId] : null;
    return `<div class="scorer-row ${s.clubId === state.nationId ? 'mine' : ''}">
        <span class="sc-pos">${i + 1}</span>
        ${n ? crest(n.id, 22) : ''}
        <span class="scorer-name">${esc(s.name)}${n ? ` <small>${esc(n.code)}</small>` : ''}</span>
        <span class="scorer-stat">${s.goals}G ${s.assists}A</span>
      </div>`;
  }).join('')}</div>` : emptyState('No goals scored yet.')}
  </section>`;
}

// ---------------------------------------------------------------------------
// Player upgrade modal
// ---------------------------------------------------------------------------

export function worldcupPlayerModal(app, playerId) {
  const state = app.save.worldCup;
  if (!state) return '';
  const p = state.squad.find((x) => x.id === playerId);
  if (!p) return '';
  const nation = NATIONS[state.nationId];
  const active = state.status === 'active';
  const canSpend = active && state.ap > 0;
  return `<div class="modal-head">
      <div class="kicker">${esc(nation.name)} · #${p.number}${p.isMarquee ? ' · Star player' : ''}</div>
      <h2>${esc(p.name)}</h2>
      <p class="modal-sub">${ROLE_LONG[p.role] ?? p.role}${p.pos && p.pos !== p.role ? ` · ${esc(p.pos)}` : ''} · ${p.ovr} OVR</p>
    </div>
    <div class="modal-body">
      <div class="wc-attr-head"><span>${icon('bolt', 15)} Spend attribute points</span><span class="grade-pill">${state.ap} AP available</span></div>
      <p class="dev-lead">Each upgrade adds +1 to one attribute.${active ? '' : ' The tournament is over, so upgrades are closed.'}</p>
      <div class="attr-upgrade-list">
        ${ATTRIBUTE_KEYS.map((k) => {
    const val = p.attrs[k];
    const can = canSpend && val < 99;
    const why = !active ? 'World Cup over' : state.ap <= 0 ? 'No attribute points' : 'Maxed';
    return `<div class="attr-upgrade">
            <span class="au-name">${ATTRIBUTE_LABELS[k]}</span>
            ${bar(val, { max: 100, tone: val >= 80 ? 'lime' : val >= 65 ? 'cyan' : 'muted' })}
            <b class="au-val">${val}</b>
            <button class="btn btn-lime btn-sm au-btn" data-action="wc-upgrade" data-id="${esc(p.id)}" data-key="${k}" ${can ? '' : 'disabled'} title="${can ? `Upgrade ${ATTRIBUTE_LABELS[k]}` : why}">${icon('plus', 14)} 1 AP</button>
          </div>`;
  }).join('')}
      </div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-action="close-modal">Close</button></div>`;
}

// ---------------------------------------------------------------------------
// Match review modal
// ---------------------------------------------------------------------------

export function worldcupReviewBody(app, review) {
  const me = NATIONS[review.nationId];
  const opp = NATIONS[review.oppId];
  const s = review.stats;
  const goalRow = (g, mine) => `<div class="goal-row ${mine ? 'for' : 'against'}">
    <span class="goal-min">${g.minute}'</span><span class="goal-ball">${icon('ball', 14)}</span>
    <span class="goal-name"><b>${esc(g.playerName)}</b>${g.assistName ? `<small>assist ${esc(g.assistName)}</small>` : ''}</span>
  </div>`;
  const pensLine = review.pens
    ? `<div class="wc-pens">${icon('target', 14)} <span>${review.pens.gf > review.pens.ga ? `${esc(me.shortName)} win` : `${esc(opp.shortName)} win`} ${Math.max(review.pens.gf, review.pens.ga)}–${Math.min(review.pens.gf, review.pens.ga)} on penalties</span></div>`
    : '';
  let nextLine = '';
  if (review.finish === 'champion') {
    nextLine = `<div class="info-box lime">${icon('trophy', 15)} <b>World Champions!</b> ${esc(me.name)} lift the trophy. You earned a +5 AP bonus.</div>`;
  } else if (review.finish) {
    nextLine = `<div class="warn-box">${icon('info', 15)} <b>World Cup over.</b> ${esc(me.shortName)} ${esc(worldCupFinishSentence(review.finish))}. ${esc(review.championName ?? '')} won the tournament.</div>`;
  } else if (review.nextFixture) {
    nextLine = `<div class="info-box">${icon('arrowRight', 15)} <b>Next:</b> ${esc(review.nextFixture.roundLabel)} vs ${esc(review.nextFixture.oppName)}.</div>`;
  }
  const goalsFor = review.goalsFor ?? [];
  const goalsAgainst = review.goalsAgainst ?? [];
  return `<div class="modal-head">
      <div class="kicker">${review.simulated ? 'Simulated match' : 'Full-time'} · ${esc(review.roundLabel)} · World Cup</div>
      <h2>${esc(review.headline.title)}</h2>
    </div>
    <div class="modal-body review-body">
      <div class="score-banner">
        <div class="sb-team">${crest(me.id, 62)}<b>${esc(me.shortName)}</b><span>You</span></div>
        <div class="sb-score"><span>${review.gf}</span><i>–</i><span>${review.ga}</span></div>
        <div class="sb-team">${crest(opp.id, 62)}<b>${esc(opp.shortName)}</b><span>Opponent</span></div>
      </div>
      ${pensLine}
      <p class="review-text">${esc(review.headline.body)}</p>
      ${(goalsFor.length || goalsAgainst.length) ? `<div class="goal-list">
        ${goalsFor.map((g) => goalRow(g, true)).join('')}
        ${goalsAgainst.map((g) => goalRow(g, false)).join('')}
      </div>` : ''}
      <div class="stat-grid">
        ${statCompare('Possession', s.possession[0], s.possession[1], { suffix: '%' })}
        ${statCompare('Shots', s.shots[0], s.shots[1])}
        ${statCompare('On target', s.shotsOnTarget[0], s.shotsOnTarget[1])}
        ${statCompare('Pass accuracy', s.passAccuracy[0], s.passAccuracy[1], { suffix: '%' })}
        ${statCompare('Corners', s.corners[0], s.corners[1])}
      </div>
      <div class="review-ratings">
        <div class="rr-head"><h3>${icon('bolt', 16)} Rewards</h3><span class="grade-pill">+${review.apGain} AP · ${review.apTotal} available</span></div>
        <div class="delta-chips big">
          <span class="delta-chip up">Attribute points <b>+${review.apGain}</b></span>
          <span class="delta-chip ${review.outcome === 'W' ? 'up' : review.outcome === 'L' ? 'down' : ''}">Result <b>${review.outcome}</b></span>
          <span class="delta-chip">Record <b>${review.record.won}W ${review.record.drawn}D ${review.record.lost}L</b></span>
        </div>
        ${nextLine}
        ${review.apTotal > 0 && !review.finish ? `<p class="pause-tip">${icon('bolt', 13)} You have ${review.apTotal} attribute point${review.apTotal === 1 ? '' : 's'} to spend in the Squad tab.</p>` : ''}
      </div>
    </div>
    <div class="modal-foot">
      ${review.finish ? `<button class="btn btn-ghost" data-action="wc-new">${icon('refresh', 15)} New World Cup</button>
      <button class="btn btn-lime" data-action="post-continue">${icon('check', 15)} Continue</button>`
    : `<button class="btn btn-lime btn-block" data-action="post-continue">Continue</button>`}
    </div>`;
}
