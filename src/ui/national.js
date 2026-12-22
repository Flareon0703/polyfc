// Player Career national team screens: the Nation tab (call-up status,
// upcoming cups, history) and the international tournament view, plus the
// match review modal for World Cup and continental cup matches.

import {
  NATIONS, getNationContinent,
} from '../data/nations.js';
import {
  NATIONAL_MIN_OVR, nationalFinishLabel, nationalFinishSentence, nationalVenue, getNationalNextInfo,
  getNationalProgress, getNationalGroupTables, getNationalBracket, getNationalUserFixtures,
  getNationalTopScorers, getFixtureOutcome, winnerOf, tournamentForSeason,
  tournamentName, tournamentYear,
} from '../engine/national.js';
import { stageTitle } from '../engine/worldcup.js';
import {
  crest, icon, stylePill, styleEdgeChip, esc, statCompare, emptyState,
} from './parts.js';

// ---------------------------------------------------------------------------
// Nation tab
// ---------------------------------------------------------------------------

export function nationTab(app, state) {
  const nation = NATIONS[state.nationId] ?? NATIONS.england;
  const continent = getNationContinent(nation.id);
  const cur = state.national?.current ?? null;
  if (cur) return tournamentView(app, state, cur, nation, continent);
  return nationHomeView(app, state, nation, continent);
}

function upcomingTournaments(state) {
  const list = [];
  let s = state.status === 'season-end' ? state.season + 1 : state.season;
  const limit = s + 16;
  while (list.length < 3 && s <= limit) {
    const due = tournamentForSeason(s);
    if (due) {
      const naming = tournamentName(due.kind, state.nationId);
      list.push({ ...due, ...naming, season: s });
    }
    s++;
  }
  return list;
}

function nationHistoryRow(h) {
  const finish = h.finish ?? 'group';
  const ps = h.proStats ?? {};
  const tone = finish === 'champion' ? 'win' : finish === 'runner-up' ? 'draw' : 'loss';
  return `<div class="nat-hist-row">
    <span class="nat-hist-ico ${finish === 'champion' ? 'gold' : ''}">${icon('trophy', 17)}</span>
    <div class="nat-hist-main">
      <b>${esc(h.name)} ${h.year ?? ''}</b>
      <small>${esc(nationalFinishLabel(finish))}${h.championName && finish !== 'champion' ? ` · ${esc(h.championName)} champions` : ''} · ${ps.apps ?? 0} apps, ${ps.goals ?? 0} goals, ${ps.assists ?? 0} assists</small>
    </div>
    <span class="tag ${tone}">${finish === 'champion' ? 'Winners' : esc(nationalFinishLabel(finish))}</span>
  </div>`;
}

function nationHomeView(app, state, nation, continent) {
  const pro = state.pro;
  const nat = state.national ?? { caps: 0, goals: 0, assists: 0, motm: 0, history: [] };
  const eligible = pro.ovr >= NATIONAL_MIN_OVR;
  const year = tournamentYear(state.season);
  const upcoming = upcomingTournaments(state);
  const lastCallup = nat.lastCallup ?? null;
  const history = nat.history ?? [];

  const hero = `<section class="panel nat-hero">
    <div class="nat-hero-top">
      <span class="nat-crest">${crest(nation.id, 84)}</span>
      <div class="nat-hero-id">
        <div class="kicker">${esc(continent.name)} · ${esc(continent.id)} · ${esc(continent.cup)}</div>
        <h2>${esc(nation.name)} <span class="rh-num">${esc(nation.nickname)}</span></h2>
        <p>“${esc(nation.motto)}” · Coach ${esc(nation.coach)}</p>
        <div class="hub-meta">${stylePill(nation.playstyle)}<span class="meta-chip">${icon('star', 12)} Squad rating ${nation.rating}</span></div>
      </div>
    </div>
    <div class="record-row nat-record">
      <div><b>${nat.caps ?? 0}</b><span>caps</span></div>
      <div><b>${nat.goals ?? 0}</b><span>goals</span></div>
      <div><b>${nat.assists ?? 0}</b><span>assists</span></div>
      <div><b>${nat.motm ?? 0}</b><span>MOTM</span></div>
    </div>
  </section>`;

  const callupCard = `<section class="panel nat-callup">
    <div class="panel-head"><h2>${icon('flag', 18)} National team call-up</h2><span class="panel-hint">${eligible ? 'Eligible' : `${pro.ovr} / ${NATIONAL_MIN_OVR} OVR`}</span></div>
    <div class="info-box ${eligible ? 'lime' : ''}">
      ${icon(eligible ? 'check' : 'info', 15)}
      ${eligible
    ? `<b>${esc(pro.name)} is eligible for ${esc(nation.shortName)}.</b> You will be called up for the next ${esc(nation.shortName)} tournament at the end of the season.`
    : `<b>${esc(pro.name)} is not yet eligible for ${esc(nation.shortName)}.</b> Reach <b>${NATIONAL_MIN_OVR} OVR</b> to be called up. You are on ${pro.ovr} OVR — ${NATIONAL_MIN_OVR - pro.ovr} to go.`}
    </div>
    ${lastCallup && !lastCallup.calledUp && state.status === 'season-end' && lastCallup.season === state.season
    ? `<div class="warn-box">${icon('info', 15)} Not called up for ${esc(lastCallup.name)} ${lastCallup.year}: you finished that season on ${lastCallup.ovr ?? pro.ovr} OVR (${NATIONAL_MIN_OVR} needed).</div>`
    : ''}
    <div class="nat-rules">
      <div><span class="nat-rule-ico">${icon('globe', 16)}</span><div><b>World Cup every 4 years</b><small>Called up at the end of a season when you have 82+ OVR. 16 nations, four groups, then quarter-finals, semi-finals and final.</small></div></div>
      <div><span class="nat-rule-ico">${icon('trophy', 16)}</span><div><b>${esc(continent.cup)} — 2 years after the World Cup</b><small>${esc(nation.shortName)} meets the 7 other ${esc(continent.adjective)} nations in Group A or B. Top two go through to the semi-finals.</small></div></div>
      <div><span class="nat-rule-ico">${icon('play', 16)}</span><div><b>Play or simulate</b><small>You control ${esc(pro.name)} in every ${esc(nation.shortName)} match. Goals, assists and ratings win caps and boost reputation and fan love.</small></div></div>
    </div>
  </section>`;

  const upcomingCard = `<section class="panel">
    <div class="panel-head"><h2>${icon('calendar', 18)} Coming up for ${esc(nation.shortName)}</h2><span class="panel-hint">${year} season</span></div>
    <div class="nat-upcoming">${upcoming.map((t) => {
    const thisSummer = t.season === state.season && state.status === 'active';
    const when = t.season === state.season
      ? (state.status === 'active' ? 'This summer — after the season ends' : 'This summer')
      : `End of Season ${t.season}`;
    return `<div class="nat-up-row ${thisSummer && eligible ? 'mine' : ''}">
        <span class="nat-up-ico">${icon(t.kind === 'worldcup' ? 'globe' : 'trophy', 17)}</span>
        <div class="nat-up-main"><b>${esc(t.name)} ${t.year}</b><small>${esc(when)} · ${t.kind === 'worldcup' ? '16 nations' : `8 ${esc(continent.adjective)} nations`}</small></div>
        <span class="tag ${thisSummer && eligible ? 'win' : ''}">${t.kind === 'worldcup' ? 'World Cup' : esc(continent.cupShort)}</span>
      </div>`;
  }).join('')}</div>
  </section>`;

  const historyCard = `<section class="panel">
    <div class="panel-head"><h2>${icon('book', 18)} ${esc(nation.shortName)} tournaments</h2><span class="panel-hint">${history.length} played</span></div>
    ${history.length ? `<div class="nat-hist-list">${history.map(nationHistoryRow).join('')}</div>` : emptyState(`No tournaments with ${nation.shortName} yet. Reach ${NATIONAL_MIN_OVR} OVR and finish a season before a cup summer.`)}
  </section>`;

  return `<div class="grid-2">
    <div class="col-main">${hero}${callupCard}${upcomingCard}${historyCard}</div>
    <div class="col-side">
      <section class="panel nat-about">
        <div class="panel-head"><h2>${icon('info', 18)} Your nation</h2></div>
        <div class="job-box"><div class="job-box-label">${icon('globe', 13)} ${esc(continent.name)}</div><p>${esc(nation.name)} play in ${esc(continent.id)} (${esc(continent.name)}). The continental cup is the <b>${esc(continent.cup)}</b>, also called ${esc(continent.cupShort)}.</p></div>
        <div class="job-box"><div class="job-box-label">${icon('shirt', 13)} Your pro</div><p>${esc(pro.name)} · ${esc(pro.posLabel ?? pro.position)} · ${pro.ovr} OVR · ${esc(nation.shortName)}. National team caps: ${nat.caps ?? 0}. International goals: ${nat.goals ?? 0}.</p></div>
        <div class="job-box"><div class="job-box-label">${icon('spark', 13)} Why it matters</div><p>Every international win, goal and high rating adds reputation and fan love — the same numbers the Ballon d'Or vote looks at.</p></div>
      </section>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Tournament view (active or complete)
// ---------------------------------------------------------------------------

function groupTableHtml(rows, highlightId) {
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

function tieRow(fx, emptyA, emptyB, userId) {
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

function bracketPanel(t) {
  const rounds = getNationalBracket(t);
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('trophy', 18)} Knockout bracket</h2><span class="panel-hint">Draws go to penalties</span></div>
    ${rounds.map((r) => `<div class="wc-round">
      <div class="wc-round-title">${esc(r.title)}</div>
      ${r.ties.map((tie) => tieRow(tie.fixture, tie.empty[0], tie.empty[1], t.nationId)).join('')}
    </div>`).join('')}
    ${t.champion ? `<div class="wc-champion-line">${icon('trophy', 15)} <span>${esc(t.name)} ${t.year} winners: <b>${esc(NATIONS[t.champion]?.name ?? '')}</b></span></div>` : ''}
  </section>`;
}

function resultsPanel(t) {
  const rows = getNationalUserFixtures(t).filter((f) => f.played);
  return `<section class="panel">
    <div class="panel-head"><h2>${icon('calendar', 18)} Your matches</h2><span class="panel-hint">${rows.length} played</span></div>
    ${rows.length ? `<div class="wc-results">${rows.map((f) => {
    const h = NATIONS[f.home];
    const a = NATIONS[f.away];
    const out = getFixtureOutcome(f, t.nationId) ?? 'D';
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

function tournamentView(app, state, t, nation, continent) {
  const active = t.status === 'active';
  const nextInfo = getNationalNextInfo(t);
  const ps = t.proStats ?? { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0 };
  const avg = ps.apps ? ps.ratingSum / ps.apps : 0;
  const champion = t.champion ? NATIONS[t.champion] : null;
  const isChamp = t.userFinish === 'champion';
  const mins = app.save.settings.matchMinutes ?? 4;
  const pro = state.pro;

  const title = active
    ? (t.stage === 'group' ? `Group ${t.userGroup} · Matchday ${t.round} of 3` : stageTitle(t.stage))
    : isChamp ? `${t.name} champions!` : nationalFinishLabel(t.userFinish);
  const blurb = active
    ? (t.stage === 'group'
      ? `${nation.shortName} are in Group ${t.userGroup} with ${t.groups[t.userGroup].filter((id) => id !== nation.id).map((id) => NATIONS[id].name).join(', ')}. Top two go through.`
      : `${nation.shortName} are in the ${stageTitle(t.stage).toLowerCase()} of the ${t.name}. A draw goes to penalties.`)
    : isChamp
      ? `${nation.shortName} lifted the ${t.name} trophy in ${t.year}. ${pro.name} finished with ${ps.goals} goal${ps.goals === 1 ? '' : 's'} and ${ps.assists} assist${ps.assists === 1 ? '' : 's'}.`
      : `${nation.shortName} ${nationalFinishSentence(t, t.userFinish)}.${champion ? ` ${champion.name} won the ${t.year} ${t.name}.` : ''}`;

  const nextCard = active && nextInfo ? `<section class="panel next-fixture nat-next">
    <div class="nf-top"><span class="kicker">${esc(nextInfo.roundLabel)} · ${esc(t.name)} ${t.year}</span><span class="venue-pill">${icon('globe', 13)} ${esc(nationalVenue(t))}</span></div>
    <div class="nf-teams">
      <div class="nf-team home">${crest(nextInfo.me.id, 78)}<b>${esc(nextInfo.me.shortName)}</b><span>You</span></div>
      <div class="nf-mid"><span class="nf-vs">vs</span>${nextInfo.stage !== 'group' ? `<span class="tag">${esc(nextInfo.stageLabel)}</span>` : ''}</div>
      <div class="nf-team">${crest(nextInfo.opp.id, 78)}<b>${esc(nextInfo.opp.shortName)}</b><span>${esc(nextInfo.opp.nickname)}</span></div>
    </div>
    <div class="nf-matchup">
      <div class="nf-styles">${stylePill(nextInfo.me.playstyle)}<span class="vs-small">vs</span>${stylePill(nextInfo.opp.playstyle)}</div>
      ${styleEdgeChip(nextInfo.edge)}
    </div>
    <p class="nf-blurb">${esc(nextInfo.opp.name)} — coached by ${esc(nextInfo.opp.coach)}. Squad rating ${nextInfo.opp.rating}. ${esc(pro.name)} starts for ${esc(nextInfo.me.shortName)}.</p>
    <div class="nat-next-actions">
      <div class="min-seg" title="Match length"><span>Length</span>${[2, 4, 6].map((m) => `<button class="mini-seg ${mins === m ? 'on' : ''}" data-action="set-minutes" data-value="${m}">${m}m</button>`).join('')}</div>
      <button class="btn btn-ghost" data-action="nat-sim">${icon('tv', 16)} Sim Match</button>
      <button class="btn btn-lime" data-action="nat-play">${icon('play', 16)} Play Match</button>
    </div>
  </section>` : '';

  const scorerRows = getNationalTopScorers(t, 6);
  const scorersPanel = `<section class="panel">
    <div class="panel-head"><h2>${icon('star', 18)} Golden Boot race</h2></div>
    ${scorerRows.length ? `<div class="scorer-list">${scorerRows.map((s, i) => {
    const n = s.clubId ? NATIONS[s.clubId] : null;
    const mine = s.playerId === 'pro';
    return `<div class="scorer-row ${s.clubId === t.nationId ? 'mine' : ''} ${mine ? 'pro' : ''}">
        <span class="sc-pos">${i + 1}</span>
        ${n ? crest(n.id, 22) : ''}
        <span class="scorer-name">${esc(s.name)}${mine ? ' <small>(you)</small>' : n ? ` <small>${esc(n.code)}</small>` : ''}</span>
        <span class="scorer-stat">${s.goals}G ${s.assists}A</span>
      </div>`;
  }).join('')}</div>` : emptyState('No goals scored yet.')}
  </section>`;

  const newsPanel = `<section class="panel">
    <div class="panel-head"><h2>${icon('book', 18)} ${esc(t.shortName)} news</h2></div>
    <div class="news-list">${(t.news ?? []).slice(0, 4).map((n) => `<article class="news-card compact type-${esc(n.type ?? 'info')}">
      <div class="news-top"><span class="tag">${esc(n.tag ?? t.shortName)}</span><span class="news-meta">${t.year}</span></div>
      <h4>${esc(n.title ?? '')}</h4>
      ${n.text ? `<p>${esc(n.text)}</p>` : ''}
    </article>`).join('') || emptyState('No news yet.')}</div>
  </section>`;

  const hero = `<section class="panel nat-hero ${isChamp ? 'is-champ' : ''}">
    <div class="nat-hero-top">
      <span class="nat-crest">${crest(nation.id, 84)}</span>
      <div class="nat-hero-id">
        <div class="kicker">${esc(t.name)} ${t.year} · ${esc(continent.name)} · ${esc(getNationalProgress(t))}</div>
        <h2>${esc(nation.name)} <span class="rh-num">${esc(title)}</span></h2>
        <p>${esc(blurb)}</p>
        <div class="hub-meta">
          <span class="meta-chip">${icon('shirt', 12)} ${ps.apps} apps</span>
          <span class="meta-chip">${icon('ball', 12)} ${ps.goals} goals</span>
          <span class="meta-chip">${icon('spark', 12)} ${ps.assists} assists</span>
          <span class="meta-chip">${icon('star', 12)} ${avg.toFixed(2)} avg rating</span>
          ${ps.motm ? `<span class="meta-chip">${icon('fire', 12)} ${ps.motm} MOTM</span>` : ''}
        </div>
      </div>
    </div>
    <div class="record-row nat-record">
      <div><b>${t.record.played}</b><span>played</span></div>
      <div><b>${t.record.won}</b><span>won</span></div>
      <div><b>${t.record.drawn}</b><span>drawn</span></div>
      <div><b>${t.record.lost}</b><span>lost</span></div>
      <div><b>${t.record.gf}-${t.record.ga}</b><span>goals</span></div>
    </div>
  </section>`;

  const groupsPanel = `<section class="panel">
    <div class="panel-head"><h2>${icon('chart', 18)} Group tables</h2><span class="panel-hint">Top two in each group go through</span></div>
    <div class="wc-group-grid ${t.kind === 'continental' ? 'nat-two-groups' : ''}">${getNationalGroupTables(t).map(({ group, rows }) => `<div class="wc-group-card">
      <div class="wc-group-title">Group ${group}</div>
      ${groupTableHtml(rows, t.nationId)}
    </div>`).join('')}</div>
  </section>`;

  return `<div class="grid-2">
    <div class="col-main">
      ${hero}
      ${nextCard}
      ${resultsPanel(t)}
      ${groupsPanel}
    </div>
    <div class="col-side">
      ${bracketPanel(t)}
      ${scorersPanel}
      ${newsPanel}
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// National match review modal
// ---------------------------------------------------------------------------

export function nationalReviewBody(app, review) {
  const me = NATIONS[review.nationId];
  const opp = NATIONS[review.oppId];
  const s = review.stats;
  const p = review.pro;
  const d = review.deltas ?? { reputation: 0, fans: 0, condition: 0 };
  const goalRow = (g, mine) => `<div class="goal-row ${mine ? 'for' : 'against'}">
    <span class="goal-min">${g.minute}'</span><span class="goal-ball">${icon('ball', 14)}</span>
    <span class="goal-name"><b>${esc(g.playerName)}</b>${g.assistName ? `<small>assist ${esc(g.assistName)}</small>` : ''}</span>
  </div>`;
  const pensLine = review.pens
    ? `<div class="wc-pens">${icon('target', 14)} <span>${review.pens.gf > review.pens.ga ? `${esc(me.shortName)} win` : `${esc(opp.shortName)} win`} ${Math.max(review.pens.gf, review.pens.ga)}–${Math.min(review.pens.gf, review.pens.ga)} on penalties</span></div>`
    : '';
  let nextLine = '';
  if (review.finish === 'champion') {
    nextLine = `<div class="info-box lime">${icon('trophy', 15)} <b>${esc(review.name)} champions!</b> ${esc(me.name)} lift the trophy. Report back for pre-season when you are ready.</div>`;
  } else if (review.finish) {
    nextLine = `<div class="warn-box">${icon('info', 15)} <b>${esc(review.name)} ${review.year} is over.</b> ${esc(me.shortName)} ${esc(nationalFinishSentence({ name: review.name }, review.finish))}. ${esc(review.championName ?? '')} won the tournament.</div>`;
  } else if (review.nextFixture) {
    nextLine = `<div class="info-box">${icon('arrowRight', 15)} <b>Next:</b> ${esc(review.nextFixture.roundLabel)} vs ${esc(review.nextFixture.oppName)}.</div>`;
  }
  const goalsFor = review.goalsFor ?? [];
  const goalsAgainst = review.goalsAgainst ?? [];
  const pt = review.proTournament ?? { apps: 0, goals: 0, assists: 0, avg: 0 };
  const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  return `<div class="modal-head">
      <div class="kicker">${review.simulated ? 'Simulated match' : 'Full-time'} · ${esc(review.roundLabel)} · ${esc(review.name)} ${review.year}</div>
      <h2>${esc(review.headline.title)}</h2>
    </div>
    <div class="modal-body review-body">
      <div class="score-banner">
        <div class="sb-team">${crest(me.id, 62)}<b>${esc(me.shortName)}</b><span>You</span></div>
        <div class="sb-score"><span>${review.gf}</span><i>–</i><span>${review.ga}</span></div>
        <div class="sb-team">${crest(opp.id, 62)}<b>${esc(opp.shortName)}</b><span>Opponent</span></div>
      </div>
      ${pensLine}
      <div class="pro-strip">
        <div class="ps-rating"><b>${p.rating.toFixed(1)}</b><span>Your rating</span></div>
        <div class="ps-stat"><b>${p.goals}</b><span>Goals</span></div>
        <div class="ps-stat"><b>${p.assists}</b><span>Assists</span></div>
        <div class="ps-stat"><b>${p.minutes}</b><span>Minutes</span></div>
        ${p.motm ? `<div class="ps-motm">${icon('star', 15)} Man of the Match</div>` : ''}
      </div>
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
        <div class="rr-head"><h3>${icon('spark', 16)} International rewards</h3><span class="grade-pill">${review.caps} cap${review.caps === 1 ? '' : 's'}</span></div>
        <div class="delta-chips big">
          <span class="delta-chip ${tone(d.reputation)}">Reputation <b>${d.reputation > 0 ? '+' : ''}${Number(d.reputation).toFixed(1)}</b></span>
          <span class="delta-chip ${tone(d.fans)}">Fan love <b>${d.fans > 0 ? '+' : ''}${Number(d.fans).toFixed(1)}</b></span>
          <span class="delta-chip ${tone(d.condition)}">Condition <b>${d.condition > 0 ? '+' : ''}${Number(d.condition).toFixed(1)}</b></span>
        </div>
        <div class="info-box">${icon('globe', 15)} <b>${esc(review.shortName)} ${review.year}:</b> ${pt.apps} app${pt.apps === 1 ? '' : 's'}, ${pt.goals} goal${pt.goals === 1 ? '' : 's'}, ${pt.assists} assist${pt.assists === 1 ? '' : 's'}, ${Number(pt.avg ?? 0).toFixed(2)} avg rating.</div>
        <div class="info-box">${icon('flag', 15)} <b>${esc(review.name)}:</b> ${esc(review.roundLabel)} · ${esc(review.headline.tag)}${review.finish ? ` · ${esc(nationalFinishLabel(review.finish))}` : ''}.</div>
        ${nextLine}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-lime btn-block" data-action="post-continue">Continue</button>
    </div>`;
}

