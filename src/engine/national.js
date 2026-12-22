// Player Career national teams: the World Cup every 4 years and the
// continental cup 2 years after it (AFCON, Euros, Copa América, Asian Cup,
// Gold Cup, OFC Nations Cup). A career pro with 82+ OVR is called up; the pro
// joins the national squad and can play or simulate every match.

import {
  NATIONS, nationsByContinent, getNationContinent,
} from '../data/nations.js';
import { styleEdge } from '../data/playstyles.js';
import { buildNationSquad, winnerOf, getFixtureOutcome, stageTitle } from './worldcup.js';
import { buildLineup, getStyleLevel } from './lineup.js';
import { simulateMatch } from './league.js';
import { mulberry32, hashSeed, shuffle, clamp, uid } from './rng.js';

export const NATIONAL_MIN_OVR = 82;
export const WORLD_CUP_SIZE = 16;
export const CONTINENTAL_SIZE = 8;
// Reputation and fan love run from 0 to 4000 in Player Career.
export const FAME_MAX = 4000;

const WC_GROUP_IDS = ['A', 'B', 'C', 'D'];
const CONT_GROUP_IDS = ['A', 'B'];
const STAGE_ORDER = ['group', 'qf', 'sf', 'final'];

const FINISH_LABELS = {
  champion: 'Champions', 'runner-up': 'Runners-up', sf: 'Semi-finals', qf: 'Quarter-finals', group: 'Group stage',
};
const FINISH_SENTENCES = {
  champion: (t) => `won the ${t.name}`,
  'runner-up': (t) => `lost the ${t.name} final`,
  sf: () => 'were knocked out in the semi-finals',
  qf: () => 'were knocked out in the quarter-finals',
  group: () => 'went out in the group stage',
};

function round1(v) {
  return Math.round(v * 10) / 10;
}

export function nationalFinishLabel(finish) {
  return FINISH_LABELS[finish] ?? 'Group stage';
}

export function nationalFinishSentence(t, finish) {
  return (FINISH_SENTENCES[finish] ?? FINISH_SENTENCES.group)(t ?? { name: 'tournament' });
}

export function nationalVenue(t) {
  if (!t) return 'National Stadium';
  return t.kind === 'worldcup' ? 'World Cup Stadium' : `${t.shortName} Stadium`;
}

// ---------------------------------------------------------------------------
// Calendar: which tournament happens after a career season?
// Season 1 ends in 2026 (World Cup), then 2028 (continental cup, two years
// after the World Cup), 2030 (World Cup), and so on.
// ---------------------------------------------------------------------------

export function tournamentYear(season) {
  return 2025 + season;
}

export function tournamentForSeason(season) {
  const year = tournamentYear(season);
  const mod = ((year % 4) + 4) % 4;
  if (mod === 2) return { kind: 'worldcup', year };
  if (mod === 0) return { kind: 'continental', year };
  return null;
}

/** The next international tournament from a season onward (inclusive). */
export function nextTournamentInfo(season) {
  for (let s = Math.max(1, season); s <= Math.max(1, season) + 4; s++) {
    const t = tournamentForSeason(s);
    if (t) return { ...t, season: s };
  }
  return null;
}

export function tournamentName(kind, nationId) {
  if (kind === 'worldcup') return { name: 'World Cup', shortName: 'World Cup' };
  const c = getNationContinent(nationId);
  return { name: c?.cup ?? 'Continental Cup', shortName: c?.cupShort ?? 'Continental Cup' };
}

/** Call-up details for the summer after `season`, or null if no cup is due. */
export function nationalCallupInfo(season, nationId) {
  const due = tournamentForSeason(season);
  if (!due) return null;
  const naming = tournamentName(due.kind, nationId);
  return {
    ...due, ...naming, season,
    nationId,
    continent: NATIONS[nationId]?.continent ?? null,
    minOvr: NATIONAL_MIN_OVR,
  };
}

// ---------------------------------------------------------------------------
// Draw and fixtures
// ---------------------------------------------------------------------------

function drawPots(teams, groupCount, size, groupIds, seedKey) {
  const rng = mulberry32(hashSeed(seedKey));
  const sorted = [...teams].sort((a, b) =>
    (NATIONS[b]?.rating ?? 0) - (NATIONS[a]?.rating ?? 0) || a.localeCompare(b));
  const groups = Object.fromEntries(groupIds.map((g) => [g, []]));
  for (let p = 0; p < size; p++) {
    const pot = shuffle(sorted.slice(p * groupCount, p * groupCount + groupCount), rng);
    groupIds.forEach((g, i) => {
      if (pot[i]) groups[g].push(pot[i]);
    });
  }
  return groups;
}

function drawTeams(nationId, kind, seed) {
  const others = kind === 'worldcup'
    ? Object.values(NATIONS).filter((n) => n.id !== nationId)
      .sort((a, b) => b.rating - a.rating || a.code.localeCompare(b.code))
    : nationsByContinent(NATIONS[nationId].continent).filter((n) => n.id !== nationId);
  const size = kind === 'worldcup' ? WORLD_CUP_SIZE : CONTINENTAL_SIZE;
  const teams = [nationId, ...others.slice(0, size - 1).map((n) => n.id)];
  if (kind === 'worldcup') {
    return { groupIds: WC_GROUP_IDS, groups: drawPots(teams, 4, 4, WC_GROUP_IDS, `nat-wc-draw-${seed}-${nationId}`) };
  }
  return { groupIds: CONT_GROUP_IDS, groups: drawPots(teams, 2, 4, CONT_GROUP_IDS, `nat-cont-draw-${seed}-${nationId}-${NATIONS[nationId].continent}`) };
}

function createGroupFixtures(groups, groupIds) {
  const fixtures = [];
  for (const g of groupIds) {
    const t = groups[g];
    const rounds = [
      [[t[0], t[1]], [t[2], t[3]]],
      [[t[0], t[2]], [t[3], t[1]]],
      [[t[3], t[0]], [t[1], t[2]]],
    ];
    rounds.forEach((pairs, ri) => {
      pairs.forEach(([home, away], mi) => {
        fixtures.push({
          id: `nat-g${g}-r${ri + 1}-m${mi + 1}`,
          stage: 'group', group: g, round: ri + 1, slot: 0,
          home, away, played: false, scoreH: null, scoreA: null,
        });
      });
    });
  }
  return fixtures;
}

function pushNews(t, entry) {
  t.news.unshift({ id: uid('nat'), ...entry });
  if (t.news.length > 20) t.news.length = 20;
}

function addCareerNews(state, entry) {
  if (!state?.news) return;
  state.news.unshift({
    id: uid('story'),
    round: state.round,
    season: state.season,
    ...entry,
  });
  if (state.news.length > 70) state.news.length = 70;
}

export function createNationalTournament(state, { season = state.season, seed = state.seed } = {}) {
  const nationId = state?.nationId;
  const nation = NATIONS[nationId];
  if (!nation) return null;
  const callup = nationalCallupInfo(season, nationId);
  if (!callup) return null;
  const { groupIds, groups } = drawTeams(nationId, callup.kind, seed);
  const userGroup = groupIds.find((g) => groups[g].includes(nationId));
  const t = {
    id: `${callup.kind}-${callup.year}-${nationId}`,
    kind: callup.kind,
    name: callup.name,
    shortName: callup.shortName,
    year: callup.year,
    season,
    nationId,
    continent: nation.continent,
    seed,
    groupIds,
    groups,
    userGroup,
    fixtures: createGroupFixtures(groups, groupIds),
    stage: 'group',
    round: 1,
    scorers: {},
    record: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 },
    proStats: { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0 },
    status: 'active',
    champion: null,
    userFinish: null,
    news: [],
  };
  const rivals = groups[userGroup].filter((id) => id !== nationId).map((id) => NATIONS[id].name);
  const news = {
    type: 'milestone', tag: 'Called up',
    title: `${state.pro.name} called up by ${nation.name}`,
    text: `${nation.coach} has named ${state.pro.name} in the ${nation.shortName} squad for the ${t.name} ${t.year}. ${nation.shortName} face ${rivals.join(', ')} in Group ${userGroup}.`,
  };
  pushNews(t, news);
  addCareerNews(state, news);
  return t;
}

// ---------------------------------------------------------------------------
// Read helpers
// ---------------------------------------------------------------------------

export function computeNationalGroupTable(t, group) {
  const ids = t.groups[group] ?? [];
  const rows = new Map(ids.map((id) => [id, {
    nationId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [],
  }]));
  const played = t.fixtures
    .filter((f) => f.stage === 'group' && f.group === group && f.played)
    .sort((a, b) => a.round - b.round);
  for (const f of played) {
    const h = rows.get(f.home);
    const a = rows.get(f.away);
    if (!h || !a) continue;
    h.played++; a.played++;
    h.gf += f.scoreH; h.ga += f.scoreA;
    a.gf += f.scoreA; a.ga += f.scoreH;
    if (f.scoreH > f.scoreA) { h.won++; h.pts += 3; a.lost++; h.form.push('W'); a.form.push('L'); }
    else if (f.scoreH < f.scoreA) { a.won++; a.pts += 3; h.lost++; a.form.push('W'); h.form.push('L'); }
    else { h.drawn++; a.drawn++; h.pts++; a.pts++; h.form.push('D'); a.form.push('D'); }
  }
  const out = [...rows.values()].map((r) => ({ ...r, gd: r.gf - r.ga, form: r.form.slice(-5) }));
  out.sort((a, b) =>
    b.pts - a.pts
    || b.gd - a.gd
    || b.gf - a.gf
    || (NATIONS[b.nationId]?.rating ?? 0) - (NATIONS[a.nationId]?.rating ?? 0)
    || a.nationId.localeCompare(b.nationId));
  out.forEach((r, i) => { r.pos = i + 1; r.qualified = i < 2; });
  return out;
}

export function getNationalGroupTables(t) {
  return t.groupIds.map((group) => ({ group, rows: computeNationalGroupTable(t, group) }));
}

export function getNationalNextInfo(t) {
  if (!t || t.status !== 'active') return null;
  const nationId = t.nationId;
  let fixture = null;
  if (t.stage === 'group') {
    fixture = t.fixtures.find((f) => f.stage === 'group' && f.round === t.round && !f.played && (f.home === nationId || f.away === nationId)) ?? null;
  } else {
    fixture = t.fixtures.find((f) => f.stage === t.stage && !f.played && (f.home === nationId || f.away === nationId)) ?? null;
  }
  if (!fixture) return null;
  const isHome = fixture.home === nationId;
  const oppId = isHome ? fixture.away : fixture.home;
  const opp = NATIONS[oppId];
  const me = NATIONS[nationId];
  const stage = fixture.stage;
  return {
    fixture, stage, isHome, oppId, opp, me,
    roundLabel: stage === 'group' ? `Group ${t.userGroup} · Matchday ${fixture.round}` : stageTitle(stage),
    stageLabel: stageTitle(stage),
    edge: styleEdge(me.playstyle, opp.playstyle),
    label: isHome ? `${me.shortName} vs ${opp.shortName}` : `${opp.shortName} vs ${me.shortName}`,
    venue: nationalVenue(t),
  };
}

export function getNationalProgress(t) {
  if (!t) return '';
  if (t.status === 'done') return t.userFinish === 'champion' ? 'Champions' : `Out · ${nationalFinishLabel(t.userFinish)}`;
  if (t.stage === 'group') return `Group ${t.userGroup} · Matchday ${t.round} of 3`;
  return stageTitle(t.stage);
}

/** The user's fixtures in tournament order (group matches first, then knockouts). */
export function getNationalUserFixtures(t) {
  if (!t) return [];
  const nationId = t.nationId;
  return t.fixtures
    .filter((f) => f.home === nationId || f.away === nationId)
    .sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)
      || (a.stage === 'group' ? a.round - b.round : (a.slot ?? 0) - (b.slot ?? 0))
      || a.id.localeCompare(b.id));
}

/** Knockout rounds for the bracket view, including ties not drawn yet. */
export function getNationalBracket(t) {
  const find = (stage, slot) => t.fixtures.find((f) => f.stage === stage && f.slot === slot) ?? null;
  const rounds = [];
  if (t.kind === 'worldcup') {
    rounds.push({
      stage: 'qf', title: 'Quarter-finals',
      ties: [1, 2, 3, 4].map((slot) => ({ slot, fixture: find('qf', slot), empty: ['Group winner', 'Group runner-up'] })),
    });
  }
  rounds.push({
    stage: 'sf', title: 'Semi-finals',
    ties: [1, 2].map((slot) => ({
      slot, fixture: find('sf', slot),
      empty: t.kind === 'worldcup' ? [`Winner QF ${slot * 2 - 1}`, `Winner QF ${slot * 2}`] : ['Group winner', 'Group runner-up'],
    })),
  });
  rounds.push({
    stage: 'final', title: 'Final',
    ties: [{ slot: 1, fixture: find('final', 1), empty: ['Winner SF 1', 'Winner SF 2'] }],
  });
  return rounds;
}

export { getFixtureOutcome, winnerOf };

// ---------------------------------------------------------------------------
// Lineups, simulation and live match setup
// ---------------------------------------------------------------------------

const squadCache = new Map();
function nationSquad(nationId) {
  if (!squadCache.has(nationId)) squadCache.set(nationId, buildNationSquad(nationId));
  return squadCache.get(nationId);
}

/** The user's national lineup: the nation's squad with the career pro in it. */
export function getNationalLineup(state) {
  const pro = state.pro;
  const styleLv = getStyleLevel(state.development?.styleXP ?? 0);
  return buildLineup(nationSquad(state.nationId), {
    pro: { ...pro, isPro: true },
    proStyleBonus: styleLv.bonus,
  });
}

function opponentLineup(nationId) {
  return buildLineup(nationSquad(nationId));
}

export function getNationalMatchSetup(state) {
  const t = state?.national?.current;
  const info = getNationalNextInfo(t);
  if (!info) return null;
  return {
    info,
    tournament: t,
    userLineup: getNationalLineup(state),
    oppLineup: opponentLineup(info.oppId),
  };
}

function runShootout(seedKey) {
  const rng = mulberry32(hashSeed(seedKey));
  let home = 0;
  let away = 0;
  for (let i = 0; i < 5; i++) {
    if (rng() < 0.76) home++;
    if (rng() < 0.76) away++;
  }
  let guard = 0;
  while (home === away && guard++ < 40) {
    const hk = rng() < 0.72;
    const ak = rng() < 0.72;
    if (hk) home++;
    if (ak) away++;
  }
  if (home === away) home += 1;
  return { home, away };
}

function addScorers(map, goals) {
  for (const g of goals ?? []) {
    if (!g?.playerId) continue;
    const clubId = g.clubId ?? null;
    let s = map[g.playerId];
    if (!s) {
      s = { name: g.playerName ?? 'Unknown', clubId, goals: 0, assists: 0 };
      map[g.playerId] = s;
    }
    if (!s.clubId && clubId) s.clubId = clubId;
    s.goals += 1;
    if (g.assistId) {
      let a = map[g.assistId];
      if (!a) {
        a = { name: g.assistName ?? 'Unknown', clubId, goals: 0, assists: 0 };
        map[g.assistId] = a;
      }
      if (!a.clubId && clubId) a.clubId = clubId;
      a.assists += 1;
    }
  }
}

export function getNationalTopScorers(t, limit = 6) {
  const rows = Object.entries(t?.scorers ?? {}).map(([playerId, s]) => ({
    playerId, name: s.name ?? 'Unknown', clubId: s.clubId ?? null,
    goals: s.goals ?? 0, assists: s.assists ?? 0,
  }));
  rows.sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name));
  return rows.slice(0, limit);
}

/** Simulate the user's next national match (used by Sim Match and forfeits). */
export function simulateNationalMatch(state) {
  const t = state?.national?.current;
  const info = getNationalNextInfo(t);
  if (!info) return null;
  const userL = getNationalLineup(state);
  const oppL = opponentLineup(info.oppId);
  const salt = `nat-sim-${t.seed}-${t.id}-${info.fixture.id}`;
  const sim = simulateMatch({
    homeClub: info.me.id, awayClub: info.oppId,
    homeLineup: userL, awayLineup: oppL,
    homeCtx: { styleId: info.me.playstyle, familiarity: 74, seedSalt: salt },
    awayCtx: { styleId: info.opp.playstyle, familiarity: 74, seedSalt: salt },
  });
  const gf = clamp(Math.round(Number(sim.scoreH) || 0), 0, 20);
  const ga = clamp(Math.round(Number(sim.scoreA) || 0), 0, 20);
  const goalsFor = sim.goals.filter((g) => g.clubId === info.me.id).map((g) => ({ ...g, clubId: info.me.id }));
  const goalsAgainst = sim.goals.filter((g) => g.clubId === info.oppId).map((g) => ({ ...g, clubId: info.oppId }));
  const pg = goalsFor.filter((g) => g.playerId === 'pro').length;
  const pa = goalsFor.filter((g) => g.assistId === 'pro').length;
  const rng = mulberry32(hashSeed(`nat-pro-${salt}`));
  let rating = 6.2 + (gf - ga) * 0.11 + pg * 1.15 + pa * 0.62 + (rng() - 0.5) * 0.8;
  if (gf > ga) rating += 0.22;
  if (pg >= 2) rating = Math.max(rating, 8.3);
  if (pg >= 1 && gf > ga) rating = Math.max(rating, 7.6);
  rating = round1(clamp(rating, 5.1, 9.9));
  const motm = rating >= 8.1 || (gf > ga && rating >= 7.7 && rng() < 0.55);
  return {
    fixtureId: info.fixture.id,
    oppId: info.oppId,
    isHome: info.isHome,
    gf, ga, goalsFor, goalsAgainst,
    stats: {
      possession: [sim.stats.possession[0], sim.stats.possession[1]],
      shots: [...sim.stats.shots],
      shotsOnTarget: [...sim.stats.shotsOnTarget],
      passAccuracy: [...sim.stats.passAccuracy],
      corners: [...sim.stats.corners],
    },
    simulated: true,
    pro: { rating, goals: pg, assists: pa, motm, minutesPlayed: 70 },
  };
}

function simulateFixture(t, fixture, state) {
  const home = NATIONS[fixture.home];
  const away = NATIONS[fixture.away];
  const homeLineup = fixture.home === t.nationId ? getNationalLineup(state) : opponentLineup(fixture.home);
  const awayLineup = fixture.away === t.nationId ? getNationalLineup(state) : opponentLineup(fixture.away);
  const salt = `nat-${t.seed}-${t.id}-${fixture.id}`;
  return simulateMatch({
    homeClub: fixture.home, awayClub: fixture.away,
    homeLineup, awayLineup,
    homeCtx: { styleId: home.playstyle, familiarity: 74, seedSalt: salt },
    awayCtx: { styleId: away.playstyle, familiarity: 74, seedSalt: salt },
  });
}

function recordFixture(fixture, scoreH, scoreA) {
  fixture.played = true;
  fixture.scoreH = scoreH;
  fixture.scoreA = scoreA;
}

function playCpuFixture(state, t, fixture) {
  if (fixture.played) return fixture;
  const sim = simulateFixture(t, fixture, state);
  recordFixture(fixture, sim.scoreH, sim.scoreA);
  addScorers(t.scorers, sim.goals);
  if (fixture.stage !== 'group' && sim.scoreH === sim.scoreA) {
    const pens = runShootout(`nat-pens-${t.seed}-${t.id}-${fixture.id}`);
    fixture.penH = pens.home;
    fixture.penA = pens.away;
  }
  return fixture;
}

function createKnockouts(t) {
  if (t.kind === 'worldcup') {
    if (t.fixtures.some((f) => f.stage === 'qf')) return;
    const tb = Object.fromEntries(WC_GROUP_IDS.map((g) => [g, computeNationalGroupTable(t, g)]));
    const pairs = [
      [tb.A[0]?.nationId, tb.B[1]?.nationId],
      [tb.C[0]?.nationId, tb.D[1]?.nationId],
      [tb.B[0]?.nationId, tb.A[1]?.nationId],
      [tb.D[0]?.nationId, tb.C[1]?.nationId],
    ];
    pairs.forEach(([home, away], i) => {
      if (!home || !away) return;
      t.fixtures.push({
        id: `nat-qf-${i + 1}`, stage: 'qf', group: null, round: 1, slot: i + 1,
        home, away, played: false, scoreH: null, scoreA: null,
      });
    });
    return;
  }
  if (t.fixtures.some((f) => f.stage === 'sf')) return;
  const ta = computeNationalGroupTable(t, 'A');
  const tb = computeNationalGroupTable(t, 'B');
  const pairs = [[ta[0]?.nationId, tb[1]?.nationId], [tb[0]?.nationId, ta[1]?.nationId]];
  pairs.forEach(([home, away], i) => {
    if (!home || !away) return;
    t.fixtures.push({
      id: `nat-sf-${i + 1}`, stage: 'sf', group: null, round: 1, slot: i + 1,
      home, away, played: false, scoreH: null, scoreA: null,
    });
  });
}

function ensureNextStage(t, fromStage, toStage) {
  if (t.fixtures.some((f) => f.stage === toStage)) return;
  const prev = t.fixtures.filter((f) => f.stage === fromStage).sort((a, b) => a.slot - b.slot);
  if (!prev.length) return;
  const next = [];
  for (let i = 0; i + 1 < prev.length; i += 2) {
    const home = winnerOf(prev[i]);
    const away = winnerOf(prev[i + 1]);
    if (!home || !away) return;
    next.push({
      id: `nat-${toStage}-${i / 2 + 1}`, stage: toStage, group: null, round: 1, slot: i / 2 + 1,
      home, away, played: false, scoreH: null, scoreA: null,
    });
  }
  t.fixtures.push(...next);
}

function simulateRestOfTournament(state, t) {
  const stages = t.kind === 'worldcup' ? ['qf', 'sf', 'final'] : ['sf', 'final'];
  for (const stage of stages) {
    if (!t.fixtures.some((f) => f.stage === stage)) continue;
    for (const fx of t.fixtures.filter((f) => f.stage === stage && !f.played)) playCpuFixture(state, t, fx);
    if (stage === 'qf') ensureNextStage(t, 'qf', 'sf');
    else if (stage === 'sf') ensureNextStage(t, 'sf', 'final');
  }
  const final = t.fixtures.find((f) => f.stage === 'final');
  if (final?.played) t.champion = winnerOf(final);
}

// ---------------------------------------------------------------------------
// Match review and progression
// ---------------------------------------------------------------------------

function nationalHeadline({ t, me, opp, gf, ga, outcome, stage, finish, pens, group }) {
  const score = `${gf}-${ga}`;
  const penTxt = pens ? ` (${pens.gf}-${pens.ga} on penalties)` : '';
  // Exit lines put the opponent first, so the shootout score follows that order.
  const penTxtExit = pens ? ` (${pens.ga}-${pens.gf} on penalties)` : '';
  if (finish === 'champion') {
    return {
      tag: `${t.shortName} champions`,
      title: `${me.name} win the ${t.name}!`,
      body: `${me.shortName} beat ${opp.shortName} ${score}${penTxt} in the final and lift the trophy. ${me.nickname} will be singing about this night for years.`,
    };
  }
  if (finish === 'runner-up') {
    return {
      tag: 'Final',
      title: `${me.shortName} ${score} ${opp.shortName}${penTxt}: heartbreak in the final`,
      body: `${opp.name} take the trophy, but ${me.shortName} went all the way to the last match. A run to be proud of.`,
    };
  }
  if (stage === 'final') {
    return {
      tag: 'Final',
      title: `${me.shortName} reach the ${t.name} final`,
      body: `${me.shortName} beat ${opp.shortName} ${score}${penTxt} to reach the final.`,
    };
  }
  if (finish === 'sf') {
    return {
      tag: 'Semi-final exit',
      title: `${opp.shortName} ${ga}-${gf} ${me.shortName}${penTxtExit}: so close to the final`,
      body: `A brave ${t.name} run ends in the semi-finals. ${opp.name} move on; ${me.shortName} go home with their heads high.`,
    };
  }
  if (stage === 'sf') {
    return {
      tag: 'Semi-final',
      title: `${me.shortName} ${score} ${opp.shortName}${penTxt}: into the final!`,
      body: `${me.shortName} win a semi-final to remember and move one match from the trophy. ${opp.shortName} are out.`,
    };
  }
  if (finish === 'qf') {
    return {
      tag: 'Quarter-final exit',
      title: `${opp.shortName} ${ga}-${gf} ${me.shortName}${penTxtExit}: the run ends here`,
      body: `${me.shortName} fall in the quarter-finals after a ${t.name} run to remember. ${opp.name} advance to the last four.`,
    };
  }
  if (stage === 'qf') {
    return {
      tag: 'Quarter-final',
      title: `${me.shortName} ${score} ${opp.shortName}${penTxt}: into the semi-finals!`,
      body: `${me.shortName} come through a quarter-final against ${opp.shortName} and move two matches from the trophy.`,
    };
  }
  if (finish === 'group') {
    return {
      tag: 'Group stage exit',
      title: `${t.shortName} over for ${me.shortName}`,
      body: `${me.shortName} finish outside the top two in Group ${group} and bow out at the group stage.`,
    };
  }
  if (outcome === 'W') {
    return {
      tag: `Group ${group} win`,
      title: `${me.shortName} ${score} ${opp.shortName}: three points in the group`,
      body: `${gf >= 3 ? 'A statement win' : 'A solid win'} for ${me.shortName} in Group ${group}. Next up: the race for the top two places.`,
    };
  }
  if (outcome === 'D') {
    return {
      tag: `Group ${group} draw`,
      title: `${me.shortName} ${score} ${opp.shortName}: honours even in Group ${group}`,
      body: `A point each in Group ${group}. Both teams are still alive with matches to come.`,
    };
  }
  return {
    tag: `Group ${group} defeat`,
    title: `${opp.shortName} ${ga}-${gf} ${me.shortName}: a setback in Group ${group}`,
    body: `${me.shortName} lose in Group ${group}. The response must come in the next match.`,
  };
}

export function summarizeNationalTournament(t) {
  if (!t) return null;
  return {
    id: t.id, kind: t.kind, name: t.name, shortName: t.shortName, year: t.year, season: t.season,
    nationId: t.nationId,
    finish: t.userFinish,
    championId: t.champion,
    championName: t.champion ? NATIONS[t.champion]?.name ?? null : null,
    record: { ...t.record },
    proStats: { ...t.proStats },
    topScorer: getNationalTopScorers(t, 1)[0] ?? null,
  };
}

export function finalizeNationalRound(state, result) {
  const t = state?.national?.current;
  if (!t || t.status !== 'active' || !result) return null;
  const info = getNationalNextInfo(t);
  if (!info) return null;
  // Only the user's next fixture can be finalized.
  const fixture = info.fixture;
  if (result.fixtureId !== fixture.id || fixture.played) return null;

  const nationId = t.nationId;
  const isHome = fixture.home === nationId;
  const oppId = isHome ? fixture.away : fixture.home;
  const me = NATIONS[nationId];
  const opp = NATIONS[oppId];
  const stage = fixture.stage;
  const round = fixture.round;
  const stageLabel = stageTitle(stage);
  const roundLabel = stage === 'group' ? `Group ${t.userGroup} · Matchday ${round}` : stageLabel;
  const gf = clamp(Math.round(Number(result.gf) || 0), 0, 20);
  const ga = clamp(Math.round(Number(result.ga) || 0), 0, 20);

  // 1. Record the user's result.
  if (isHome) recordFixture(fixture, gf, ga);
  else recordFixture(fixture, ga, gf);
  addScorers(t.scorers, [...(result.goalsFor ?? []), ...(result.goalsAgainst ?? [])]);

  // 2. Knockout draws are settled on penalties.
  let pens = null;
  if (stage !== 'group' && gf === ga) {
    if (result.pens && Number.isFinite(result.pens.gf) && Number.isFinite(result.pens.ga) && result.pens.gf !== result.pens.ga) {
      pens = { gf: result.pens.gf, ga: result.pens.ga };
    } else {
      const so = runShootout(`nat-pens-${t.seed}-${t.id}-${fixture.id}-${result.simulated ? 'sim' : 'live'}`);
      pens = isHome ? { gf: so.home, ga: so.away } : { gf: so.away, ga: so.home };
    }
    fixture.penH = isHome ? pens.gf : pens.ga;
    fixture.penA = isHome ? pens.ga : pens.gf;
  }
  const outcome = gf > ga ? 'W' : gf < ga ? 'L' : (stage === 'group' ? 'D' : (pens.gf > pens.ga ? 'W' : 'L'));

  // 3. The pro's match and tournament record.
  const proGoals = Math.max(0, Math.round(Number(result.pro?.goals) || 0));
  const proAssists = Math.max(0, Math.round(Number(result.pro?.assists) || 0));
  const rating = round1(clamp(Number(result.pro?.rating) || 6.5, 4.5, 10));
  const motm = !!result.pro?.motm;
  t.proStats.apps += 1;
  t.proStats.goals += proGoals;
  t.proStats.assists += proAssists;
  t.proStats.ratingSum += rating;
  if (motm) t.proStats.motm += 1;
  state.national.caps = (state.national.caps ?? 0) + 1;
  state.national.goals = (state.national.goals ?? 0) + proGoals;
  state.national.assists = (state.national.assists ?? 0) + proAssists;
  if (motm) state.national.motm = (state.national.motm ?? 0) + 1;

  // 4. Rewards: reputation, fan love and condition.
  const beforeRep = state.ratings.reputation;
  const beforeFans = state.ratings.fans;
  const beforeCond = state.ratings.condition;
  const win = outcome === 'W';
  const repDelta = (win ? 8 : outcome === 'D' ? 2 : 0) + proGoals * 8 + proAssists * 4 + (rating >= 8 ? 6 : 0);
  const fansDelta = (win ? 10 : outcome === 'D' ? 3 : -1) + proGoals * 6 + (rating >= 7.8 ? 6 : 0);
  const condDelta = (win ? 2 : 0) - 6;
  state.ratings.reputation = clamp(state.ratings.reputation + repDelta, 0, FAME_MAX);
  state.ratings.fans = clamp(state.ratings.fans + fansDelta, 0, FAME_MAX);
  state.ratings.condition = clamp(state.ratings.condition + condDelta, 35, 100);

  // 5. Record and simulate the rest of the matchday / round.
  t.record.played += 1;
  t.record.gf += gf;
  t.record.ga += ga;
  if (outcome === 'W') t.record.won += 1;
  else if (outcome === 'D') t.record.drawn += 1;
  else t.record.lost += 1;

  if (stage === 'group') {
    for (const fx of t.fixtures.filter((f) => f.stage === 'group' && f.round === round && !f.played)) {
      playCpuFixture(state, t, fx);
    }
  } else {
    for (const fx of t.fixtures.filter((f) => f.stage === stage && !f.played)) playCpuFixture(state, t, fx);
  }

  // 6. Advance the tournament.
  let finish = null;
  if (stage === 'group') {
    if (round >= 3) {
      createKnockouts(t);
      const meRow = computeNationalGroupTable(t, t.userGroup).find((r) => r.nationId === nationId);
      if (meRow?.qualified) t.stage = t.kind === 'worldcup' ? 'qf' : 'sf';
      else finish = 'group';
    } else {
      t.round = round + 1;
    }
  } else {
    if (stage === 'qf') ensureNextStage(t, 'qf', 'sf');
    else if (stage === 'sf') ensureNextStage(t, 'sf', 'final');
    if (stage === 'final') {
      t.champion = winnerOf(fixture);
      finish = t.champion === nationId ? 'champion' : 'runner-up';
    } else if (winnerOf(fixture) === nationId) {
      t.stage = stage === 'qf' ? 'sf' : 'final';
    } else {
      finish = stage;
    }
  }

  if (finish) {
    if (stage !== 'final') simulateRestOfTournament(state, t);
    t.stage = 'done';
    t.status = 'done';
    t.userFinish = finish;
  }

  // 7. Headline, news and review.
  const headline = nationalHeadline({ t, me, opp, gf, ga, outcome, stage, finish, pens, group: t.userGroup });
  const newsEntry = {
    type: outcome === 'W' ? 'win' : outcome === 'L' ? 'loss' : stage === 'group' ? 'draw' : 'win',
    tag: headline.tag, title: headline.title, text: headline.body,
  };
  pushNews(t, newsEntry);
  addCareerNews(state, newsEntry);
  if (finish === 'champion') {
    const entry = {
      type: 'milestone', tag: 'Champions',
      title: `${me.name} win the ${t.name}`,
      text: `${me.shortName} beat ${NATIONS[oppId].shortName} in the ${t.name} ${t.year} final. ${state.pro.name} finishes with ${t.proStats.goals} goal${t.proStats.goals === 1 ? '' : 's'} in ${t.proStats.apps} match${t.proStats.apps === 1 ? '' : 'es'}.`,
    };
    pushNews(t, entry);
    addCareerNews(state, entry);
  } else if (finish) {
    const winner = NATIONS[t.champion];
    const entry = {
      type: 'season', tag: 'Tournament complete',
      title: winner ? `${winner.name} win the ${t.name} ${t.year}` : `${t.name} ${t.year} is over`,
      text: `${me.shortName} ${nationalFinishSentence(t, finish)}. ${state.pro.name} made ${t.proStats.apps} appearance${t.proStats.apps === 1 ? '' : 's'} and scored ${t.proStats.goals}.`,
    };
    pushNews(t, entry);
    addCareerNews(state, entry);
  }

  const nextInfo = t.status === 'active' ? getNationalNextInfo(t) : null;
  return {
    simulated: !!result.simulated,
    tournamentId: t.id, kind: t.kind, name: t.name, shortName: t.shortName, year: t.year,
    stage, stageLabel, roundLabel,
    fixtureId: fixture.id,
    nationId, oppId, oppName: opp.name, oppShort: opp.shortName, oppCode: opp.code,
    isHome, gf, ga, outcome,
    pens,
    goalsFor: result.goalsFor ?? [],
    goalsAgainst: result.goalsAgainst ?? [],
    stats: result.stats ?? {
      possession: [50, 50], shots: [0, 0], shotsOnTarget: [0, 0], passAccuracy: [50, 50], corners: [0, 0],
    },
    headline,
    pro: {
      rating, goals: proGoals, assists: proAssists, motm,
      minutes: result.pro?.minutesPlayed ?? (result.simulated ? 70 : 90),
    },
    deltas: {
      reputation: round1(state.ratings.reputation - beforeRep),
      fans: round1(state.ratings.fans - beforeFans),
      condition: round1(state.ratings.condition - beforeCond),
    },
    caps: state.national.caps,
    finish,
    championId: t.champion,
    championName: t.champion ? NATIONS[t.champion]?.name ?? null : null,
    nextFixture: nextInfo ? {
      stage: nextInfo.stage, roundLabel: nextInfo.roundLabel, oppId: nextInfo.oppId,
      oppName: nextInfo.opp.name, oppShort: nextInfo.opp.shortName, label: nextInfo.label,
    } : null,
    groupTable: computeNationalGroupTable(t, t.userGroup),
    record: { ...t.record },
    proTournament: {
      ...t.proStats,
      avg: t.proStats.apps ? round1(t.proStats.ratingSum / t.proStats.apps) : 0,
    },
  };
}
