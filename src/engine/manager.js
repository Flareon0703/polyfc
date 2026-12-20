// Manager Mode logic: club state, manager ratings, playstyle familiarity,
// training, team talks, season progression and board reviews.

import {
  CLUBS, CLUB_IDS, RIVALRIES, RIVALRY_LIST,
  getClub, getClubRivalry, getRivalryBetween,
} from '../data/clubs.js';
import { PLAYSTYLES, styleEdge, styleName } from '../data/playstyles.js';
import { MANAGER_ARCHETYPES, TRAINING_FOCUS, TEAM_TALKS } from '../data/origins.js';
import { getPlayerById, getSquad, pickBestEleven } from '../data/players.js';
import {
  generateFixtures, getClubFixture, getOpponent, getRoundFixtures, recordFixtureResult,
  computeTable, getClubPosition, simulateMatch, simulateOtherFixtures, addScorers,
  totalRounds, getClubSchedule, topScorers,
} from './league.js';
import {
  buildClubLineup, buildLineup, getStyleLevel,
} from './lineup.js';
import { clamp, randInt, uid } from './rng.js';

export const ROUNDS_PER_SEASON = totalRounds(CLUB_IDS);

const RATING_KEYS = ['board', 'fans', 'tactical', 'man', 'media'];
const RATING_LABELS = {
  board: 'Board Confidence',
  fans: 'Fan Approval',
  tactical: 'Tactical IQ',
  man: 'Man Management',
  media: 'Media Image',
};

export { RATING_KEYS, RATING_LABELS };

export function managerOverall(ratings) {
  return ratings.board * 0.3 + ratings.fans * 0.2 + ratings.tactical * 0.2 + ratings.man * 0.15 + ratings.media * 0.15;
}

export function managerGrade(overall) {
  if (overall >= 88) return 'A+';
  if (overall >= 82) return 'A';
  if (overall >= 76) return 'A-';
  if (overall >= 70) return 'B+';
  if (overall >= 64) return 'B';
  if (overall >= 58) return 'B-';
  if (overall >= 52) return 'C+';
  if (overall >= 46) return 'C';
  if (overall >= 40) return 'D';
  return 'F';
}

export function boardMood(board) {
  if (board >= 78) return 'Delighted';
  if (board >= 64) return 'Pleased';
  if (board >= 50) return 'Content';
  if (board >= 36) return 'Watching';
  if (board >= 24) return 'Worried';
  return 'Furious';
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function heatMap() {
  const m = {};
  for (const r of RIVALRY_LIST) m[r.id] = r.heat;
  return m;
}

function addNews(state, entry) {
  state.news.unshift({
    id: uid('news'),
    round: state.round,
    season: state.season,
    ...entry,
  });
  if (state.news.length > 40) state.news.length = 40;
}

function ensureDyn(state, playerId) {
  if (!state.playerDyn[playerId]) {
    state.playerDyn[playerId] = { goals: 0, assists: 0, apps: 0, form: 0 };
  }
  return state.playerDyn[playerId];
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export function createManagerState({ managerName, archetypeId = 'motivator', clubId, seed = 1 }) {
  const club = CLUBS[clubId];
  const arch = MANAGER_ARCHETYPES[archetypeId] ?? MANAGER_ARCHETYPES.motivator;
  const baseStyle = club.playstyle;
  const familiarity = clamp(72 + (arch.effect.familiarity ?? 0), 20, 95);
  const ratings = {
    board: 58,
    fans: 60,
    tactical: clamp(52 + familiarity * 0.14, 20, 95),
    man: 57 + (arch.id === 'motivator' ? 7 : 0),
    media: 55,
  };
  const fixtures = generateFixtures(CLUB_IDS, seed + 101);
  const state = {
    managerName: (managerName || 'Alex Manager').trim(),
    archetypeId: arch.id,
    clubId,
    seed,
    season: 1,
    round: 1,
    styleId: baseStyle,
    familiarity,
    trainingFocus: 'cohesion',
    teamTalk: 'calm',
    prepRound: 0,
    ratings,
    morale: clamp(68 + (arch.effect.morale ?? 0), 20, 99),
    fixtures,
    scorers: {},
    playerDyn: {},
    rivalHeat: heatMap(),
    news: [],
    lastReview: null,
    lastResultDelta: null,
    lastSeasonReview: null,
    seasonReview: null,
    history: [],
    record: { played: 0, won: 0, drawn: 0, lost: 0, trophies: 0, bestPos: 99, seasons: 0, gf: 0, ga: 0 },
    status: 'active',
  };
  addNews(state, {
    type: 'welcome', tag: 'New Era',
    title: `${state.managerName} appointed at ${club.shortName}`,
    body: `The board have handed you the keys to ${club.stadium}. The target is clear: ${club.expectation.label.toLowerCase()}. Your opening idea is ${styleName(baseStyle)}, with ${Math.round(familiarity)}% familiarity.`,
  });
  addNews(state, {
    type: 'rivalry', tag: 'Circle The Date',
    title: `${getClubRivalry(clubId)?.name ?? 'Derby day'} is coming`,
    body: getClubRivalry(clubId)?.history ?? '',
  });
  return state;
}

// ---------------------------------------------------------------------------
// Prep: boosts, training and team talks
// ---------------------------------------------------------------------------

export function getTrainingFocus(state) {
  return TRAINING_FOCUS[state.trainingFocus] ?? TRAINING_FOCUS.cohesion;
}

export function getTeamTalk(state) {
  return TEAM_TALKS[state.teamTalk] ?? TEAM_TALKS.calm;
}

export function getManagerArchetype(state) {
  return MANAGER_ARCHETYPES[state.archetypeId] ?? MANAGER_ARCHETYPES.motivator;
}

/** Attribute boosts applied to the user's lineup for the next match. */
export function getManagerMatchBoosts(state) {
  const arch = getManagerArchetype(state);
  const focus = getTrainingFocus(state);
  const talk = getTeamTalk(state);
  const boosts = {};
  const focusScale = arch.id === 'tracksuit' ? 1.3 : 1.0;
  const talkScale = arch.id === 'motivator' ? 1.35 : 1.0;
  for (const [k, v] of Object.entries(focus.boosts ?? {})) {
    boosts[k] = (boosts[k] ?? 0) + (k === 'stamina' ? v : v * focusScale);
  }
  for (const [k, v] of Object.entries(talk.boosts ?? {})) {
    boosts[k] = (boosts[k] ?? 0) + v * talkScale;
  }
  return boosts;
}

/** Apply once-per-round non-match prep (familiarity, morale). */
export function applyManagerPrep(state) {
  if (state.status !== 'active') return false;
  if (state.prepRound === state.round) return false;
  state.prepRound = state.round;
  const arch = getManagerArchetype(state);
  const focus = getTrainingFocus(state);
  const talk = getTeamTalk(state);
  if (focus.id === 'cohesion') {
    const gain = 5 * (arch.id === 'tracksuit' ? 1.3 : 1);
    state.familiarity = clamp(state.familiarity + gain, 0, 99);
    state.morale = clamp(state.morale + 2, 10, 99);
  }
  if (talk.id === 'trust') {
    state.familiarity = clamp(state.familiarity + 2, 0, 99);
    state.morale = clamp(state.morale + 1, 10, 99);
  } else if (talk.id === 'fire') {
    state.morale = clamp(state.morale + 3 * (arch.id === 'motivator' ? 1.35 : 1), 10, 99);
  } else {
    state.morale = clamp(state.morale + 1, 10, 99);
  }
  return true;
}

export function setManagerStyle(state, styleId) {
  if (!PLAYSTYLES[styleId] || state.styleId === styleId) return false;
  const arch = getManagerArchetype(state);
  const keep = 26 + (arch.id === 'scholar' ? 8 : 0);
  const newFamiliarity = Math.round(clamp(keep + state.familiarity * 0.18 + (arch.effect.familiarity ? 4 : 0), 28, 74));
  state.styleId = styleId;
  state.familiarity = newFamiliarity;
  state.ratings.tactical = round1(clamp(state.ratings.tactical - 3, 15, 99));
  addNews(state, {
    type: 'tactics', tag: 'New System',
    title: `Tactical switch: ${styleName(styleId)}`,
    body: `The squad spent the week learning ${PLAYSTYLES[styleId].title.toLowerCase()}. Familiarity starts at ${newFamiliarity}% and grows with training and matches.`,
  });
  return true;
}

// ---------------------------------------------------------------------------
// Fixtures and next opponent
// ---------------------------------------------------------------------------

export function getManagerFixture(state) {
  return getClubFixture(state.fixtures, state.round, state.clubId);
}

export function getManagerNextInfo(state) {
  const fixture = getManagerFixture(state);
  if (!fixture) return null;
  const isHome = fixture.home === state.clubId;
  const oppId = getOpponent(fixture, state.clubId);
  const opp = CLUBS[oppId];
  const rivalry = getRivalryBetween(state.clubId, oppId);
  const edge = styleEdge(state.styleId, opp.playstyle);
  return {
    fixture, isHome, oppId, opp, rivalry, edge,
    label: isHome ? `${getClub(state.clubId).shortName} vs ${opp.shortName}` : `${opp.shortName} vs ${getClub(state.clubId).shortName}`,
  };
}

export function getStyleFamiliarityLabel(fam) {
  if (fam >= 85) return 'Telepathic';
  if (fam >= 70) return 'Sharp';
  if (fam >= 55) return 'Settling';
  if (fam >= 40) return 'Rusty';
  return 'Alien';
}

export function getManagerTable(state) {
  return computeTable(CLUB_IDS, state.fixtures);
}

export function getManagerDerbyRecord(state, rivalryId) {
  const r = RIVALRIES[rivalryId];
  if (!r) return { played: 0, won: 0, drawn: 0, lost: 0 };
  let played = 0, won = 0, drawn = 0, lost = 0;
  for (const f of state.fixtures) {
    if (!f.played) continue;
    if (!r.clubs.includes(f.home) || !r.clubs.includes(f.away)) continue;
    if (!r.clubs.includes(state.clubId)) continue;
    played++;
    const mine = f.home === state.clubId ? f.scoreH : f.scoreA;
    const theirs = f.home === state.clubId ? f.scoreA : f.scoreH;
    if (mine > theirs) won++; else if (mine === theirs) drawn++; else lost++;
  }
  return { played, won, drawn, lost };
}

// ---------------------------------------------------------------------------
// Match context and simulation
// ---------------------------------------------------------------------------

export function getManagerMatchSetup(state) {
  applyManagerPrep(state);
  const info = getManagerNextInfo(state);
  if (!info) return null;
  const boosts = getManagerMatchBoosts(state);
  const userLineup = buildLineup(getSquad(state.clubId), { boosts });
  const oppLineup = buildClubLineup(info.oppId);
  const powerMod = (state.morale - 68) * 0.025 + (state.ratings.tactical - 60) * 0.02 + (state.ratings.man - 60) * 0.012;
  return { info, boosts, userLineup, oppLineup, powerMod };
}

function normalizeSimResult(sim, { fixtureId, userClubId, oppClubId, isHome, simulated = true }) {
  const gf = isHome ? sim.scoreH : sim.scoreA;
  const ga = isHome ? sim.scoreA : sim.scoreH;
  const goalsFor = sim.goals.filter((g) => g.clubId === userClubId);
  const goalsAgainst = sim.goals.filter((g) => g.clubId === oppClubId);
  const p = sim.stats.possession;
  const poss = isHome ? [p[0], p[1]] : [p[1], p[0]];
  const shots = isHome ? [...sim.stats.shots] : [sim.stats.shots[1], sim.stats.shots[0]];
  const sot = isHome ? [...sim.stats.shotsOnTarget] : [sim.stats.shotsOnTarget[1], sim.stats.shotsOnTarget[0]];
  const passes = isHome ? [...sim.stats.passAccuracy] : [sim.stats.passAccuracy[1], sim.stats.passAccuracy[0]];
  return {
    fixtureId, oppClubId, isHome, gf, ga, goalsFor, goalsAgainst,
    stats: { possession: poss, shots, shotsOnTarget: sot, passAccuracy: passes, corners: isHome ? sim.stats.corners : [sim.stats.corners[1], sim.stats.corners[0]] },
    simulated,
  };
}

export function simulateManagerMatch(state) {
  const setup = getManagerMatchSetup(state);
  if (!setup) return null;
  const { info, userLineup, oppLineup, powerMod } = setup;
  const isHome = info.isHome;
  const userCtx = {
    styleId: state.styleId, familiarity: state.familiarity, powerMod,
    seedSalt: `mgr-${state.seed}-${state.season}-${state.round}-${info.fixture.id}`,
  };
  const oppCtx = {
    styleId: info.opp.playstyle, familiarity: 72, powerMod: (info.opp.managerAI.rating - 77) * 0.07,
    seedSalt: `mgr-${state.seed}-${state.season}-${state.round}-${info.fixture.id}`,
  };
  const sim = simulateMatch({
    homeClub: isHome ? state.clubId : info.oppId,
    awayClub: isHome ? info.oppId : state.clubId,
    homeLineup: isHome ? userLineup : oppLineup,
    awayLineup: isHome ? oppLineup : userLineup,
    homeCtx: isHome ? userCtx : oppCtx,
    awayCtx: isHome ? oppCtx : userCtx,
  });
  return normalizeSimResult(sim, {
    fixtureId: info.fixture.id,
    userClubId: state.clubId,
    oppClubId: info.oppId,
    isHome,
    simulated: true,
  });
}

// ---------------------------------------------------------------------------
// Post-match processing
// ---------------------------------------------------------------------------

function headlineFor({ club, opp, gf, ga, isHome, rivalry, outcome }) {
  const c = club.shortName;
  const o = opp.shortName;
  const score = `${gf}-${ga}`;
  if (rivalry) {
    if (outcome === 'W') {
      return {
        tag: 'Derby Delight',
        title: `${c} ${score} ${o}: ${rivalry.name} is yours`,
        body: `Bragging rights in ${rivalry.shortName} go to ${c}. The fans sang long after the whistle and the board felt every decibel.`,
      };
    }
    if (outcome === 'D') {
      return {
        tag: 'Derby Draw',
        title: `${c} ${score} ${o}: honours even in ${rivalry.name}`,
        body: `A point apiece in ${rivalry.shortName}. Neither set of fans will be fully satisfied, but the heat rises again.`,
      };
    }
    return {
      tag: 'Derby Pain',
      title: `${o} ${ga}-${gf} ${c}: ${rivalry.name} slips away`,
      body: `A painful night in ${rivalry.shortName}. The board and the terraces expect a response.`,
    };
  }
  if (outcome === 'W') {
    if (gf >= 4) return { tag: 'Statement', title: `${c} ${score} ${o}: ${c} run riot`, body: `${gf} goals, three points and a warning to the rest of the league. ${club.stadium} loved every minute.` };
    if (ga === 0) return { tag: 'Clean Sheet', title: `${c} ${score} ${o}: ${c} slam the door`, body: `A shutout and a winning goal. The coaching staff will be purring about the shape.` };
    return { tag: 'Match Report', title: `${c} ${score} ${o}: ${isHome ? 'home comforts' : 'road win'} for ${c}`, body: `Three points for ${club.shortName} in ${isHome ? club.stadium : opp.stadium}. The manager's game plan did its job.` };
  }
  if (outcome === 'D') {
    return { tag: 'Match Report', title: `${c} ${score} ${o}: spoils shared`, body: `A draw at ${isHome ? club.stadium : opp.stadium}. There were chances at both ends and plenty for the coaches to review.` };
  }
  if (ga - gf >= 3) return { tag: 'Wake-Up Call', title: `${o} ${ga}-${gf} ${c}: heavy defeat for ${c}`, body: `A chastening afternoon. The board wants a reaction and the table does not lie.` };
  return { tag: 'Match Report', title: `${o} ${ga}-${gf} ${c}: ${c} edged out`, body: `A narrow loss at ${opp.stadium}. Fine margins, but the ladder is built on points, not nearly.` };
}

function computeDeltas(state, result, tableBefore, info) {
  const arch = getManagerArchetype(state);
  const talk = getTeamTalk(state);
  const club = CLUBS[state.clubId];
  const opp = info.opp;
  const outcome = result.gf > result.ga ? 'W' : result.gf === result.ga ? 'D' : 'L';
  const margin = result.gf - result.ga;
  const expectedMargin = (club.prestige - opp.prestige) * 0.055 + (result.isHome ? 0.35 : 0) + (info.rivalry ? 0.15 : 0);
  const adjusted = margin - expectedMargin;
  const talkFactor = arch.id === 'motivator' ? 1.35 : 1.0;

  let board = adjusted * 1.55 + (outcome === 'W' ? 1.2 : outcome === 'D' ? 0.1 : -1.4);
  if (info.rivalry) board += outcome === 'W' ? 1.6 : outcome === 'L' ? -1.2 : 0.2;
  board = clamp(board, -7.5, 8);

  let fans = board * 0.92 - adjusted * 0.25;
  if (outcome === 'W' && result.gf >= 3) fans += 1;
  if (info.rivalry) fans += outcome === 'W' ? 3.6 : outcome === 'D' ? 0.6 : -3.2;
  fans = clamp(fans, -8, 9);

  let tactical = outcome === 'W' ? 1.7 : outcome === 'D' ? 0.3 : -0.9;
  tactical += info.edge * 1.1;
  tactical += margin * 0.28;
  if (state.familiarity >= 80) tactical += 0.5;
  if (result.ga >= 3) tactical -= 1.0;
  if (result.gf === 0 && result.ga === 0) tactical += 0.3;
  tactical = clamp(tactical, -3.5, 4.5);

  let man = outcome === 'W' ? 1.5 : outcome === 'D' ? 0.2 : -1.0;
  if (talk.id === 'fire') man += outcome === 'W' ? 1.2 : outcome === 'L' ? -1.5 : 0.2;
  else if (talk.id === 'trust') man += outcome === 'L' ? -0.2 : 1.0;
  else man += outcome === 'W' ? 0.4 : outcome === 'D' ? 0.5 : -0.3;
  man = man * talkFactor;
  if (state.morale >= 80) man += 0.3;
  man = clamp(man, -3.5, 4.5);

  let media = outcome === 'W' ? 1.3 : outcome === 'D' ? 0.0 : -1.1;
  media += margin * 0.22;
  if (info.rivalry) media += outcome === 'W' ? 2.1 : outcome === 'L' ? -1.3 : 0;
  if (result.gf >= 4) media += 0.8;
  if (result.ga >= 4) media -= 0.9;
  if (talk.id === 'fire' && outcome === 'W') media += 0.5;
  media = clamp(media, -4, 5);

  return {
    board: round1(board), fans: round1(fans), tactical: round1(tactical), man: round1(man), media: round1(media),
    outcome,
  };
}

export function finalizeManagerRound(state, result) {
  if (state.status !== 'active') return null;
  applyManagerPrep(state);
  const info = getManagerNextInfo(state);
  const fixture = state.fixtures.find((f) => f.id === result.fixtureId) ?? info.fixture;
  const isHome = fixture.home === state.clubId;
  const oppId = isHome ? fixture.away : fixture.home;
  const opp = CLUBS[oppId];
  const club = CLUBS[state.clubId];
  const rivalry = getRivalryBetween(state.clubId, oppId);
  const outcome = result.gf > result.ga ? 'W' : result.gf === result.ga ? 'D' : 'L';
  const playedRound = fixture.round;

  // 1. Record the user's result.
  if (isHome) recordFixtureResult(state.fixtures, fixture.id, result.gf, result.ga);
  else recordFixtureResult(state.fixtures, fixture.id, result.ga, result.gf);

  // 2. Record scorers and player form.
  const allGoals = [...result.goalsFor, ...result.goalsAgainst];
  addScorers(state.scorers, allGoals);
  for (const g of result.goalsFor) {
    const d = ensureDyn(state, g.playerId);
    d.goals++;
    d.form = clamp(d.form + 0.45, -2.5, 2.5);
    if (g.assistId && !getPlayerById(g.assistId)?.isPro) {
      const a = ensureDyn(state, g.assistId);
      a.assists++;
      a.form = clamp(a.form + 0.25, -2.5, 2.5);
    }
  }
  const starters = pickBestEleven(getSquad(state.clubId));
  for (const p of starters) {
    const d = ensureDyn(state, p.id);
    d.apps++;
    const swing = outcome === 'W' ? 0.35 : outcome === 'D' ? 0 : -0.35;
    d.form = clamp(d.form * 0.82 + swing, -2.5, 2.5);
  }

  // 3. Simulate the rest of the round.
  const otherResults = simulateOtherFixtures({
    fixtures: state.fixtures, round: playedRound, skipClubIds: [state.clubId], season: `${state.seed}-${state.season}`,
  });
  for (const other of otherResults) {
    recordFixtureResult(state.fixtures, other.fixtureId, other.scoreH, other.scoreA);
    addScorers(state.scorers, other.goals);
  }

  // 4. Manager rating movement.
  const before = { ...state.ratings };
  const deltas = computeDeltas(state, { ...result, isHome }, null, { ...info, opp, rivalry });
  for (const key of RATING_KEYS) {
    state.ratings[key] = round1(clamp(state.ratings[key] + deltas[key], 8, 99));
  }
  const ratingDeltas = {};
  for (const key of RATING_KEYS) ratingDeltas[key] = round1(state.ratings[key] - before[key]);

  // 5. Squad morale, familiarity, rivalry heat, record.
  let moraleDelta = outcome === 'W' ? 5 : outcome === 'D' ? 1 : -5;
  if (state.teamTalk === 'fire') moraleDelta += outcome === 'W' ? 2 : outcome === 'D' ? 0 : -1.5;
  if (state.teamTalk === 'trust' && outcome !== 'L') moraleDelta += 1;
  if (rivalry && outcome === 'W') moraleDelta += 2;
  if (result.gf >= 4) moraleDelta += 1.5;
  state.morale = clamp(state.morale + moraleDelta, 12, 99);

  let famDelta = outcome === 'W' ? 5 : outcome === 'D' ? 3.5 : 2.5;
  if (state.styleId === club.playstyle) famDelta += 0.8;
  if (getManagerArchetype(state).id === 'scholar') famDelta += 0.8;
  if (state.teamTalk === 'trust') famDelta += 1;
  state.familiarity = round1(clamp(state.familiarity + famDelta, 0, 99));

  if (rivalry) {
    const bump = outcome === 'W' ? 3 : outcome === 'D' ? 1.5 : 2.5;
    state.rivalHeat[rivalry.id] = round1(clamp((state.rivalHeat[rivalry.id] ?? rivalry.heat) + bump, 55, 100));
  }

  state.record.played++;
  state.record.gf += result.gf;
  state.record.ga += result.ga;
  if (outcome === 'W') state.record.won++;
  else if (outcome === 'D') state.record.drawn++;
  else state.record.lost++;

  // 6. News.
  const headline = headlineFor({ club, opp, gf: result.gf, ga: result.ga, isHome, rivalry, outcome });
  addNews(state, { type: outcome === 'W' ? 'win' : outcome === 'D' ? 'draw' : 'loss', tag: headline.tag, title: headline.title, body: headline.body });
  if (state.familiarity >= 85 && state.familiarity - famDelta < 85) {
    addNews(state, {
      type: 'tactics', tag: 'System Mastered',
      title: `${styleName(state.styleId)} is second nature`,
      body: `Familiarity with ${PLAYSTYLES[state.styleId].title} has reached ${Math.round(state.familiarity)}%. The players now move on instinct.`,
    });
  }
  const overall = managerOverall(state.ratings);
  const grade = managerGrade(overall);

  // 7. Check for in-season board warnings.
  const tableAfter = computeTable(CLUB_IDS, state.fixtures);
  const userRow = getClubPosition(tableAfter, state.clubId);
  let boardWarning = null;
  if (playedRound === 4 || playedRound === 8 || playedRound === 11) {
    if (state.ratings.board < 30 || userRow.pos > club.expectation.min + 2) {
      boardWarning = state.ratings.board < 26
        ? 'The board has issued a formal warning. Results must improve immediately.'
        : `The board is watching. ${userRow.pos}th place is below where they expected ${club.shortName} to be.`;
      addNews(state, { type: 'board', tag: 'Boardroom', title: `${club.shortName} board issue a warning`, body: boardWarning });
    }
  }
  // Sack only if confidence collapses mid-season.
  if (state.ratings.board < 14 && playedRound >= 6) {
    state.status = 'sacked';
    const championId = tableAfter[0].clubId;
    const sackedMessage = `The board lost patience after ${playedRound} matchdays. ${state.managerName} leaves ${club.shortName} with a record of ${state.record.won} wins from ${state.record.played} matches.`;
    state.seasonReview = {
      season: state.season, clubId: state.clubId, clubName: club.name, sacked: true, midSeason: true,
      position: userRow.pos, played: userRow.played, won: userRow.won, drawn: userRow.drawn, lost: userRow.lost,
      gf: userRow.gf, ga: userRow.ga, gd: userRow.gd, points: userRow.pts,
      championId, championName: CLUBS[championId].name,
      verdict: 'Sacked', verdictGrade: 'F', trophy: false, boardDelta: 0, fanDelta: 0,
      overall: round1(overall), managerGrade: grade, message: sackedMessage,
      table: tableAfter, record: { ...state.record },
      topScorers: topScorers(state.scorers, 5), boardMood: boardMood(state.ratings.board),
    };
    state.history.push({
      season: state.season, clubId: state.clubId, position: userRow.pos, points: userRow.pts,
      championId, verdict: 'Sacked', verdictGrade: 'F', sacked: true, trophy: false,
    });
    addNews(state, { type: 'board', tag: 'Breaking', title: `${state.managerName} sacked by ${club.shortName}`, body: sackedMessage });
  }

  const review = {
    simulated: !!result.simulated,
    round: playedRound,
    season: state.season,
    fixtureId: fixture.id,
    oppId, oppName: opp.name, oppCode: opp.code, oppShort: opp.shortName,
    clubId: state.clubId, isHome, gf: result.gf, ga: result.ga, outcome,
    goalsFor: result.goalsFor, goalsAgainst: result.goalsAgainst,
    stats: result.stats,
    rivalry: rivalry ? { id: rivalry.id, name: rivalry.name } : null,
    headline,
    deltas: ratingDeltas,
    overall: round1(overall), grade,
    beforeRatings: before,
    afterRatings: { ...state.ratings },
    moraleDelta, familiarityDelta: famDelta,
    boardWarning,
    newFamiliarity: state.familiarity,
    tableRow: userRow,
  };
  state.lastResultDelta = ratingDeltas;
  state.lastReview = review;

  // 8. Advance or finish the season.
  if (state.status !== 'sacked') {
    if (playedRound >= ROUNDS_PER_SEASON) {
      const seasonReview = finishManagerSeason(state);
      review.seasonEnd = seasonReview;
    } else {
      state.round = playedRound + 1;
    }
  }
  return review;
}

// ---------------------------------------------------------------------------
// End of season
// ---------------------------------------------------------------------------

export function finishManagerSeason(state) {
  const table = computeTable(CLUB_IDS, state.fixtures);
  const row = getClubPosition(table, state.clubId);
  const club = CLUBS[state.clubId];
  const pos = row.pos;
  const championId = table[0].clubId;
  const { target, min } = club.expectation;

  let verdict, verdictGrade, boardDelta = 0, fanDelta = 0;
  if (pos === 1) {
    verdict = 'Champions'; verdictGrade = 'A+'; boardDelta = 7; fanDelta = 8;
    state.record.trophies++;
  } else if (pos <= target) {
    verdict = 'Target met'; verdictGrade = 'A'; boardDelta = 4; fanDelta = 5;
  } else if (pos <= min) {
    verdict = 'Objective secured'; verdictGrade = 'B+'; boardDelta = 1.5; fanDelta = 2;
  } else if (pos <= min + 2) {
    verdict = 'Below target'; verdictGrade = 'C'; boardDelta = -4; fanDelta = -3;
  } else {
    verdict = 'Season to forget'; verdictGrade = 'D'; boardDelta = -8; fanDelta = -6;
  }
  if (pos >= 7 && club.prestige >= 75) { boardDelta -= 3; fanDelta -= 3; }

  state.ratings.board = round1(clamp(state.ratings.board + boardDelta, 5, 99));
  state.ratings.fans = round1(clamp(state.ratings.fans + fanDelta, 5, 99));
  const overall = round1(managerOverall(state.ratings));
  const mgrGrade = managerGrade(overall);
  state.record.bestPos = Math.min(state.record.bestPos, pos);
  state.record.seasons++;

  const sacked = state.ratings.board < 28 || (verdictGrade === 'D' && overall < 48);
  state.status = sacked ? 'sacked' : 'season-end';

  let message;
  if (pos === 1) message = `${club.shortName} are champions of the Poly League! ${club.stadium} erupts as the trophy lifts. The board has already ordered a new statue for the foyer.`;
  else if (sacked) message = `A ${ordinal(pos)}-place finish was not enough for the board. ${state.managerName} has been relieved of duties after ${state.record.seasons} season${state.record.seasons === 1 ? '' : 's'}.`;
  else if (verdictGrade === 'A') message = `The board's target was met with room to spare. Plans for next season are already on the desk.`;
  else if (verdictGrade === 'B+') message = `The minimum objective was secured. The board sees progress, but wants more next year.`;
  else if (verdictGrade === 'C') message = `A finish outside the expected places. The board has kept faith, but next season starts under pressure.`;
  else message = `A difficult campaign. The board has offered a final chance to turn things around.`;

  const review = {
    season: state.season,
    clubId: state.clubId,
    clubName: club.name,
    position: pos,
    played: row.played, won: row.won, drawn: row.drawn, lost: row.lost,
    gf: row.gf, ga: row.ga, gd: row.gd, points: row.pts,
    championId, championName: CLUBS[championId].name,
    verdict, verdictGrade, sacked, trophy: pos === 1,
    boardDelta, fanDelta, overall, managerGrade: mgrGrade,
    message, table, record: { ...state.record },
    topScorers: topScorers(state.scorers, 5),
    boardMood: boardMood(state.ratings.board),
  };
  state.seasonReview = review;
  state.history.push({
    season: state.season, clubId: state.clubId, position: pos, points: row.pts,
    championId, verdict, verdictGrade, sacked, trophy: pos === 1,
  });
  addNews(state, {
    type: 'season', tag: pos === 1 ? 'Champions' : sacked ? 'Departure' : 'Season Review',
    title: `Season ${state.season} review: ${ordinal(pos)} place`,
    body: message,
  });
  return review;
}

export function startNextManagerSeason(state) {
  if (state.status !== 'season-end') return false;
  const oldReview = state.seasonReview;
  state.season++;
  state.round = 1;
  state.fixtures = generateFixtures(CLUB_IDS, state.seed + state.season * 7919);
  state.scorers = {};
  state.playerDyn = {};
  state.trainingFocus = 'cohesion';
  state.teamTalk = 'calm';
  state.prepRound = 0;
  state.lastReview = null;
  state.lastResultDelta = null;
  state.seasonReview = null;
  state.lastSeasonReview = oldReview;
  state.familiarity = round1(clamp(state.familiarity * 0.86 + 5, 35, 99));
  state.morale = round1(clamp(66 + (oldReview?.trophy ? 8 : 0) + (oldReview?.verdictGrade === 'A' ? 4 : 0), 25, 92));
  const club = CLUBS[state.clubId];
  state.ratings = {
    board: round1(clamp(state.ratings.board * 0.55 + 56 * 0.45 + (oldReview?.trophy ? 3 : 0), 15, 95)),
    fans: round1(clamp(state.ratings.fans * 0.6 + 60 * 0.4, 15, 96)),
    tactical: round1(clamp(state.ratings.tactical * 0.6 + (50 + state.familiarity * 0.16) * 0.4, 20, 96)),
    man: round1(clamp(state.ratings.man * 0.7 + 58 * 0.3, 20, 95)),
    media: round1(clamp(state.ratings.media * 0.65 + 55 * 0.35, 20, 95)),
  };
  state.status = 'active';
  addNews(state, {
    type: 'welcome', tag: `Season ${state.season}`,
    title: `Season ${state.season} begins at ${club.shortName}`,
    body: `The fixtures are out. The board still expects: ${club.expectation.label.toLowerCase()}. Last season's review is in the history books.`,
  });
  return true;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function getManagerSchedule(state) {
  return getClubSchedule(state.fixtures, state.clubId);
}

export function getManagerRoundResults(state, round) {
  return getRoundFixtures(state.fixtures, round).map((f) => ({
    ...f,
    homeName: CLUBS[f.home].shortName,
    awayName: CLUBS[f.away].shortName,
  }));
}

export function getManagerSquadRows(state) {
  return getSquad(state.clubId).map((p) => {
    const d = state.playerDyn[p.id] ?? { goals: 0, assists: 0, apps: 0, form: 0 };
    const marqueeId = CLUBS[state.clubId].starPlayerId;
    return {
      ...p,
      goals: d.goals, assists: d.assists, apps: d.apps, form: d.form,
      isCaptain: p.id === marqueeId,
      styleLevel: 0,
    };
  });
}

/** Simulate results for a set of pending display needs (kept for tests). */
export function previewRoundFixtures(state) {
  return getRoundFixtures(state.fixtures, state.round);
}
