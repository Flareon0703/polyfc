// Player Career logic: the custom pro, backstory chapters, personal rivalry,
// match rewards, attribute development, decisions and transfer windows.

import {
  CLUBS, CLUB_IDS, RIVALRIES, getRivalryBetween, getClubRivalry,
} from '../data/clubs.js';
import { PLAYSTYLES, styleEdge, styleName } from '../data/playstyles.js';
import {
  POSITIONS, ORIGINS, CAREER_DECISIONS,
} from '../data/origins.js';
import {
  getPlayerById, getSquad, computeOvr, clamp as clampAttr,
} from '../data/players.js';
import {
  generateFixtures, getClubFixture, getOpponent, recordFixtureResult, computeTable,
  getClubPosition, simulateMatch, simulateOtherFixtures, addScorers, totalRounds,
  topScorers, getRoundFixtures,
} from './league.js';
import {
  buildLineup, buildClubLineup, buildProPlayer, pickProNumber, getStyleLevel,
  nextStyleLevel, getProEffectiveAttrs, STYLE_LEVELS,
} from './lineup.js';
import { clamp, mulberry32, hashSeed, uid } from './rng.js';

export const CAREER_ROUNDS = totalRounds(CLUB_IDS);

function round1(v) {
  return Math.round(v * 10) / 10;
}

function newStats() {
  return { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0, wins: 0, draws: 0, losses: 0 };
}

function newRivalStats() {
  return { apps: 0, goals: 0, assists: 0, ratingSum: 0 };
}

function addNews(state, entry) {
  state.news.unshift({
    id: uid('story'),
    round: state.round,
    season: state.season,
    ...entry,
  });
  if (state.news.length > 70) state.news.length = 70;
}

export function getOrigin(state) {
  return ORIGINS[state.pro.originId] ?? ORIGINS.dockyard;
}

export function getRivalPlayer(state) {
  return getPlayerById(getOrigin(state).rivalPlayerId);
}

export function getRivalClubId(state) {
  return getOrigin(state).rivalClubId;
}

export function isRivalTeammate(state) {
  return state.pro.clubId === getRivalClubId(state);
}

export function seasonAvg(state) {
  return state.stats.apps > 0 ? state.stats.ratingSum / state.stats.apps : 0;
}

export function careerAvg(state) {
  return state.careerTotals.apps > 0 ? state.careerTotals.ratingSum / state.careerTotals.apps : 0;
}

export function rivalSeasonAvg(state) {
  return state.rivalStats.season.apps > 0 ? state.rivalStats.season.ratingSum / state.rivalStats.season.apps : 0;
}

export function rivalCareerAvg(state) {
  return state.rivalStats.career.apps > 0 ? state.rivalStats.career.ratingSum / state.rivalStats.career.apps : 0;
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export function createCareerState({ name, position, originId, styleId, clubId, seed = 1 }) {
  const pro = buildProPlayer({ name, position, originId, styleId });
  pro.clubId = clubId;
  pro.number = pickProNumber(clubId, position);
  pro.wage = Math.round(Math.pow(pro.ovr, 2) * 1.35 / 100) * 100;
  const origin = ORIGINS[originId];
  const rival = getPlayerById(origin.rivalPlayerId);
  const club = CLUBS[clubId];
  const startRep = { dockyard: 10, academy: 20, steelborn: 7, showman: 14 }[originId] ?? 10;

  const state = {
    seed,
    pro,
    season: 1,
    round: 1,
    fixtures: generateFixtures(CLUB_IDS, seed + 173),
    scorers: {},
    ratings: {
      reputation: startRep + (clubId === origin.rivalClubId ? 6 : 0),
      fans: (origin.homeClub === clubId ? 28 : 12),
      morale: 76,
      condition: 100,
    },
    development: {
      skillPoints: 2,
      styleXP: 0,
      xp: 0,
      styleLevel: 1,
    },
    stats: newStats(),
    careerTotals: newStats(),
    rivalStats: { season: newRivalStats(), career: newRivalStats() },
    seasonTarget: {
      contributions: POSITIONS[position]?.targetContributions ?? 5,
      rating: 7.0,
    },
    chapter: 0,
    milestones: {
      debut: false, firstGoal: false, firstAssist: false, firstMotm: false,
      facedRival: false, derbyWin: false, rivalDuelWin: false,
    },
    decisionsSeen: [],
    pendingDecision: null,
    news: [],
    lastReview: null,
    lastSeasonReview: null,
    seasonReview: null,
    transferOffers: [],
    history: [],
    status: 'active',
  };

  // First story entries.
  addNews(state, {
    type: 'backstory', tag: 'Backstory', title: origin.chapters[0].title,
    text: origin.chapters[0].text,
  });
  if (clubId === origin.rivalClubId) {
    addNews(state, {
      type: 'story', tag: 'Bold Move',
      title: `Shock move: ${pro.name} joins ${club.shortName}`,
      text: `${pro.name} has signed for ${club.shortName} — the club of personal rival ${rival.name}. The dressing room will be fascinating. ${rival.name} has already welcomed the new arrival with a raised eyebrow and a very firm handshake.`,
    });
  } else if (clubId === origin.homeClub) {
    addNews(state, {
      type: 'story', tag: 'Hometown Hero',
      title: `Local ${origin.title.replace(/^The /, '').toLowerCase()} signs for ${club.shortName}`,
      text: `You grew up dreaming of this. Today you put on the ${club.colors.primary === '#16161D' ? 'black' : club.shortName} shirt at ${club.stadium} for the first time.`,
    });
  } else {
    addNews(state, {
      type: 'story', tag: 'New Start',
      title: `${pro.name} begins a new chapter at ${club.shortName}`,
      text: `A new city, a new dressing room and a new badge to wear. ${club.stadium} holds ${club.stadiumFact.charAt(0).toLowerCase() + club.stadiumFact.slice(1)}`,
    });
  }
  addNews(state, {
    type: 'rival', tag: 'Personal Rival', title: `Meet your rival: ${rival.name}`,
    text: origin.whyRival,
  });

  return state;
}

// ---------------------------------------------------------------------------
// Info helpers
// ---------------------------------------------------------------------------

export function getCareerFixture(state) {
  return getClubFixture(state.fixtures, state.round, state.pro.clubId);
}

export function getCareerNextInfo(state) {
  const fixture = getCareerFixture(state);
  if (!fixture) return null;
  const isHome = fixture.home === state.pro.clubId;
  const oppId = getOpponent(fixture, state.pro.clubId);
  const opp = CLUBS[oppId];
  const rivalry = getRivalryBetween(state.pro.clubId, oppId);
  const rivalClubId = getRivalClubId(state);
  const isRivalMatch = oppId === rivalClubId && state.pro.clubId !== rivalClubId;
  const rival = getRivalPlayer(state);
  return {
    fixture, isHome, oppId, opp, rivalry, rival,
    isRivalMatch,
    isRivalTeammate: state.pro.clubId === rivalClubId,
    edge: styleEdge(state.pro.styleId, opp.playstyle),
    label: isHome ? `${CLUBS[state.pro.clubId].shortName} vs ${opp.shortName}` : `${opp.shortName} vs ${CLUBS[state.pro.clubId].shortName}`,
  };
}

export function getCareerTable(state) {
  return computeTable(CLUB_IDS, state.fixtures);
}

export function getCareerRoundResults(state, round) {
  return getRoundFixtures(state.fixtures, round).map((f) => ({
    ...f, homeName: CLUBS[f.home].shortName, awayName: CLUBS[f.away].shortName,
  }));
}

export function getProMarketValue(state) {
  const { pro, ratings } = state;
  const ageFactor = pro.age <= 23 ? 1.25 : pro.age <= 28 ? 1.0 : 0.65;
  const base = Math.pow(Math.max(1, pro.ovr - 45), 2) * 2600 + ratings.reputation * 42000;
  return Math.round((base * ageFactor) / 10000) * 10000;
}

export function getCareerMatchSetup(state) {
  const info = getCareerNextInfo(state);
  if (!info) return null;
  const styleLv = getStyleLevel(state.development.styleXP ?? 0);
  const extraBoosts = {};
  if (state.ratings.morale >= 82) {
    for (const k of ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']) extraBoosts[k] = (extraBoosts[k] ?? 0) + 0.5;
  }
  if (state.ratings.condition >= 92) extraBoosts.pace = (extraBoosts.pace ?? 0) + 0.5;
  const userLineup = buildLineup(getSquad(state.pro.clubId), {
    pro: { ...state.pro, isPro: true },
    boosts: extraBoosts,
    proStyleBonus: styleLv.bonus,
  });
  const oppLineup = buildClubLineup(info.oppId);
  const styleLevelBonus = styleLv.bonus;
  const powerMod = (state.ratings.morale - 72) * 0.02 + (state.ratings.reputation - 12) * 0.012 + styleLevelBonus * 0.12;
  return { info, userLineup, oppLineup, styleLevel: styleLv, powerMod, extraBoosts };
}

function normalizeSimResult(sim, { fixtureId, userClubId, oppClubId, isHome }) {
  const gf = isHome ? sim.scoreH : sim.scoreA;
  const ga = isHome ? sim.scoreA : sim.scoreH;
  const goalsFor = sim.goals.filter((g) => g.clubId === userClubId);
  const goalsAgainst = sim.goals.filter((g) => g.clubId === oppClubId);
  const p = sim.stats.possession;
  return {
    fixtureId, oppClubId, isHome, gf, ga, goalsFor, goalsAgainst, simulated: true,
    stats: {
      possession: isHome ? [p[0], p[1]] : [p[1], p[0]],
      shots: isHome ? [...sim.stats.shots] : [sim.stats.shots[1], sim.stats.shots[0]],
      shotsOnTarget: isHome ? [...sim.stats.shotsOnTarget] : [sim.stats.shotsOnTarget[1], sim.stats.shotsOnTarget[0]],
      passAccuracy: isHome ? [...sim.stats.passAccuracy] : [sim.stats.passAccuracy[1], sim.stats.passAccuracy[0]],
      corners: isHome ? [...sim.stats.corners] : [sim.stats.corners[1], sim.stats.corners[0]],
    },
  };
}

export function simulateCareerMatch(state) {
  const setup = getCareerMatchSetup(state);
  if (!setup) return null;
  const { info, userLineup, oppLineup, styleLevel, powerMod } = setup;
  const isHome = info.isHome;
  const pro = state.pro;
  const salt = `car-${state.seed}-${pro.clubId}-${state.season}-${state.round}-${info.fixture.id}`;
  const userCtx = {
    styleId: pro.styleId, familiarity: 58 + styleLevel.level * 6,
    powerMod: powerMod + (pro.ovr - 70) * 0.04,
    seedSalt: salt,
  };
  const oppCtx = {
    styleId: info.opp.playstyle, familiarity: 72,
    powerMod: (info.opp.managerAI.rating - 77) * 0.06,
    seedSalt: salt,
  };
  const sim = simulateMatch({
    homeClub: isHome ? pro.clubId : info.oppId,
    awayClub: isHome ? info.oppId : pro.clubId,
    homeLineup: isHome ? userLineup : oppLineup,
    awayLineup: isHome ? oppLineup : userLineup,
    homeCtx: isHome ? userCtx : oppCtx,
    awayCtx: isHome ? oppCtx : userCtx,
  });
  const base = normalizeSimResult(sim, {
    fixtureId: info.fixture.id, userClubId: pro.clubId, oppClubId: info.oppId, isHome,
  });
  const pg = base.goalsFor.filter((g) => g.playerId === 'pro').length;
  const pa = base.goalsFor.filter((g) => g.assistId === 'pro').length;
  const rng = mulberry32(hashSeed(`pro-sim-${salt}`));
  let rating = 6.2 + (base.gf - base.ga) * 0.11 + pg * 1.15 + pa * 0.62 + (rng() - 0.5) * 0.8;
  if (base.gf > base.ga) rating += 0.22;
  if (pg >= 2) rating = Math.max(rating, 8.3);
  if (pg >= 1 && base.gf > base.ga) rating = Math.max(rating, 7.6);
  rating = round1(clamp(rating, 5.1, 9.9));
  base.pro = {
    rating, goals: pg, assists: pa,
    motm: rating >= 8.1 || (base.gf > base.ga && rating >= 7.7 && rng() < 0.55),
    simulated: true, minutesPlayed: 70,
  };
  return base;
}

// ---------------------------------------------------------------------------
// Post-match processing
// ---------------------------------------------------------------------------

function careerHeadline({ state, info, gf, ga, outcome, proName, pg, pa, rating, isRivalMatch, rival }) {
  const club = CLUBS[state.pro.clubId];
  const opp = info.opp;
  const c = club.shortName;
  const o = opp.shortName;
  const score = `${gf}-${ga}`;
  if (isRivalMatch) {
    if (outcome === 'W') {
      return {
        tag: 'Rival Duel Won',
        title: `${c} ${score} ${o}: ${proName} settles the argument with ${rival.name}`,
        body: `On the night the two names were compared, it was ${proName} who left the pitch smiling. ${rival.name} will not enjoy the back pages tomorrow.`,
      };
    }
    if (outcome === 'D') {
      return {
        tag: 'Rival Duel Drawn',
        title: `${c} ${score} ${o}: no answer yet between ${proName} and ${rival.name}`,
        body: `The personal duel ended level. Both players had their moments; the argument continues to the next meeting.`,
      };
    }
    return {
      tag: 'Rival Duel Lost',
      title: `${o} ${ga}-${gf} ${c}: ${rival.name} takes the bragging rights`,
      body: `${rival.name} will sleep well tonight. ${proName} will not. The next chapter of this rivalry cannot come quickly enough.`,
    };
  }
  if (pg >= 2) {
    return { tag: 'Match Report', title: `${c} ${score} ${o}: ${proName} hits ${pg === 2 ? 'a brace' : 'a hat-trick'}`, body: `${pg} goals from ${proName} and a ${rating.toFixed(1)} rating. The stands are still singing the name.` };
  }
  if (pg === 1 && outcome === 'W') {
    return { tag: 'Match Report', title: `${c} ${score} ${o}: ${proName} makes the difference`, body: `A goal from ${proName} and three points at ${info.isHome ? club.stadium : opp.stadium}. A night to remember.` };
  }
  if (rating >= 8.2) {
    return { tag: 'Match Report', title: `${c} ${score} ${o}: ${proName} runs the show`, body: `A ${rating.toFixed(1)} rating, ${pg} goal${pg === 1 ? '' : 's'} and ${pa} assist${pa === 1 ? '' : 's'}. The scouts in the stand were taking notes.` };
  }
  if (outcome === 'W') return { tag: 'Match Report', title: `${c} ${score} ${o}: ${c} take the points`, body: `A solid team win at ${info.isHome ? club.stadium : opp.stadium}. ${proName} finished with a ${rating.toFixed(1)} rating.` };
  if (outcome === 'D') return { tag: 'Match Report', title: `${c} ${score} ${o}: honours even`, body: `A point apiece. ${proName} will look back at one or two moments that might have changed the night.` };
  return { tag: 'Match Report', title: `${o} ${ga}-${gf} ${c}: ${c} come up short`, body: `A defeat at ${opp.stadium}. ${proName} earned a ${rating.toFixed(1)} rating; the response starts on the training pitch.` };
}

const KEY_ATTRS = {
  ST: ['shooting', 'pace'],
  W: ['dribbling', 'pace'],
  CM: ['passing', 'dribbling'],
  DF: ['defending', 'physical'],
};

export function finalizeCareerRound(state, result) {
  if (state.status !== 'active') return null;
  const fixture = state.fixtures.find((f) => f.id === result.fixtureId) ?? getCareerFixture(state);
  const isHome = fixture.home === state.pro.clubId;
  const oppId = isHome ? fixture.away : fixture.home;
  const opp = CLUBS[oppId];
  const club = CLUBS[state.pro.clubId];
  const playedRound = fixture.round;
  const info = getCareerNextInfo(state);
  const origin = getOrigin(state);
  const rival = getRivalPlayer(state);
  const rivalClubId = origin.rivalClubId;
  const isRivalMatch = oppId === rivalClubId && state.pro.clubId !== rivalClubId;
  const rivalry = getRivalryBetween(state.pro.clubId, oppId);
  const outcome = result.gf > result.ga ? 'W' : result.gf === result.ga ? 'D' : 'L';
  const rng = mulberry32(hashSeed(`car-round-${state.seed}-${state.pro.clubId}-${state.season}-${playedRound}`));

  // 1. Record user fixture.
  if (isHome) recordFixtureResult(state.fixtures, fixture.id, result.gf, result.ga);
  else recordFixtureResult(state.fixtures, fixture.id, result.ga, result.gf);

  // 2. Simulate all other fixtures.
  const otherResults = simulateOtherFixtures({
    fixtures: state.fixtures, round: playedRound, skipClubIds: [state.pro.clubId],
    season: `${state.seed}-${state.season}`,
  });
  for (const other of otherResults) {
    recordFixtureResult(state.fixtures, other.fixtureId, other.scoreH, other.scoreA);
  }

  // 3. Scorers across the round.
  addScorers(state.scorers, [...result.goalsFor, ...result.goalsAgainst, ...otherResults.flatMap((o) => o.goals)]);

  // 4. Rival's round.
  let rivalGoals = 0;
  let rivalAssists = 0;
  let rivalRating;
  let rivalLine;
  if (rivalClubId === state.pro.clubId) {
    rivalGoals = result.goalsFor.filter((g) => g.playerId === rival.id).length;
    rivalAssists = result.goalsFor.filter((g) => g.assistId === rival.id).length;
    rivalRating = 6.3 + (result.gf - result.ga) * 0.1 + rivalGoals * 1.1 + rivalAssists * 0.55 + (rng() - 0.5) * 0.9;
    rivalLine = rivalGoals > 0
      ? `${rival.name} scored for your own team too — the competition for the headlines is on.`
      : `Your teammate ${rival.name} rated ${round1(clamp(rivalRating, 5, 9.9)).toFixed(1)} in the same shirt.`;
  } else if (rivalClubId === oppId) {
    rivalGoals = result.goalsAgainst.filter((g) => g.playerId === rival.id).length;
    rivalAssists = result.goalsAgainst.filter((g) => g.assistId === rival.id).length;
    rivalRating = 6.25 + (result.ga - result.gf) * 0.1 + rivalGoals * 1.15 + rivalAssists * 0.6 + (rng() - 0.5) * 0.9;
    rivalLine = `${rival.name} ${rivalGoals > 0 ? `scored ${rivalGoals}` : 'did not score'} against you${rivalAssists ? ` and added ${rivalAssists} assist${rivalAssists === 1 ? '' : 's'}` : ''}.`;
  } else {
    const rivalFixture = state.fixtures.find((f) => f.round === playedRound && (f.home === rivalClubId || f.away === rivalClubId));
    const rivalSim = otherResults.find((o) => o.fixtureId === rivalFixture?.id);
    if (rivalFixture && rivalSim) {
      rivalGoals = rivalSim.goals.filter((g) => g.playerId === rival.id).length;
      rivalAssists = rivalSim.goals.filter((g) => g.assistId === rival.id).length;
      const rs = rivalFixture.home === rivalClubId ? rivalSim.scoreH : rivalSim.scoreA;
      const rc = rivalFixture.home === rivalClubId ? rivalSim.scoreA : rivalSim.scoreH;
      rivalRating = 6.2 + (rs - rc) * 0.1 + rivalGoals * 1.1 + rivalAssists * 0.55 + (rng() - 0.5) * 0.9;
      rivalLine = `${rival.name}'s ${CLUBS[rivalClubId].shortName} ${rs > rc ? 'won' : rs === rc ? 'drew' : 'lost'} ${Math.max(rs, rc)}-${Math.min(rs, rc)}. ${rivalGoals > 0 ? `He scored ${rivalGoals}.` : 'He did not score.'}`;
    } else {
      rivalGoals = 0; rivalAssists = 0;
      rivalRating = 6.4 + (rng() - 0.5) * 0.6;
      rivalLine = `${rival.name} had a quiet round.`;
    }
  }
  rivalRating = round1(clamp(rivalRating, 5.0, 9.9));
  state.rivalStats.season.apps++;
  state.rivalStats.season.goals += rivalGoals;
  state.rivalStats.season.assists += rivalAssists;
  state.rivalStats.season.ratingSum += rivalRating;
  state.rivalStats.career.apps++;
  state.rivalStats.career.goals += rivalGoals;
  state.rivalStats.career.assists += rivalAssists;
  state.rivalStats.career.ratingSum += rivalRating;

  // 5. Pro performance.
  const proGoals = result.pro?.goals ?? result.goalsFor.filter((g) => g.playerId === 'pro').length;
  const proAssists = result.pro?.assists ?? result.goalsFor.filter((g) => g.assistId === 'pro').length;
  const rating = round1(clamp(result.pro?.rating ?? 6.5, 4.5, 10));
  const motm = !!result.pro?.motm;
  const previousAvg = seasonAvg(state);
  const beforeLevel = getStyleLevel(state.development.styleXP).level;
  const before = {
    reputation: state.ratings.reputation,
    fans: state.ratings.fans,
    morale: state.ratings.morale,
    condition: state.ratings.condition,
    chapter: state.chapter,
  };

  // 6. Season and career totals.
  for (const block of [state.stats, state.careerTotals]) {
    block.apps++;
    block.goals += proGoals;
    block.assists += proAssists;
    block.ratingSum += rating;
    if (motm) block.motm++;
    if (outcome === 'W') block.wins++;
    else if (outcome === 'D') block.draws++;
    else block.losses++;
  }

  // 7. Rewards and rating movement.
  const win = outcome === 'W';
  const sp = 1 + (win ? 1 : 0) + (rating >= 7.5 ? 1 : 0) + (proGoals > 0 ? 1 : 0) + (motm ? 1 : 0);
  const xpGain = Math.round(rating * 14 + proGoals * 30 + proAssists * 18 + (win ? 15 : 0));
  const styleGain = Math.round(rating * 7 + proGoals * 14 + proAssists * 8 + (win ? 10 : 0) + (rivalry ? 6 : 0) + (isRivalMatch ? 8 : 0));
  state.development.skillPoints += sp;
  state.development.xp += xpGain;
  state.development.styleXP += styleGain;
  const afterLevelObj = getStyleLevel(state.development.styleXP);
  if (afterLevelObj.level > beforeLevel) {
    state.development.styleLevel = afterLevelObj.level;
    addNews(state, {
      type: 'development', tag: 'Playstyle Evolved',
      title: `${styleName(state.pro.styleId)} mastery: ${afterLevelObj.name}`,
      text: `Your command of ${PLAYSTYLES[state.pro.styleId].title} has grown. You now get a +${afterLevelObj.bonus} boost to ${PLAYSTYLES[state.pro.styleId].boosts.map((k) => k[0].toUpperCase() + k.slice(1)).join(' and ')} — the badge "${PLAYSTYLES[state.pro.styleId].masterBadge}" is getting closer.`,
    });
  }

  const repDelta = (win ? 2 : outcome === 'D' ? 0.5 : -0.5) + proGoals * 2.2 + proAssists * 1.2 + (rating >= 8 ? 2 : 0) + (isRivalMatch ? (win ? 2.5 : outcome === 'D' ? 0.5 : -0.5) : 0);
  const fansDelta = (win ? 3 : outcome === 'D' ? 1 : -0.5) + proGoals * 2 + (rating >= 7.8 ? 2 : 0) + (isRivalMatch ? (win ? 2 : -1) : 0);
  let moraleDelta = win ? 6 : outcome === 'D' ? 1 : -5;
  moraleDelta += (rating - 6.5) * 2 + proGoals * 2;
  if (motm) moraleDelta += 3;
  const fatigue = (state.pro.role === 'MID' ? 20 : state.pro.role === 'DEF' ? 17 : 18) + (proGoals > 0 ? 1 : 0);
  const conditionDelta = 25 - fatigue + (win ? 2 : 0);
  state.ratings.reputation = clamp(state.ratings.reputation + repDelta, 0, 100);
  state.ratings.fans = clamp(state.ratings.fans + fansDelta, 0, 100);
  state.ratings.morale = clamp(state.ratings.morale + moraleDelta, 10, 100);
  state.ratings.condition = clamp(state.ratings.condition + conditionDelta, 35, 100);

  // 8. Chapters & milestones.
  let newChapter = state.chapter;
  if (state.careerTotals.apps >= 1) newChapter = Math.max(newChapter, 1);
  if (isRivalMatch || state.milestones.facedRival || state.careerTotals.goals >= 2) newChapter = Math.max(newChapter, 2);
  const unlockedChapter = newChapter > state.chapter ? newChapter : null;
  if (unlockedChapter !== null) {
    state.chapter = unlockedChapter;
    const ch = origin.chapters[unlockedChapter];
    if (ch) addNews(state, { type: 'backstory', tag: 'New Chapter', title: ch.title, text: ch.text });
  }

  const newMilestones = [];
  const unlockMilestone = (key, tag, title, text) => {
    if (!state.milestones[key]) {
      state.milestones[key] = true;
      newMilestones.push({ key, tag, title, text });
      addNews(state, { type: 'milestone', tag, title, text });
    }
  };
  unlockMilestone('debut', 'Milestone', `${state.pro.name} makes senior debut`,
    `The first of many. You wore the ${club.shortName} shirt at ${isHome ? club.stadium : opp.stadium} and played ${result.pro?.minutesPlayed ?? 70} minutes.`);
  if (proGoals > 0) unlockMilestone('firstGoal', 'Milestone', `First senior goal for ${state.pro.name}`,
    `It came against ${opp.shortName}. You will remember the noise for the rest of your life.`);
  if (proAssists > 0) unlockMilestone('firstAssist', 'Milestone', `First senior assist for ${state.pro.name}`,
    `A pass that became a goal against ${opp.shortName}. The first of many.`);
  if (motm) unlockMilestone('firstMotm', 'Milestone', `Man of the Match: ${state.pro.name}`,
    `Your ${rating.toFixed(1)} rating against ${opp.shortName} earned you the sponsor's bottle and the back-page headline.`);
  if (isRivalMatch) {
    unlockMilestone('facedRival', 'Rival Watch', `First duel with ${rival.name}`,
      `You shared a pitch with ${rival.name} of ${opp.shortName}. The personal scoreboard is now live.`);
    if (win) {
      unlockMilestone('rivalDuelWin', 'Rival Watch', `You beat ${rival.name} on the night`,
        `${club.shortName} ${result.gf}-${result.ga} ${opp.shortName}. Round one of the personal rivalry goes to you.`);
    }
  }
  if (rivalry && win && !state.milestones.derbyWin) {
    unlockMilestone('derbyWin', 'Derby Joy', `${rivalry.name} glory`,
      `${club.shortName} won ${rivalry.name} ${result.gf}-${result.ga}. The streets of ${club.city} will be loud tonight.`);
  }

  // 9. Headline and review.
  const headline = careerHeadline({
    state, info: { opp, isHome }, gf: result.gf, ga: result.ga, outcome,
    proName: state.pro.name, pg: proGoals, pa: proAssists, rating, isRivalMatch, rival,
  });
  addNews(state, { type: outcome === 'W' ? 'win' : outcome === 'D' ? 'draw' : 'loss', tag: headline.tag, title: headline.title, text: headline.body });

  const tableAfter = computeTable(CLUB_IDS, state.fixtures);
  const row = getClubPosition(tableAfter, state.pro.clubId);
  const review = {
    simulated: !!result.simulated,
    round: playedRound,
    season: state.season,
    fixtureId: fixture.id,
    oppId, oppName: opp.name, oppShort: opp.shortName, oppCode: opp.code,
    clubId: state.pro.clubId, isHome, gf: result.gf, ga: result.ga, outcome,
    goalsFor: result.goalsFor, goalsAgainst: result.goalsAgainst, stats: result.stats,
    rivalry: rivalry ? { id: rivalry.id, name: rivalry.name } : null,
    headline,
    pro: { rating, goals: proGoals, assists: proAssists, motm, minutes: result.pro?.minutesPlayed ?? 70 },
    deltas: {
      sp, xp: xpGain, styleXP: styleGain,
      reputation: round1(state.ratings.reputation - before.reputation),
      fans: round1(state.ratings.fans - before.fans),
      morale: round1(state.ratings.morale - before.morale),
      condition: round1(state.ratings.condition - before.condition),
    },
    newStyleLevel: afterLevelObj.level > beforeLevel ? afterLevelObj : null,
    unlockedChapter,
    newMilestones,
    rivalLine: { text: rivalLine, goals: rivalGoals, assists: rivalAssists, rating: rivalRating, isRivalMatch },
    tableRow: row,
    seasonAvg: state.stats.apps > 0 ? round1(state.stats.ratingSum / state.stats.apps) : 0,
    previousAvg: round1(previousAvg),
  };
  state.lastReview = review;

  if (state.status === 'active') {
    if (playedRound >= CAREER_ROUNDS) {
      const seasonReview = finishCareerSeason(state);
      review.seasonEnd = seasonReview;
    } else {
      state.round = playedRound + 1;
      const dec = CAREER_DECISIONS.find((d) => d.afterRound === playedRound && !state.decisionsSeen.includes(d.id));
      if (dec) state.pendingDecision = { ...dec };
    }
  }
  return review;
}

// ---------------------------------------------------------------------------
// Decisions, development and transfers
// ---------------------------------------------------------------------------

export function resolveCareerDecision(state, optionIndex) {
  const pending = state.pendingDecision;
  if (!pending) return null;
  const option = pending.options[optionIndex];
  if (!option) return null;
  const fx = option.effects ?? {};
  const keyAttrs = KEY_ATTRS[state.pro.position] ?? KEY_ATTRS.CM;
  const beforeLevel = getStyleLevel(state.development.styleXP).level;
  if (fx.reputation) state.ratings.reputation = clamp(state.ratings.reputation + fx.reputation, 0, 100);
  if (fx.fans) state.ratings.fans = clamp(state.ratings.fans + fx.fans, 0, 100);
  if (fx.morale) state.ratings.morale = clamp(state.ratings.morale + fx.morale, 10, 100);
  if (fx.condition) state.ratings.condition = clamp(state.ratings.condition + fx.condition, 35, 100);
  if (fx.styleXP) state.development.styleXP += fx.styleXP;
  if (fx.skillPoints) state.development.skillPoints += fx.skillPoints;
  const attrChanges = {};
  if (fx.attrs) {
    for (const [rawKey, val] of Object.entries(fx.attrs)) {
      const key = rawKey === 'key1' ? keyAttrs[0] : rawKey === 'key2' ? keyAttrs[1] : rawKey;
      if (!(key in state.pro.attrs)) continue;
      state.pro.attrs[key] = clampAttr(state.pro.attrs[key] + val, 25, 99);
      attrChanges[key] = (attrChanges[key] ?? 0) + val;
    }
    state.pro.ovr = computeOvr(state.pro.attrs, state.pro.role);
  }
  const afterLevel = getStyleLevel(state.development.styleXP);
  if (afterLevel.level > beforeLevel) state.development.styleLevel = afterLevel.level;
  state.decisionsSeen.push(pending.id);
  addNews(state, {
    type: 'story', tag: 'Career Decision', title: `${pending.kicker}: ${option.label}`,
    text: option.outcome,
  });
  state.pendingDecision = null;
  return { ...option, attrChanges, styleLevelUp: afterLevel.level > beforeLevel ? afterLevel : null };
}

export function upgradeProAttribute(state, key) {
  if (!(key in state.pro.attrs)) return { ok: false, msg: 'Unknown attribute.' };
  if (state.development.skillPoints <= 0) return { ok: false, msg: 'No attribute points left. Play matches to earn more.' };
  if (state.pro.attrs[key] >= 99) return { ok: false, msg: 'That attribute is already maxed out.' };
  const candidate = { ...state.pro.attrs, [key]: state.pro.attrs[key] + 1 };
  const newOvr = computeOvr(candidate, state.pro.role);
  if (state.pro.ovr >= state.pro.potential) {
    return { ok: false, msg: 'You have reached your current potential. Strong performances can raise it.' };
  }
  if (newOvr > state.pro.potential) {
    return { ok: false, msg: 'That upgrade would pass your potential ceiling. Raise your potential first.' };
  }
  state.pro.attrs = candidate;
  state.pro.ovr = newOvr;
  state.development.skillPoints--;
  return { ok: true, msg: `${key[0].toUpperCase() + key.slice(1)} upgraded. Overall ${state.pro.ovr}.` };
}

// ---------------------------------------------------------------------------
// End of season
// ---------------------------------------------------------------------------

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function generateOffers(state, seasonSummary) {
  const { pro, ratings } = state;
  const clubNow = CLUBS[pro.clubId];
  const rivalClubId = getRivalClubId(state);
  const contributions = seasonSummary.contributions;
  const avg = seasonSummary.avgRating;
  const interest = ratings.reputation * 0.5 + avg * 7.5 + contributions * 2.4 + (seasonSummary.position <= 3 ? 5 : 0) + (pro.potential - 80) * 0.3 + (seasonSummary.awards.goldenBoot ? 5 : 0) + (seasonSummary.targetMet ? 3 : 0);
  const offers = [];
  for (const id of CLUB_IDS) {
    if (id === pro.clubId) continue;
    const club = CLUBS[id];
    let need = (club.prestige - 64) * 4.4 + (club.prestige > clubNow.prestige ? 6 : -3);
    if (id === rivalClubId) need -= 12;
    if (id === getOrigin(state).homeClub) need -= 5;
    if (interest < need) continue;
    const wage = Math.round((Math.pow(pro.ovr, 2) * 1.85 * (club.prestige / 74)) / 100) * 100;
    const bonus = Math.round((ratings.reputation * 900 + pro.ovr * 450) / 100) * 100;
    let reason;
    if (id === rivalClubId) reason = 'A shock move across the rivalry. The back pages would melt.';
    else if (id === getOrigin(state).homeClub) reason = 'A return home. The story writes itself.';
    else if (club.prestige > clubNow.prestige) reason = 'A step up to a bigger stage and a bigger wage.';
    else reason = 'A fresh start and a team built around you.';
    offers.push({ clubId: id, wage, bonus, prestige: club.prestige, reason, interest: Math.round(interest) });
  }
  offers.sort((a, b) => b.prestige - a.prestige || b.wage - a.wage);
  return offers.slice(0, 3);
}

export function finishCareerSeason(state) {
  const table = computeTable(CLUB_IDS, state.fixtures);
  const row = getClubPosition(table, state.pro.clubId);
  const club = CLUBS[state.pro.clubId];
  const pos = row.pos;
  const championId = table[0].clubId;
  const stats = state.stats;
  const avg = stats.apps > 0 ? stats.ratingSum / stats.apps : 0;
  const contributions = stats.goals + stats.assists;
  const target = state.seasonTarget;
  const targetMet = stats.apps > 0 && contributions >= target.contributions && avg >= target.rating;

  const rivalAvg = rivalSeasonAvg(state);
  const rivalContrib = state.rivalStats.season.goals + state.rivalStats.season.assists;
  const myScore = contributions + avg * 2;
  const rivalScore = rivalContrib + rivalAvg * 2;
  const rivalEdge = myScore > rivalScore + 0.05 ? 'you' : rivalScore > myScore + 0.05 ? 'rival' : 'level';

  let extraSP = 0, potentialGain = 0;
  if (targetMet) {
    extraSP += 3;
    state.development.skillPoints += 3;
    state.ratings.reputation = clamp(state.ratings.reputation + 5, 0, 100);
    state.ratings.fans = clamp(state.ratings.fans + 5, 0, 100);
  }
  if (stats.apps >= 6 && (avg >= 7.15 || targetMet) && state.pro.potential < 95) {
    potentialGain = 1;
    state.pro.potential = clamp(state.pro.potential + 1, 0, 95);
  }

  const allScorers = topScorers(state.scorers, 50);
  const topGoals = allScorers.length ? allScorers[0].goals : 0;
  const myScorerRow = allScorers.find((s) => s.playerId === 'pro');
  const goldenBoot = !!myScorerRow && myScorerRow.goals >= topGoals && myScorerRow.goals > 0;
  const teamPOTY = stats.apps >= 6 && avg >= 7.25;
  const champion = pos === 1;
  const awards = { goldenBoot, teamPOTY, champion, topScorer: allScorers[0] ?? null };

  const seasonSummary = {
    season: state.season, position: pos, points: row.pts, avgRating: round1(avg), contributions, targetMet, awards,
  };
  const offers = generateOffers(state, seasonSummary);
  state.transferOffers = offers;

  let verdict;
  if (champion) verdict = `Champion! ${club.shortName} finish top of the Poly League and you have a winner's medal.`;
  else if (pos <= 3) verdict = `A top-three finish with ${club.shortName}. The club is dreaming bigger.`;
  else if (pos <= 6) verdict = `A respectable ${ordinal(pos)}-place finish. Next season, push higher.`;
  else verdict = `A tough season in the league, but your own story is only getting started.`;

  if (goldenBoot) verdict += ` You share the Golden Boot with ${topGoals} goal${topGoals === 1 ? '' : 's'}.`;
  if (teamPOTY) verdict += ' Your team-mates voted you Player of the Season.';

  const review = {
    season: state.season,
    clubId: state.pro.clubId,
    clubName: club.name,
    position: pos, points: row.pts, played: row.played, won: row.won, drawn: row.drawn, lost: row.lost,
    gf: row.gf, ga: row.ga, gd: row.gd,
    championId, championName: CLUBS[championId].name,
    avgRating: round1(avg), contributions, targetMet, target: { ...target },
    extraSP, potentialGain, awards, offers,
    rival: {
      playerId: getRivalPlayer(state).id, name: getRivalPlayer(state).name,
      goals: state.rivalStats.season.goals, assists: state.rivalStats.season.assists,
      avgRating: round1(rivalAvg), edge: rivalEdge,
      note: rivalEdge === 'you'
        ? `You beat ${getRivalPlayer(state).name} on the personal scoreboard this season.`
        : rivalEdge === 'rival'
          ? `${getRivalPlayer(state).name} edged the personal battle this season. Next year is yours.`
          : `You and ${getRivalPlayer(state).name} finished level. The rivalry is perfectly poised.`,
    },
    stats: { ...state.stats },
    verdict, table, topScorers: allScorers.slice(0, 5),
    contract: { wage: state.pro.wage },
  };
  state.seasonReview = review;
  state.lastSeasonReview = review;
  state.status = 'season-end';
  state.history.push({
    season: state.season, clubId: state.pro.clubId, position: pos, points: row.pts,
    goals: stats.goals, assists: stats.assists, avgRating: round1(avg),
    championId, targetMet, awards, rivalEdge,
  });
  addNews(state, {
    type: 'season', tag: 'Season Review',
    title: `Season ${state.season}: ${ordinal(pos)} with ${club.shortName}`,
    text: `${verdict} Your final average rating was ${round1(avg).toFixed(2)} across ${stats.apps} appearance${stats.apps === 1 ? '' : 's'}, with ${stats.goals} goal${stats.goals === 1 ? '' : 's'} and ${stats.assists} assist${stats.assists === 1 ? '' : 's'}.`,
  });
  return review;
}

/** Accept an offer (or stay) and roll into the next season. */
export function startNextCareerSeason(state, chosenClubId = null) {
  if (state.status !== 'season-end') return false;
  const oldReview = state.seasonReview;
  const origin = getOrigin(state);
  const currentClubId = state.pro.clubId;
  let moved = false;
  if (chosenClubId && chosenClubId !== currentClubId) {
    const offer = (state.transferOffers ?? []).find((o) => o.clubId === chosenClubId);
    if (!offer) return false;
    const newClub = CLUBS[chosenClubId];
    state.pro.previousClubId = currentClubId;
    state.pro.clubId = chosenClubId;
    state.pro.number = pickProNumber(chosenClubId, state.pro.position);
    state.pro.wage = offer.wage;
    moved = true;
    state.ratings.fans = clamp(Math.max(12, state.ratings.fans * 0.4), 8, 60);
    state.ratings.reputation = clamp(state.ratings.reputation + (newClub.prestige > CLUBS[currentClubId].prestige ? 4 : 1), 0, 100);
    addNews(state, {
      type: 'transfer', tag: 'Transfer Complete',
      title: `${state.pro.name} signs for ${newClub.name}`,
      text: `A new chapter begins at ${newClub.stadium}. ${offer.reason} Shirt number ${state.pro.number} is waiting.`,
    });
  } else {
    state.ratings.fans = clamp(state.ratings.fans + 4, 0, 100);
    addNews(state, {
      type: 'transfer', tag: 'Staying Put',
      title: `${state.pro.name} commits to ${CLUBS[currentClubId].shortName}`,
      text: `The fans sing your name and the project continues. A loyalty bonus lands in your account and the club builds around you.`,
    });
  }

  state.season++;
  state.round = 1;
  state.seed = state.seed + 17;
  state.fixtures = generateFixtures(CLUB_IDS, state.seed + state.season * 137);
  state.scorers = {};
  state.stats = newStats();
  state.rivalStats.season = newRivalStats();
  state.ratings.morale = 78;
  state.ratings.condition = 100;
  state.seasonTarget = {
    contributions: POSITIONS[state.pro.position]?.targetContributions ?? 5,
    rating: 7.0,
  };
  state.decisionsSeen = [];
  state.pendingDecision = null;
  state.lastReview = null;
  state.lastSeasonReview = oldReview;
  state.seasonReview = null;
  state.transferOffers = [];
  state.status = 'active';
  state.pro.age++;
  // Age catches up with every pro: from 30 the legs go first.
  if (state.pro.age >= 30) {
    const drop = state.pro.age >= 34 ? 2 : 1;
    state.pro.attrs.pace = clampAttr(state.pro.attrs.pace - drop, 30, 99);
    state.pro.attrs.physical = clampAttr(state.pro.attrs.physical - drop, 30, 99);
    state.pro.ovr = computeOvr(state.pro.attrs, state.pro.role);
  }
  addNews(state, {
    type: 'welcome', tag: `Season ${state.season}`,
    title: `Season ${state.season} begins with ${CLUBS[state.pro.clubId].shortName}`,
    text: `Fresh fixtures, fresh targets. The board, the fans and ${getRivalPlayer(state).name} are all watching.${moved ? ' New badge, same ambition.' : ''}`,
  });
  return true;
}

export { STYLE_LEVELS, nextStyleLevel, getStyleLevel, getProEffectiveAttrs, styleEdge, getClubRivalry };
