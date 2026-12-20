// Fixture generation, league tables and the fast match simulation used for
// background fixtures and for "Sim Match" in the career modes.

import { CLUB_IDS, CLUBS } from '../data/clubs.js';
import { PLAYSTYLES, getStyleEngine, styleEdge } from '../data/playstyles.js';
import { getPlayerById, getSquad, computeOvr } from '../data/players.js';
import { buildClubLineup } from './lineup.js';
import { mulberry32, hashSeed, clamp, shuffle, pick, randInt } from './rng.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

export function generateFixtures(clubIds = CLUB_IDS, seed = 1) {
  const rng = mulberry32(hashSeed(`fixtures-${seed}`));
  const arr = shuffle([...clubIds], rng);
  const n = arr.length;
  const fixed = arr[0];
  const rot = arr.slice(1);
  const firstHalf = [];

  for (let r = 0; r < n - 1; r++) {
    const round = [];
    // fixed vs rotating[0], alternating venue
    const opponent = rot[0];
    round.push(r % 2 === 0 ? { home: fixed, away: opponent } : { home: opponent, away: fixed });
    for (let i = 1; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      round.push((r + i) % 2 === 0 ? { home: a, away: b } : { home: b, away: a });
    }
    firstHalf.push(round);
    rot.unshift(rot.pop());
  }

  const secondHalf = firstHalf.map((round) => round.map((m) => ({ home: m.away, away: m.home })));
  const allRounds = [...firstHalf, ...secondHalf];
  const fixtures = [];
  allRounds.forEach((round, ri) => {
    // Shuffle match order inside a round so the user's fixture is not always first.
    const ordered = shuffle(round, rng);
    ordered.forEach((m, mi) => {
      fixtures.push({
        id: `s${seed}-r${ri + 1}-m${mi + 1}`,
        round: ri + 1,
        home: m.home,
        away: m.away,
        played: false,
        scoreH: null,
        scoreA: null,
      });
    });
  });
  return fixtures;
}

export function totalRounds(clubIds = CLUB_IDS) {
  return (clubIds.length - 1) * 2;
}

export function getClubFixture(fixtures, round, clubId) {
  return fixtures.find((f) => f.round === round && (f.home === clubId || f.away === clubId)) ?? null;
}

export function getRoundFixtures(fixtures, round) {
  return fixtures.filter((f) => f.round === round);
}

export function getNextFixture(fixtures, round, clubId) {
  return getClubFixture(fixtures, round, clubId);
}

export function isHomeFixture(fixture, clubId) {
  return fixture?.home === clubId;
}

export function getOpponent(fixture, clubId) {
  if (!fixture) return null;
  return fixture.home === clubId ? fixture.away : fixture.home;
}

export function recordFixtureResult(fixtures, fixtureId, scoreH, scoreA) {
  const fx = fixtures.find((f) => f.id === fixtureId);
  if (!fx) return null;
  fx.played = true;
  fx.scoreH = scoreH;
  fx.scoreA = scoreA;
  return fx;
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

export function computeTable(clubIds, fixtures) {
  const rows = new Map();
  for (const id of clubIds) {
    rows.set(id, {
      clubId: id, played: 0, won: 0, drawn: 0, lost: 0,
      gf: 0, ga: 0, gd: 0, pts: 0, form: [],
    });
  }
  const played = fixtures.filter((f) => f.played).sort((a, b) => a.round - b.round);
  for (const f of played) {
    const h = rows.get(f.home);
    const a = rows.get(f.away);
    if (!h || !a) continue;
    h.played++; a.played++;
    h.gf += f.scoreH; h.ga += f.scoreA;
    a.gf += f.scoreA; a.ga += f.scoreH;
    if (f.scoreH > f.scoreA) { h.won++; h.pts += 3; a.lost++; h.form.push('W'); a.form.push('L'); }
    else if (f.scoreH < f.scoreA) { a.won++; a.pts += 3; h.lost++; h.form.push('L'); a.form.push('W'); }
    else { h.drawn++; a.drawn++; h.pts++; a.pts++; h.form.push('D'); a.form.push('D'); }
  }
  const out = [...rows.values()].map((r) => ({ ...r, gd: r.gf - r.ga, form: r.form.slice(-5) }));
  out.sort((a, b) =>
    b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.clubId.localeCompare(b.clubId));
  out.forEach((r, i) => { r.pos = i + 1; });
  return out;
}

export function getClubPosition(table, clubId) {
  return table.find((r) => r.clubId === clubId) ?? null;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function poisson(lambda, rng) {
  let L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return Math.min(k - 1, 7);
}

export function lineupPower(lineup) {
  let sum = 0;
  let wsum = 0;
  for (const p of lineup) {
    const w = p.role === 'GK' ? 0.78 : p.role === 'DEF' ? 0.95 : p.role === 'MID' ? 1.02 : 1.08;
    sum += (p.ovr ?? computeOvr(p.attrs, p.role)) * w;
    wsum += w;
  }
  return wsum > 0 ? sum / wsum : 70;
}

function weightedPlayer(list, weightFn, rng) {
  const weights = list.map(weightFn);
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i];
  }
  return list[list.length - 1];
}

function scorerWeight(p, styleId) {
  const base = p.role === 'FWD' ? 4.4 : p.role === 'MID' ? 2.0 : p.role === 'DEF' ? 0.42 : 0.02;
  const styleBonus = styleId === 'lowblock' && p.role === 'DEF' ? 0.2 : styleId === 'wing' && p.role === 'FWD' ? 0.5 : 0;
  return base + styleBonus + ((p.attrs.shooting ?? 55) - 60) * 0.035;
}

function assistWeight(p, scorer) {
  if (p.id === scorer.id) return 0;
  const base = p.role === 'MID' ? 3.2 : p.role === 'FWD' ? 2.2 : p.role === 'DEF' ? 1.0 : 0.15;
  const styleBonus = p.role === 'FWD' && p.attrs.pace > 84 ? 0.6 : 0;
  return base + styleBonus + ((p.attrs.passing ?? 55) - 60) * 0.03;
}

/**
 * Simulate one match. Context objects accept:
 *  styleId, familiarity (0-100), powerMod (flat OVR boost), goalsMod, attackBoost, defenceBoost
 */
export function simulateMatch({
  homeClub, awayClub, homeLineup, awayLineup,
  homeCtx = {}, awayCtx = {}, friendly = false,
}) {
  const homeId = typeof homeClub === 'string' ? homeClub : homeClub.id;
  const awayId = typeof awayClub === 'string' ? awayClub : awayClub.id;
  const hc = CLUBS[homeId];
  const ac = CLUBS[awayId];
  const hStyle = homeCtx.styleId ?? hc.playstyle;
  const aStyle = awayCtx.styleId ?? ac.playstyle;
  const edge = styleEdge(hStyle, aStyle);
  const seedKey = `${homeId}-${awayId}-${homeCtx.seedSalt ?? ''}-${awayCtx.seedSalt ?? ''}-${Math.round((homeCtx.familiarity ?? 70))}-${Math.round((awayCtx.familiarity ?? 70))}`;
  const rng = mulberry32(hashSeed(seedKey));

  const hFam = (homeCtx.familiarity ?? 70) - 70;
  const aFam = (awayCtx.familiarity ?? 70) - 70;
  const homePower = lineupPower(homeLineup) + (friendly ? 0 : 1.15) + hFam * 0.028 + edge * 1.6 + (homeCtx.powerMod ?? 0);
  const awayPower = lineupPower(awayLineup) + aFam * 0.028 - edge * 1.6 + (awayCtx.powerMod ?? 0);

  const diff = homePower - awayPower;
  const lambdaH = clamp(1.58 + diff * 0.072 + (homeCtx.goalsMod ?? 0), 0.25, 3.7);
  const lambdaA = clamp(1.28 - diff * 0.072 + (awayCtx.goalsMod ?? 0), 0.2, 3.5);
  const scoreH = poisson(lambdaH, rng);
  const scoreA = poisson(lambdaA, rng);

  const goals = [];
  const addGoals = (lineup, count, clubId, styleId, otherLineup) => {
    for (let i = 0; i < count; i++) {
      const scorer = weightedPlayer(lineup, (p) => scorerWeight(p, styleId), rng);
      let assistId = null;
      if (rng() < 0.72) {
        const assist = weightedPlayer(lineup, (p) => assistWeight(p, scorer), rng);
        assistId = assist.id;
      }
      goals.push({
        clubId,
        playerId: scorer.id,
        playerName: scorer.name,
        assistId,
        assistName: assistId ? (lineup.find((p) => p.id === assistId)?.name ?? null) : null,
        minute: randInt(3, 89, rng),
      });
    }
  };
  addGoals(homeLineup, scoreH, homeId, hStyle, awayLineup);
  addGoals(awayLineup, scoreA, awayId, aStyle, homeLineup);
  goals.sort((a, b) => a.minute - b.minute);

  // Stats
  const posHome = Math.round(clamp(
    50 + edge * 4 + diff * 1.15 + (hFam - aFam) * 0.06 + (rng() * 2 - 1) * 5,
    30, 70,
  ));
  const shotsH = Math.min(28, Math.max(scoreH + 2, Math.round(scoreH * 2.6 + 4.5 + getStyleEngine(hStyle).shotBias * 2.4 + (rng() * 2 - 1) * 2.5 + diff * 0.25)));
  const shotsA = Math.min(28, Math.max(scoreA + 2, Math.round(scoreA * 2.6 + 3.8 + getStyleEngine(aStyle).shotBias * 2.4 + (rng() * 2 - 1) * 2.5 - diff * 0.25)));
  const sotH = Math.min(shotsH, Math.max(scoreH, scoreH + randInt(0, Math.max(1, Math.min(5, shotsH - scoreH)), rng)));
  const sotA = Math.min(shotsA, Math.max(scoreA, scoreA + randInt(0, Math.max(1, Math.min(5, shotsA - scoreA)), rng)));
  const passBase = (styleId) => {
    const s = getStyleEngine(styleId);
    return clamp(Math.round(79 - s.direct * 12 - s.passRisk * 7 + s.passLength * 0 + (s.passLength < 0.6 ? 8 : 0) + (rng() * 4 - 2)), 62, 93);
  };
  const stats = {
    possession: [posHome, 100 - posHome],
    shots: [shotsH, shotsA],
    shotsOnTarget: [sotH, sotA],
    passAccuracy: [passBase(hStyle), passBase(aStyle)],
    corners: [randInt(1, 7, rng), randInt(1, 7, rng)],
  };

  return {
    scoreH, scoreA, goals, stats,
    homeId, awayId,
    homeStyle: hStyle, awayStyle: aStyle,
  };
}

/** Simulate all fixtures in a round except those involving skipClubId. */
export function simulateOtherFixtures({ fixtures, round, skipClubIds = [], season = 1 }) {
  const skip = new Set([].concat(skipClubIds));
  const results = [];
  for (const fx of fixtures.filter((f) => f.round === round && !f.played)) {
    if (skip.has(fx.home) || skip.has(fx.away)) continue;
    const rngSalt = `bg-${season}-${fx.round}-${fx.id}`;
    const homeCtx = { styleId: CLUBS[fx.home].playstyle, familiarity: 72, seedSalt: rngSalt };
    const awayCtx = { styleId: CLUBS[fx.away].playstyle, familiarity: 72, seedSalt: rngSalt };
    const homeLineup = buildClubLineup(fx.home);
    const awayLineup = buildClubLineup(fx.away);
    const sim = simulateMatch({
      homeClub: fx.home, awayClub: fx.away,
      homeLineup, awayLineup, homeCtx, awayCtx,
    });
    results.push({ fixtureId: fx.id, ...sim });
  }
  return results;
}

/** All fixtures for one club in a season, with results attached. */
export function getClubSchedule(fixtures, clubId) {
  return fixtures
    .filter((f) => f.home === clubId || f.away === clubId)
    .sort((a, b) => a.round - b.round);
}

export function topScorers(scorersMap, limit = 8) {
  const rows = Object.entries(scorersMap ?? {}).map(([playerId, s]) => {
    const p = getPlayerById(playerId);
    return {
      playerId,
      name: p?.name ?? s.name ?? 'Unknown',
      clubId: p?.clubId ?? s.clubId ?? null,
      goals: s.goals ?? 0,
      assists: s.assists ?? 0,
      isPro: playerId === 'pro',
      customName: s.name,
      customClubId: s.clubId,
    };
  });
  rows.sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name));
  return rows.slice(0, limit);
}

export function addScorers(scorersMap, goals) {
  for (const g of goals) {
    const map = scorersMap;
    let s = map[g.playerId];
    if (!s) {
      const p = getPlayerById(g.playerId);
      s = { goals: 0, assists: 0, clubId: p?.clubId ?? g.clubId, name: p?.name ?? g.playerName ?? g.name ?? 'Unknown' };
      map[g.playerId] = s;
    }
    s.goals = (s.goals ?? 0) + 1;
    if (g.assistId) {
      let a = map[g.assistId];
      if (!a) {
        const ap = getPlayerById(g.assistId);
        a = { goals: 0, assists: 0, clubId: ap?.clubId ?? g.clubId, name: ap?.name ?? g.assistName ?? g.assist ?? 'Unknown' };
        map[g.assistId] = a;
      }
      a.assists = (a.assists ?? 0) + 1;
    }
  }
}
