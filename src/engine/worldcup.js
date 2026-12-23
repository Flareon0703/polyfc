// World Cup mode: 16 nations, a seeded four-group draw, a knockout bracket
// (quarter-finals, semi-finals, final) and attribute points (AP) for squad
// upgrades. The user's nation can play live or be simulated.

import { NATIONS, NATION_ORDER } from '../data/nations.js';
import { styleEdge } from '../data/playstyles.js';
import { computeOvr, clamp as clampAttr, ATTRIBUTE_KEYS, ATTRIBUTE_LABELS } from '../data/players.js';
import { NATIONAL_PLAYERS } from '../data/national-players.js';
import { buildLineup } from './lineup.js';
import { simulateMatch } from './league.js';
import { mulberry32, hashSeed, shuffle, clamp, uid } from './rng.js';

export const WC_GROUP_IDS = ['A', 'B', 'C', 'D'];
export const WC_ROLE_ORDER = ['GK', 'DEF', 'MID', 'FWD'];
export const WC_START_AP = 3;

// Single source for the attribute point (AP) rules. The UI chips, the help
// text and the README all describe this table.
export const WC_AP_RULES = { start: WC_START_AP, match: 2, win: 2, draw: 1, goals: 1, goalsFor: 2, finalWin: 5 };
export const WC_AP_TIPS = [
  `+${WC_AP_RULES.match} every match`,
  `+${WC_AP_RULES.win} win`,
  `+${WC_AP_RULES.draw} draw`,
  `+${WC_AP_RULES.goals} for ${WC_AP_RULES.goalsFor}+ goals`,
  `+${WC_AP_RULES.finalWin} final win`,
];

export function worldCupApRuleText() {
  return `+${WC_AP_RULES.match} for every match, +${WC_AP_RULES.win} for a win, +${WC_AP_RULES.draw} for a draw, `
    + `+${WC_AP_RULES.goals} when you score ${WC_AP_RULES.goalsFor} or more goals, and +${WC_AP_RULES.finalWin} for winning the final.`;
}

const ROLE_OFFSETS = {
  GK: { pace: -15, shooting: -30, passing: -8, dribbling: -14, defending: 7, physical: 2 },
  DEF: { pace: -2, shooting: -15, passing: -4, dribbling: -8, defending: 9, physical: 5 },
  MID: { pace: 0, shooting: -2, passing: 7, dribbling: 4, defending: -3, physical: -2 },
  FWD: { pace: 5, shooting: 8, passing: -4, dribbling: 5, defending: -17, physical: 0 },
};
const ROLE_COUNTS = { GK: 2, DEF: 3, MID: 3, FWD: 2 };
const ROLE_TARGETS = { GK: [0, -5], DEF: [1, -2, -5], MID: [1, -1, -4], FWD: [2, -1] };
const NUMBER_POOLS = {
  GK: [1, 12], DEF: [2, 3, 4, 5, 13], MID: [6, 8, 10, 14, 15], FWD: [7, 9, 11, 17, 19],
};

const STAGE_ORDER = ['group', 'qf', 'sf', 'final'];
const STAGE_TITLES = { group: 'Group stage', qf: 'Quarter-final', sf: 'Semi-final', final: 'Final' };
const FINISH_LABELS = {
  champion: 'World Champions', 'runner-up': 'Runners-up', sf: 'Semi-finals', qf: 'Quarter-finals', group: 'Group stage',
};

export function stageTitle(stage) {
  return STAGE_TITLES[stage] ?? 'World Cup';
}

export function worldCupFinishLabel(finish) {
  return FINISH_LABELS[finish] ?? 'Group stage';
}

const FINISH_SENTENCES = {
  champion: 'finished as world champions',
  'runner-up': 'finished as runners-up',
  sf: 'were knocked out in the semi-finals',
  qf: 'were knocked out in the quarter-finals',
  group: 'went out in the group stage',
};

/** Sentence part for a nation that is out (or champion): "Japan went out in the group stage." */
export function worldCupFinishSentence(finish) {
  return FINISH_SENTENCES[finish] ?? FINISH_SENTENCES.group;
}

function stageIndex(stage) {
  const i = STAGE_ORDER.indexOf(stage);
  return i < 0 ? 0 : i;
}

function addNews(state, entry) {
  state.news.unshift({
    id: uid('wc'),
    stage: state.stage,
    round: state.round,
    ...entry,
  });
  if (state.news.length > 36) state.news.length = 36;
}

// ---------------------------------------------------------------------------
// National squads (deterministic per nation, independent of the save)
// ---------------------------------------------------------------------------

function pickNationName(nation, rng, used) {
  const first = nation.names.first;
  const last = nation.names.last;
  for (let attempt = 0; attempt < 80; attempt++) {
    const full = `${first[Math.floor(rng() * first.length)]} ${last[Math.floor(rng() * last.length)]}`;
    if (!used.has(full)) {
      used.add(full);
      return full;
    }
  }
  const full = `${first[Math.floor(rng() * first.length)]} ${last[Math.floor(rng() * last.length)]} ${used.size + 1}`;
  used.add(full);
  return full;
}

function makeNationPlayer(nation, role, index, target, number, rng, used) {
  const offsets = ROLE_OFFSETS[role];
  const attrs = {};
  for (const key of ATTRIBUTE_KEYS) {
    attrs[key] = Math.round(clamp(target + offsets[key] + (rng() * 6 - 3), 30, 95));
  }
  const pos = role === 'MID' ? 'CM' : role === 'FWD' ? (number % 2 === 0 ? 'W' : 'ST') : role;
  return {
    id: `wc-${nation.id}-${role.toLowerCase()}-${index}`,
    name: pickNationName(nation, rng, used),
    number,
    role,
    pos,
    attrs,
    ovr: computeOvr(attrs, role),
    isMarquee: false,
    isPro: false,
    nationId: nation.id,
  };
}

// Real national-team players keep the squad shape: the role targets give each
// player a rating near the nation's rating, with a stable small jitter per player.
function makeRealNationPlayer(nation, entry, index, roleIndex) {
  const [name, role, number] = entry;
  const target = nation.rating + (ROLE_TARGETS[role]?.[roleIndex] ?? 0);
  const offsets = ROLE_OFFSETS[role];
  const rng = mulberry32(hashSeed(`polyfc-nation-player-${nation.id}-${index}`));
  const attrs = {};
  for (const key of ATTRIBUTE_KEYS) {
    attrs[key] = Math.round(clamp(target + offsets[key] + (rng() * 6 - 3), 30, 95));
  }
  const pos = role === 'MID' ? 'CM' : role === 'FWD' ? (number % 2 === 0 ? 'W' : 'ST') : role;
  return {
    id: `nat-${nation.id}-${index}`,
    name,
    number,
    role,
    pos,
    attrs,
    ovr: computeOvr(attrs, role),
    isMarquee: false,
    isPro: false,
    nationId: nation.id,
  };
}

/** Build the 10-player World Cup squad for a nation (real squad, generated fallback). */
export function buildNationSquad(nationId) {
  const nation = NATIONS[nationId];
  if (!nation) return [];
  const roster = NATIONAL_PLAYERS[nationId];
  let squad;

  if (Array.isArray(roster) && roster.length) {
    const roleIndex = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    squad = roster.map((entry, i) => {
      const role = entry[1];
      const idx = roleIndex[role] ?? 0;
      roleIndex[role] = idx + 1;
      return makeRealNationPlayer(nation, entry, i, idx);
    });
  } else {
    // Nations without real squad data get a generated squad.
    const rng = mulberry32(hashSeed(`polyfc-nation-squad-${nationId}`));
    const usedNames = new Set();
    const usedNumbers = new Set();
    squad = [];
    for (const role of WC_ROLE_ORDER) {
      const need = ROLE_COUNTS[role];
      for (let i = 0; i < need; i++) {
        const number = NUMBER_POOLS[role].find((n) => !usedNumbers.has(n)) ?? (20 + squad.length);
        usedNumbers.add(number);
        squad.push(makeNationPlayer(nation, role, i, nation.rating + ROLE_TARGETS[role][i], number, rng, usedNames));
      }
    }
  }

  squad.sort((a, b) => WC_ROLE_ORDER.indexOf(a.role) - WC_ROLE_ORDER.indexOf(b.role) || b.ovr - a.ovr || a.id.localeCompare(b.id));

  // The best-rated player is the squad star. Attackers win ties.
  let star = squad[0] ?? null;
  for (const p of squad) {
    const roleDiff = WC_ROLE_ORDER.indexOf(p.role) - WC_ROLE_ORDER.indexOf(star.role);
    if (p.ovr > star.ovr || (p.ovr === star.ovr && (roleDiff > 0 || (roleDiff === 0 && p.id.localeCompare(star.id) < 0)))) star = p;
  }
  if (star) star.isMarquee = true;
  return squad;
}

// ---------------------------------------------------------------------------
// Draw and fixtures
// ---------------------------------------------------------------------------

export function drawGroups(seed) {
  const rng = mulberry32(hashSeed(`wc-draw-${seed}`));
  const pots = [0, 1, 2, 3].map((p) => NATION_ORDER.slice(p * 4, p * 4 + 4));
  const groups = { A: [], B: [], C: [], D: [] };
  pots.forEach((pot) => {
    const shuffled = shuffle(pot, rng);
    WC_GROUP_IDS.forEach((g, i) => groups[g].push(shuffled[i]));
  });
  return groups;
}

function createGroupFixtures(groups) {
  const fixtures = [];
  for (const g of WC_GROUP_IDS) {
    const t = groups[g];
    const rounds = [
      [[t[0], t[1]], [t[2], t[3]]],
      [[t[0], t[2]], [t[3], t[1]]],
      [[t[3], t[0]], [t[1], t[2]]],
    ];
    rounds.forEach((pairs, ri) => {
      pairs.forEach(([home, away], mi) => {
        fixtures.push({
          id: `wc-g${g}-r${ri + 1}-m${mi + 1}`,
          stage: 'group', group: g, round: ri + 1, slot: 0,
          home, away, played: false, scoreH: null, scoreA: null,
        });
      });
    });
  }
  return fixtures;
}

export function createWorldCupState({ nationId, seed = 1, difficultyId = 'pro' } = {}) {
  const nation = NATIONS[nationId];
  if (!nation) return null;
  const groups = drawGroups(seed);
  const userGroup = WC_GROUP_IDS.find((g) => groups[g].includes(nationId));
  const squad = buildNationSquad(nationId);
  const state = {
    nationId,
    seed,
    difficultyId,
    groups,
    userGroup,
    fixtures: createGroupFixtures(groups),
    squad,
    stage: 'group',
    round: 1,
    ap: WC_START_AP,
    apEarned: 0,
    apVersion: 2,
    scorers: {},
    record: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 },
    status: 'active',
    champion: null,
    userFinish: null,
    news: [],
  };
  const rivals = groups[userGroup].filter((id) => id !== nationId).map((id) => NATIONS[id].name);
  addNews(state, {
    type: 'story', tag: `Group ${userGroup} draw`,
    title: `${nation.name} drawn in Group ${userGroup}`,
    text: `${nation.name} will face ${rivals.join(', ')} in Group ${userGroup}. The top two teams in each group reach the quarter-finals.`,
  });
  addNews(state, {
    type: 'milestone', tag: 'World Cup',
    title: '16 nations. One trophy.',
    text: `${nation.coach} has named a 10-player squad led by ${nation.nickname}. Every match earns attribute points (AP). You start with ${WC_START_AP} AP — spend them on your squad before kick-off.`,
  });
  return state;
}

// ---------------------------------------------------------------------------
// Tables, fixtures and bracket helpers
// ---------------------------------------------------------------------------

export function computeGroupTable(state, group) {
  const ids = state.groups[group] ?? [];
  const rows = new Map(ids.map((id) => [id, {
    nationId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [],
  }]));
  const played = state.fixtures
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

export function getWorldCupGroupTables(state) {
  return WC_GROUP_IDS.map((group) => ({ group, rows: computeGroupTable(state, group) }));
}

export function winnerOf(fixture) {
  if (!fixture || !fixture.played) return null;
  if (fixture.scoreH > fixture.scoreA) return fixture.home;
  if (fixture.scoreA > fixture.scoreH) return fixture.away;
  if (fixture.penH != null && fixture.penA != null) {
    if (fixture.penH > fixture.penA) return fixture.home;
    if (fixture.penA > fixture.penH) return fixture.away;
  }
  return null;
}

/** Result (W/D/L) for one nation in a played fixture, including shootouts. */
export function getFixtureOutcome(fixture, nationId) {
  if (!fixture?.played) return null;
  const isHome = fixture.home === nationId;
  const gf = isHome ? fixture.scoreH : fixture.scoreA;
  const ga = isHome ? fixture.scoreA : fixture.scoreH;
  if (gf > ga) return 'W';
  if (gf < ga) return 'L';
  if (fixture.stage === 'group') return 'D';
  const w = winnerOf(fixture);
  if (!w) return 'D';
  return w === nationId ? 'W' : 'L';
}

export function getWorldCupNextInfo(state) {
  if (!state || state.status !== 'active') return null;
  const nationId = state.nationId;
  let fixture = null;
  if (state.stage === 'group') {
    fixture = state.fixtures.find((f) => f.stage === 'group' && f.round === state.round && !f.played && (f.home === nationId || f.away === nationId)) ?? null;
  } else {
    fixture = state.fixtures.find((f) => f.stage === state.stage && !f.played && (f.home === nationId || f.away === nationId)) ?? null;
  }
  if (!fixture) return null;
  const isHome = fixture.home === nationId;
  const oppId = isHome ? fixture.away : fixture.home;
  const opp = NATIONS[oppId];
  const me = NATIONS[nationId];
  const stage = fixture.stage;
  const roundLabel = stage === 'group' ? `Group ${state.userGroup} · Matchday ${fixture.round}` : stageTitle(stage);
  return {
    fixture, stage, roundLabel, stageLabel: stageTitle(stage), isHome, oppId, opp, me,
    edge: styleEdge(me.playstyle, opp.playstyle),
    label: isHome ? `${me.shortName} vs ${opp.shortName}` : `${opp.shortName} vs ${me.shortName}`,
  };
}

export function getWorldCupProgress(state) {
  if (!state) return '';
  if (state.status === 'done') {
    return state.userFinish === 'champion' ? 'World Champions' : `Out · ${worldCupFinishLabel(state.userFinish)}`;
  }
  if (state.stage === 'group') return `Group ${state.userGroup} · Matchday ${state.round} of 3`;
  return stageTitle(state.stage);
}

/** The user's fixtures in tournament order (group matches first, then knockouts). */
export function getUserFixtures(state) {
  if (!state) return [];
  const nationId = state.nationId;
  return state.fixtures
    .filter((f) => f.home === nationId || f.away === nationId)
    .sort((a, b) => stageIndex(a.stage) - stageIndex(b.stage)
      || (a.stage === 'group' ? a.round - b.round : (a.slot ?? 0) - (b.slot ?? 0))
      || a.id.localeCompare(b.id));
}

/** Knockout slots for the bracket view, including empty slots not drawn yet. */
export function getWorldCupBracket(state) {
  const find = (stage, slot) => state.fixtures.find((f) => f.stage === stage && f.slot === slot) ?? null;
  return {
    qf: [1, 2, 3, 4].map((slot) => ({ slot, fixture: find('qf', slot), empty: [`Winner group`, `Runner-up group`] })),
    sf: [1, 2].map((slot) => ({ slot, fixture: find('sf', slot), empty: [`Winner QF ${slot * 2 - 1}`, `Winner QF ${slot * 2}`] })),
    final: [{ slot: 1, fixture: find('final', 1), empty: ['Winner SF 1', 'Winner SF 2'] }],
  };
}

// ---------------------------------------------------------------------------
// Lineups, simulation and live match setup
// ---------------------------------------------------------------------------

export function getWorldCupStarters(state) {
  return buildLineup(state?.squad ?? []);
}

export function getSquadOvr(state) {
  const lineup = getWorldCupStarters(state);
  if (!lineup.length) return 0;
  return Math.round(lineup.reduce((sum, p) => sum + p.ovr, 0) / lineup.length);
}

export function getWorldCupMatchSetup(state) {
  const info = getWorldCupNextInfo(state);
  if (!info) return null;
  const userLineup = buildLineup(state.squad);
  const oppLineup = buildLineup(buildNationSquad(info.oppId));
  return { info, userLineup, oppLineup };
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

export function getWorldCupTopScorers(state, limit = 6) {
  const rows = Object.entries(state.scorers ?? {}).map(([playerId, s]) => ({
    playerId, name: s.name ?? 'Unknown', clubId: s.clubId ?? null,
    goals: s.goals ?? 0, assists: s.assists ?? 0,
  }));
  rows.sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name));
  return rows.slice(0, limit);
}

/** Simulate the user's next World Cup match (used by Sim Match and forfeits). */
export function simulateWorldCupMatch(state) {
  const setup = getWorldCupMatchSetup(state);
  if (!setup) return null;
  const { info, userLineup, oppLineup } = setup;
  const salt = `wc-${state.seed}-${info.fixture.id}`;
  const sim = simulateMatch({
    homeClub: info.me.id, awayClub: info.oppId,
    homeLineup: userLineup, awayLineup: oppLineup,
    homeCtx: { styleId: info.me.playstyle, familiarity: 74, seedSalt: salt },
    awayCtx: { styleId: info.opp.playstyle, familiarity: 74, seedSalt: salt },
  });
  const goalsFor = sim.goals.filter((g) => g.clubId === info.me.id);
  const goalsAgainst = sim.goals.filter((g) => g.clubId === info.oppId);
  return {
    fixtureId: info.fixture.id,
    oppId: info.oppId,
    isHome: info.isHome,
    gf: sim.scoreH,
    ga: sim.scoreA,
    goalsFor,
    goalsAgainst,
    stats: {
      possession: [...sim.stats.possession],
      shots: [...sim.stats.shots],
      shotsOnTarget: [...sim.stats.shotsOnTarget],
      passAccuracy: [...sim.stats.passAccuracy],
      corners: [...sim.stats.corners],
    },
    simulated: true,
  };
}

/** Simulate any World Cup fixture (CPU vs CPU, or the user's squad if involved). */
function simulateWcFixture(state, fixture) {
  const home = NATIONS[fixture.home];
  const away = NATIONS[fixture.away];
  const homeLineup = buildLineup(fixture.home === state.nationId ? state.squad : buildNationSquad(fixture.home));
  const awayLineup = buildLineup(fixture.away === state.nationId ? state.squad : buildNationSquad(fixture.away));
  const salt = `wc-${state.seed}-${fixture.id}`;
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

function playCpuFixture(state, fixture) {
  if (fixture.played) return fixture;
  const sim = simulateWcFixture(state, fixture);
  recordFixture(fixture, sim.scoreH, sim.scoreA);
  addScorers(state.scorers, sim.goals);
  if (fixture.stage !== 'group' && sim.scoreH === sim.scoreA) {
    const pens = runShootout(`wc-pens-${state.seed}-${fixture.id}`);
    fixture.penH = pens.home;
    fixture.penA = pens.away;
  }
  return fixture;
}

function createQuarterFinals(state) {
  if (state.fixtures.some((f) => f.stage === 'qf')) return;
  const t = Object.fromEntries(WC_GROUP_IDS.map((g) => [g, computeGroupTable(state, g)]));
  const pairs = [
    [t.A[0]?.nationId, t.B[1]?.nationId],
    [t.C[0]?.nationId, t.D[1]?.nationId],
    [t.B[0]?.nationId, t.A[1]?.nationId],
    [t.D[0]?.nationId, t.C[1]?.nationId],
  ];
  pairs.forEach(([home, away], i) => {
    if (!home || !away) return;
    state.fixtures.push({
      id: `wc-qf-${i + 1}`, stage: 'qf', group: null, round: 1, slot: i + 1,
      home, away, played: false, scoreH: null, scoreA: null,
    });
  });
}

function ensureNextStage(state, fromStage, toStage) {
  if (state.fixtures.some((f) => f.stage === toStage)) return;
  const prev = state.fixtures.filter((f) => f.stage === fromStage).sort((a, b) => a.slot - b.slot);
  if (!prev.length) return;
  const next = [];
  for (let i = 0; i + 1 < prev.length; i += 2) {
    const home = winnerOf(prev[i]);
    const away = winnerOf(prev[i + 1]);
    if (!home || !away) return;
    next.push({
      id: `wc-${toStage}-${i / 2 + 1}`, stage: toStage, group: null, round: 1, slot: i / 2 + 1,
      home, away, played: false, scoreH: null, scoreA: null,
    });
  }
  state.fixtures.push(...next);
}

function simulateRestOfTournament(state) {
  for (const stage of ['qf', 'sf', 'final']) {
    if (!state.fixtures.some((f) => f.stage === stage)) continue;
    for (const fx of state.fixtures.filter((f) => f.stage === stage && !f.played)) playCpuFixture(state, fx);
    if (stage === 'qf') ensureNextStage(state, 'qf', 'sf');
    else if (stage === 'sf') ensureNextStage(state, 'sf', 'final');
  }
  const final = state.fixtures.find((f) => f.stage === 'final');
  if (final?.played) state.champion = winnerOf(final);
}

// ---------------------------------------------------------------------------
// Match review and progression
// ---------------------------------------------------------------------------

function wcHeadline({ me, opp, gf, ga, outcome, stage, finish, pens, group }) {
  const score = `${gf}-${ga}`;
  const penTxt = pens ? ` (${pens.gf}-${pens.ga} on penalties)` : '';
  // Exit lines put the opponent first, so the shootout score follows that order.
  const penTxtExit = pens ? ` (${pens.ga}-${pens.gf} on penalties)` : '';
  if (finish === 'champion') {
    return {
      tag: 'World Champions',
      title: `${me.name} win the World Cup!`,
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
      title: `${me.shortName} reach the World Cup final`,
      body: `${me.shortName} beat ${opp.shortName} ${score}${penTxt} to reach the final.`,
    };
  }
  if (finish === 'sf') {
    return {
      tag: 'Semi-final exit',
      title: `${opp.shortName} ${ga}-${gf} ${me.shortName}${penTxtExit}: so close to the final`,
      body: `A brave World Cup run ends in the semi-finals. ${opp.name} move on; ${me.shortName} go home with their heads high.`,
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
      body: `${me.shortName} fall in the quarter-finals after a World Cup run to remember. ${opp.name} advance to the last four.`,
    };
  }
  if (stage === 'qf') {
    return {
      tag: 'Quarter-final',
      title: `${me.shortName} ${score} ${opp.shortName}${penTxt}: into the semi-finals!`,
      body: `${me.shortName} come through a quarter-final against ${opp.shortName} and move two matches from the World Cup.`,
    };
  }
  if (finish === 'group') {
    return {
      tag: 'Group stage exit',
      title: `World Cup over for ${me.shortName}`,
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

export function finalizeWorldCupRound(state, result) {
  if (!state || state.status !== 'active' || !result) return null;
  const info = getWorldCupNextInfo(state);
  if (!info) return null;
  // Only the user's next fixture can be finalized.
  const fixture = info.fixture;
  if (result.fixtureId !== fixture.id || fixture.played) return null;

  const nationId = state.nationId;
  const isHome = fixture.home === nationId;
  const oppId = isHome ? fixture.away : fixture.home;
  const me = NATIONS[nationId];
  const opp = NATIONS[oppId];
  const stage = fixture.stage;
  const round = fixture.round;
  const stageLabel = stageTitle(stage);
  const roundLabel = stage === 'group' ? `Group ${state.userGroup} · Matchday ${round}` : stageLabel;
  const gf = clamp(Math.round(Number(result.gf) || 0), 0, 20);
  const ga = clamp(Math.round(Number(result.ga) || 0), 0, 20);

  // 1. Record the user's result.
  if (isHome) recordFixture(fixture, gf, ga);
  else recordFixture(fixture, ga, gf);
  addScorers(state.scorers, [...(result.goalsFor ?? []), ...(result.goalsAgainst ?? [])]);

  // 2. Knockout draws are settled on penalties.
  let pens = null;
  if (stage !== 'group' && gf === ga) {
    if (result.pens && Number.isFinite(result.pens.gf) && Number.isFinite(result.pens.ga) && result.pens.gf !== result.pens.ga) {
      pens = { gf: result.pens.gf, ga: result.pens.ga };
    } else {
      const so = runShootout(`wc-pens-${state.seed}-${fixture.id}-${result.simulated ? 'sim' : 'live'}`);
      pens = isHome ? { gf: so.home, ga: so.away } : { gf: so.away, ga: so.home };
    }
    fixture.penH = isHome ? pens.gf : pens.ga;
    fixture.penA = isHome ? pens.ga : pens.gf;
  }

  const outcome = gf > ga ? 'W' : gf < ga ? 'L' : (stage === 'group' ? 'D' : (pens.gf > pens.ga ? 'W' : 'L'));

  // 3. Record and attribute points.
  state.record.played += 1;
  state.record.gf += gf;
  state.record.ga += ga;
  if (outcome === 'W') state.record.won += 1;
  else if (outcome === 'D') state.record.drawn += 1;
  else state.record.lost += 1;

  let apGain = WC_AP_RULES.match
    + (outcome === 'W' ? WC_AP_RULES.win : outcome === 'D' ? WC_AP_RULES.draw : 0)
    + (gf >= WC_AP_RULES.goalsFor ? WC_AP_RULES.goals : 0);

  // 4. Simulate the rest of the matchday / round.
  if (stage === 'group') {
    for (const fx of state.fixtures.filter((f) => f.stage === 'group' && f.round === round && !f.played)) {
      playCpuFixture(state, fx);
    }
  } else {
    for (const fx of state.fixtures.filter((f) => f.stage === stage && !f.played)) playCpuFixture(state, fx);
  }

  // 5. Advance the tournament.
  let finish = null;
  if (stage === 'group') {
    if (round >= 3) {
      createQuarterFinals(state);
      const meRow = computeGroupTable(state, state.userGroup).find((r) => r.nationId === nationId);
      if (meRow?.qualified) state.stage = 'qf';
      else finish = 'group';
    } else {
      state.round = round + 1;
    }
  } else {
    if (stage === 'qf') ensureNextStage(state, 'qf', 'sf');
    else if (stage === 'sf') ensureNextStage(state, 'sf', 'final');
    if (stage === 'final') {
      state.champion = winnerOf(fixture);
      finish = state.champion === nationId ? 'champion' : 'runner-up';
    } else if (winnerOf(fixture) === nationId) {
      state.stage = stage === 'qf' ? 'sf' : 'final';
    } else {
      finish = stage;
    }
  }

  if (finish === 'champion') apGain += WC_AP_RULES.finalWin;
  state.apEarned += apGain;
  state.ap += apGain;
  if (finish) {
    if (stage !== 'final') simulateRestOfTournament(state);
    state.stage = 'done';
    state.status = 'done';
    state.userFinish = finish;
  }

  // 6. Headline, news and review.
  const headline = wcHeadline({ me, opp, gf, ga, outcome, stage, finish, pens, group: state.userGroup });
  addNews(state, {
    type: outcome === 'W' ? 'win' : outcome === 'L' ? 'loss' : stage === 'group' ? 'draw' : 'win',
    tag: headline.tag, title: headline.title, text: headline.body,
  });
  if (finish === 'champion') {
    addNews(state, {
      type: 'milestone', tag: 'Champions',
      title: `${me.name} lift the World Cup`,
      text: `${me.shortName} finish the tournament with ${state.record.won} win${state.record.won === 1 ? '' : 's'} and ${state.apEarned} attribute points earned.`,
    });
  } else if (finish) {
    addNews(state, {
      type: 'season', tag: 'Tournament complete',
      title: `${NATIONS[state.champion]?.name ?? 'A new champion'} win the World Cup`,
      text: `${me.shortName} ${worldCupFinishSentence(finish)}. ${me.nickname} earned ${state.apEarned} attribute points during the run.`,
    });
  }

  const nextInfo = state.status === 'active' ? getWorldCupNextInfo(state) : null;
  const review = {
    simulated: !!result.simulated,
    stage, stageLabel, roundLabel,
    fixtureId: fixture.id,
    nationId, oppId, oppName: opp.name, oppShort: opp.shortName, oppCode: opp.code,
    isHome, gf, ga, outcome,
    pens: pens ? { gf: pens.gf, ga: pens.ga } : null,
    goalsFor: result.goalsFor ?? [],
    goalsAgainst: result.goalsAgainst ?? [],
    stats: result.stats ?? {
      possession: [50, 50], shots: [0, 0], shotsOnTarget: [0, 0], passAccuracy: [50, 50], corners: [0, 0],
    },
    headline,
    apGain,
    apTotal: state.ap,
    finish,
    championId: state.champion,
    championName: state.champion ? NATIONS[state.champion].name : null,
    nextFixture: nextInfo ? {
      stage: nextInfo.stage, roundLabel: nextInfo.roundLabel, oppId: nextInfo.oppId,
      oppName: nextInfo.opp.name, oppShort: nextInfo.opp.shortName, label: nextInfo.label,
    } : null,
    groupTable: computeGroupTable(state, state.userGroup),
    record: { ...state.record },
  };
  return review;
}

// ---------------------------------------------------------------------------
// Attribute points (AP)
// ---------------------------------------------------------------------------

export function upgradeSquadAttribute(state, playerId, key) {
  if (!state) return { ok: false, msg: 'No World Cup is active.' };
  if (state.status !== 'active') return { ok: false, msg: 'This World Cup is over. Start a new one to keep upgrading.' };
  if (!ATTRIBUTE_KEYS.includes(key)) return { ok: false, msg: 'Unknown attribute.' };
  const player = state.squad.find((p) => p.id === playerId);
  if (!player) return { ok: false, msg: 'Player not found in your squad.' };
  if (state.ap <= 0) return { ok: false, msg: 'No attribute points left. Play matches to earn more.' };
  if ((player.attrs[key] ?? 0) >= 99) return { ok: false, msg: 'That attribute is already maxed out.' };
  const beforeOvr = computeOvr(player.attrs, player.role);
  player.attrs[key] = clampAttr((player.attrs[key] ?? 0) + 1, 25, 99);
  player.ovr = computeOvr(player.attrs, player.role);
  state.ap -= 1;
  const label = ATTRIBUTE_LABELS[key] ?? key;
  return {
    ok: true,
    msg: `${player.name}: ${label} +1${player.ovr > beforeOvr ? ` · OVR ${player.ovr}` : ''}.`,
    ovrUp: player.ovr > beforeOvr,
    attr: key,
    playerId,
  };
}
