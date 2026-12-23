// Player Career checks: 48 nations, Ballon d'Or contender rules and rewards,
// 4-year World Cup and continental cups 2 years later, call-ups at 82+ OVR,
// national tournament play/sim, shootouts, save validation and the fame-scale
// migration (old 0-100 saves become the 0-4000 scale).
// Run: node tools/check-career-national.mjs

import {
  NATIONS, CONTINENTS, CONTINENT_ORDER, NATION_ORDER, NATION_IDS, ALL_NATION_ORDER,
  getNationContinent, nationsByContinent,
} from '../src/data/nations.js';
import { getTeam } from '../src/data/teams.js';
import { CLUBS } from '../src/data/clubs.js';
import { POSITIONS } from '../src/data/origins.js';
import * as WC from '../src/engine/worldcup.js';
import { buildNationSquad } from '../src/engine/worldcup.js';
import * as W from '../src/engine/national.js';
import * as C from '../src/engine/career.js';
import { defaultSave } from '../src/state.js';
import { careerSetupScreen, careerHub, careerSeasonBody } from '../src/ui/career.js';
import { nationTab, nationalReviewBody } from '../src/ui/national.js';

let failures = 0;
function ok(cond, label) {
  if (cond) return true;
  failures++;
  console.error(`FAIL: ${label}`);
  return false;
}
function eq(a, b, label) {
  return ok(a === b, `${label} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);
}
function section(name) {
  console.log(`--- ${name} ---`);
}
function approx(a, b, label) {
  return ok(Math.abs(a - b) < 0.06, `${label} (got ${a}, want ~${b})`);
}

const NEW_CAREER = { name: 'Test Pro', position: 'ST', originId: 'dockyard', styleId: 'press', clubId: 'liverpool', seed: 777 };

// ---------------------------------------------------------------------------
section('Nations and continents');
// ---------------------------------------------------------------------------
eq(NATION_IDS.length, 48, '48 nations in total');
eq(NATION_ORDER.length, 16, 'world cup pool still has 16 nations');
eq(ALL_NATION_ORDER.length, 48, 'all nation order has 48');
ok(new Set(ALL_NATION_ORDER).size === 48, 'all nation order has no duplicates');
ok(NATION_ORDER.every((id) => ALL_NATION_ORDER.includes(id)), 'world cup nations are in all nation order');
eq(CONTINENT_ORDER.length, 6, '6 continents');
const expectedCups = {
  UEFA: 'European Championship', CONMEBOL: 'Copa América', CAF: 'Africa Cup of Nations',
  AFC: 'AFC Asian Cup', CONCACAF: 'CONCACAF Gold Cup', OFC: 'OFC Nations Cup',
};
for (const cid of CONTINENT_ORDER) {
  const list = nationsByContinent(cid);
  eq(list.length, 8, `${cid} has 8 nations`);
  ok(list.every((n) => n.continent === cid), `${cid} nations carry the continent`);
  eq(getNationContinent(list[0].id)?.id, cid, `${cid} lookup works`);
  eq(CONTINENTS[cid].cup, expectedCups[cid], `${cid} cup name`);
}
for (const id of NATION_IDS) {
  const n = NATIONS[id];
  ok(!!getTeam(id)?.colors?.primary, `${id} has kit colors`);
  ok(CONTINENT_ORDER.includes(n.continent), `${id} has a valid continent`);
  eq(buildNationSquad(id).length, 10, `${id} builds a 10-player squad`);
  const sq = buildNationSquad(id);
  eq(new Set(sq.map((p) => p.id)).size, 10, `${id} squad ids unique`);
}
eq(new Set(NATION_IDS.map((id) => NATIONS[id].name)).size, 48, 'all 48 nation names are unique');
eq(new Set(NATION_IDS.map((id) => NATIONS[id].code)).size, 48, 'all 48 nation codes are unique');

// ---------------------------------------------------------------------------
section('International calendar: World Cup every 4 years, continental cup 2 years later');
// ---------------------------------------------------------------------------
eq(W.tournamentYear(1), 2026, 'season 1 ends in 2026');
eq(W.tournamentYear(3), 2028, 'season 3 ends in 2028');
{
  const s1 = W.tournamentForSeason(1);
  eq(s1?.kind, 'worldcup', 'season 1 is a World Cup');
  eq(s1?.year, 2026, 'season 1 cup year');
  eq(W.tournamentForSeason(2), null, 'season 2 has no tournament');
  const s3 = W.tournamentForSeason(3);
  eq(s3?.kind, 'continental', 'season 3 is a continental cup');
  eq(s3?.year, 2028, 'season 3 cup year');
  eq(W.tournamentForSeason(4), null, 'season 4 has no tournament');
  eq(W.tournamentForSeason(5)?.kind, 'worldcup', 'season 5 is a World Cup');
  eq(W.tournamentForSeason(5)?.year, 2030, '2030 World Cup');
  eq(W.tournamentForSeason(7)?.kind, 'continental', 'season 7 is a continental cup');
  eq(W.tournamentForSeason(7)?.year, 2032, '2032 continental cup');
  eq(W.tournamentForSeason(9)?.year, 2034, '2034 World Cup');
  eq(W.tournamentForSeason(11)?.year, 2036, '2036 continental cup');
  for (let s = 1; s <= 30; s++) {
    const due = W.tournamentForSeason(s);
    const y = W.tournamentYear(s);
    if (y % 4 === 2) eq(due?.kind, 'worldcup', `season ${s} (${y}) is a World Cup`);
    else if (y % 4 === 0) eq(due?.kind, 'continental', `season ${s} (${y}) is continental`);
    else eq(due, null, `season ${s} (${y}) has no tournament`);
  }
  const next = W.nextTournamentInfo(2);
  eq(next?.kind, 'continental', 'from season 2 the next cup is continental');
  eq(next?.season, 3, 'next cup season from season 2');
  eq(next?.year, 2028, 'next cup year from season 2');
  eq(W.nextTournamentInfo(3)?.kind, 'continental', 'next cup from a cup season is that cup');
  eq(W.nextTournamentInfo(4)?.season, 5, 'next cup from season 4 is the World Cup');
}
{
  const info1 = W.nationalCallupInfo(1, 'ghana');
  eq(info1?.kind, 'worldcup', 'Ghana season 1: World Cup');
  eq(info1?.name, 'World Cup', 'World Cup name');
  const info3 = W.nationalCallupInfo(3, 'ghana');
  eq(info3?.kind, 'continental', 'Ghana season 3: continental');
  eq(info3?.name, 'Africa Cup of Nations', 'Ghana continental cup');
  eq(info3?.shortName, 'AFCON', 'Ghana continental cup short name');
  eq(W.nationalCallupInfo(3, 'nigeria')?.name, 'Africa Cup of Nations', 'Nigeria plays AFCON');
  eq(W.nationalCallupInfo(3, 'england')?.name, 'European Championship', 'England plays the Euros');
  eq(W.nationalCallupInfo(3, 'brazil')?.name, 'Copa América', 'Brazil plays the Copa América');
  eq(W.nationalCallupInfo(3, 'japan')?.name, 'AFC Asian Cup', 'Japan plays the Asian Cup');
  eq(W.nationalCallupInfo(3, 'mexico')?.name, 'CONCACAF Gold Cup', 'Mexico plays the Gold Cup');
  eq(W.nationalCallupInfo(3, 'newzealand')?.name, 'OFC Nations Cup', 'New Zealand plays the OFC Nations Cup');
  eq(W.nationalCallupInfo(2, 'ghana'), null, 'no call-up info in a blank summer');
  eq(W.tournamentName('worldcup', 'ghana').name, 'World Cup', 'tournamentName world cup');
  eq(W.tournamentName('continental', 'japan').name, 'AFC Asian Cup', 'tournamentName continental');
}

// ---------------------------------------------------------------------------
section('Career creation with a nation');
// ---------------------------------------------------------------------------
{
  const g = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana' });
  eq(g.nationId, 'ghana', 'career nation id');
  eq(g.pro.nationId, 'ghana', 'pro nation id');
  eq(g.pro.nation, 'Ghana', 'pro nation name');
  eq(g.ratingsVersion, 2, 'new save ratings version');
  eq(g.ballonDors, 0, 'new save Ballon d Ors');
  eq(g.national.caps, 0, 'new save caps');
  eq(g.national.current, null, 'new save current national tournament');
  ok(Array.isArray(g.national.history) && g.national.history.length === 0, 'new save history');
  const fallback = C.createCareerState({ ...NEW_CAREER, nationId: 'atlantis' });
  eq(fallback.nationId, 'england', 'unknown nation falls back to England');
  eq(C.CAREER_FAME_MAX, 4000, 'career fame max is 4000');
  eq(W.FAME_MAX, 4000, 'national fame max is 4000');
  eq(C.BALLON_DOR.minOvr, 89, 'Ballon d Or needs 89+ OVR');
  eq(C.BALLON_DOR.reward.reputation, 500, 'Ballon d Or rep reward');
  eq(C.BALLON_DOR.reward.fans, 500, 'Ballon d Or fans reward');
  eq(C.BALLON_DOR.reward.condition, 100, 'Ballon d Or condition reward');
  eq(W.NATIONAL_MIN_OVR, 82, 'call-up needs 82+ OVR');
}

// ---------------------------------------------------------------------------
section('Ballon d Or contender rules and rewards');
// ---------------------------------------------------------------------------
// A finished season with no international summer (season 2) so the Ballon
// d'Or is the only season-end award in play.
function bdorCareer({ position = 'ST', nationId = 'england', ovr = 92, apps = 12, avg = 8.2, goals = 20, assists = 10, rep = 300, fans = 400, condition = 60, seed = 777 } = {}) {
  const st = C.createCareerState({ ...NEW_CAREER, position, styleId: 'press', nationId, seed });
  st.season = 2; // no World Cup or continental cup this summer
  st.pro.ovr = ovr;
  st.stats = { apps, goals, assists, motm: 4, ratingSum: avg * apps, wins: 8, draws: 2, losses: 2 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  st.scorers = {};
  st.ratings.reputation = rep;
  st.ratings.fans = fans;
  st.ratings.condition = condition;
  return st;
}

// Watch: live progress mirrors the end-of-season rules.
{
  const st = bdorCareer({ ovr: 92, apps: 12, avg: 8.2, goals: 20, assists: 10 });
  const w = C.ballonDorWatch(st);
  eq(w.minOvr, 89, 'watch min OVR');
  eq(w.minApps, 8, 'watch min apps');
  eq(w.minAvg, 7.3, 'watch min avg for ST');
  eq(w.needContrib, Math.ceil(st.seasonTarget.contributions * 1.5), 'watch contribution target');
  ok(w.eligible, 'great season at 92 OVR is eligible');
  ok(w.checks.ovr && w.checks.apps && w.checks.avg && w.checks.contrib && w.checks.target, 'all watch checks pass');
  st.pro.ovr = 88;
  ok(!C.ballonDorWatch(st).eligible, '88 OVR is not eligible');
  ok(!C.ballonDorWatch(st).checks.ovr, '88 OVR fails the ovr check');
}

// Gates: each single missing line blocks the contender status.
{
  const cases = [
    ['ovr 88 with a great season', { ovr: 88 }, false],
    ['ovr 89 with a great season', { ovr: 89 }, true],
    ['7 appearances', { apps: 7 }, false],
    ['8 appearances', { apps: 8 }, true],
    ['avg rating 7.2', { avg: 7.2, goals: 30, assists: 10 }, false],
    ['avg rating 7.31', { avg: 7.31, goals: 8, assists: 3 }, true],
    ['too few contributions', { goals: 2, assists: 2 }, false],
    ['target not met (avg)', { avg: 6.95, goals: 30, assists: 10 }, false],
  ];
  for (const [label, opts, expect] of cases) {
    const st = bdorCareer(opts);
    const rev = C.finishCareerSeason(st);
    eq(rev.ballonDor.contender, expect, `contender: ${label}`);
    if (!expect) {
      eq(rev.ballonDor.won, false, `no win: ${label}`);
      eq(rev.ballonDor.reward, null, `no reward: ${label}`);
      eq(st.ballonDors, 0, `no title counted: ${label}`);
    }
  }
  // DEF gets the keeper-friendly 7.0 average line.
  const dfSt = bdorCareer({ position: 'DF', avg: 7.05, goals: 2, assists: 3, ovr: 90 });
  dfSt.seasonTarget = { contributions: POSITIONS.DF.targetContributions, rating: 7.0 };
  const needDf = Math.ceil(POSITIONS.DF.targetContributions * 1.5);
  if (needDf > 5) dfSt.stats.assists += needDf - 5;
  dfSt.stats.ratingSum = 7.05 * 12;
  eq(C.ballonDorWatch(dfSt).minAvg, 7.0, 'DEF average line is 7.0');
  ok(C.ballonDorWatch(dfSt).eligible, 'DEF with 7.05 avg and enough contributions is eligible');
  const stSt = bdorCareer({ avg: 7.05, goals: 30, assists: 10, ovr: 90 });
  ok(!C.ballonDorWatch(stSt).eligible, 'ST with 7.05 avg is not eligible');
  // Missing the season target blocks it even with enough contributions for the vote.
  const noTarget = bdorCareer({ avg: 6.9, goals: 30, assists: 10 });
  noTarget.seasonTarget = { contributions: 5, rating: 7.2 };
  ok(!C.ballonDorWatch(noTarget).eligible, 'target rating missed blocks the contender');
}

// Win: guaranteed rank 1, rewards +500 / +500 / condition 100.
{
  const st = bdorCareer({ ovr: 99, avg: 9.5, goals: 40, assists: 15, rep: 300, fans: 400, condition: 40 });
  const rev = C.finishCareerSeason(st);
  const b = rev.ballonDor;
  eq(b.contender, true, 'win case: contender');
  eq(b.won, true, 'win case: won');
  eq(b.rank, 1, 'win case: rank 1');
  eq(b.table.length, 4, 'vote table has 4 rows');
  eq(b.table[0].isPro, true, 'pro is top of the vote table');
  eq(new Set(b.table.map((r) => r.name)).size, 4, 'vote names are unique');
  ok(b.table.slice(1).every((r) => r.score >= 44 && r.score <= 72), 'rival scores stay in 44-72');
  for (let i = 1; i < b.table.length; i++) ok(b.table[i - 1].score >= b.table[i].score, 'vote table is sorted');
  eq(b.winnerName, st.pro.name, 'winner name');
  ok(!!b.reward, 'reward object exists');
  eq(b.reward.reputation, 500, 'reward reputation +500');
  eq(b.reward.fans, 500, 'reward fans +500');
  eq(b.reward.condition, 100, 'reward condition 100');
  // 300 + 15 (target met) + 500 = 815; 400 + 15 + 500 = 915.
  eq(st.ratings.reputation, 815, 'reputation after Ballon d Or win');
  eq(st.ratings.fans, 915, 'fan love after Ballon d Or win');
  eq(st.ratings.condition, 100, 'condition is 100 after Ballon d Or win');
  eq(st.ballonDors, 1, 'Ballon d Or counter');
  eq(st.ballonDorHistory.length, 1, 'Ballon d Or history entry');
  eq(st.ballonDorHistory[0].won, true, 'history won');
  eq(st.ballonDorHistory[0].season, 2, 'history season');
  eq(rev.awards.ballonDor.won, true, 'review awards include the Ballon d Or');
  eq(st.history.at(-1).ballonDor, true, 'season history marks the Ballon d Or');
  ok(rev.verdict.includes("Ballon d'Or"), 'verdict mentions the Ballon d Or');
  ok(st.news.some((n) => n.tag === "Ballon d'Or" && n.title.includes('wins the Ballon')), 'news has the Ballon d Or win');
  eq(st.status, 'season-end', 'season ends after the vote');
  ok(Array.isArray(rev.offers), 'contract offers are still generated');
  eq(b.reward.maxed, false, 'full reward is not marked maxed');
  eq(b.reward.awarded.reputation, 500, 'full reward records the 500 award');
  eq(b.reward.awarded.fans, 500, 'full reward records the 500 fan award');
  // At the top of the 4000 scale the win still delivers what fits and says so.
  const capped = bdorCareer({ ovr: 99, avg: 9.5, goals: 40, assists: 15, rep: 3600, fans: 3500 });
  const capRev = C.finishCareerSeason(capped);
  ok(capRev.ballonDor.won, 'capped case: won');
  eq(capped.ratings.reputation, 4000, 'reputation clamps to 4000');
  eq(capped.ratings.fans, 4000, 'fan love clamps to 4000');
  eq(capRev.ballonDor.reward.reputation, 385, 'capped reward reports the real reputation gain');
  eq(capRev.ballonDor.reward.fans, 485, 'capped reward reports the real fan gain');
  eq(capRev.ballonDor.reward.awarded.reputation, 500, 'capped reward still records the 500 award');
  eq(capRev.ballonDor.reward.awarded.fans, 500, 'capped reward still records the 500 fan award');
  eq(capRev.ballonDor.reward.maxed, true, 'capped reward is marked maxed');
  ok(capped.news.some((n) => n.tag === "Ballon d'Or" && n.text.includes('fame maximum')), 'capped win news explains the maximum');
  // Even at 4000 / 4000 the card never reads +0.0 thanks to the maxed note.
  const maxedOut = bdorCareer({ ovr: 99, avg: 9.5, goals: 40, assists: 15, rep: 3900, fans: 3990 });
  const maxedRev = C.finishCareerSeason(maxedOut);
  ok(maxedRev.ballonDor.won, 'maxed case: won');
  eq(maxedOut.ratings.reputation, 4000, 'maxed case: reputation 4000');
  eq(maxedOut.ratings.fans, 4000, 'maxed case: fan love 4000');
  eq(maxedRev.ballonDor.reward.maxed, true, 'maxed case: marked maxed');
  ok(maxedRev.ballonDor.reward.reputation > 0, 'maxed case: still reports the real reputation gain');
  const maxedHtml = careerSeasonBody({ save: { ...defaultSave(), career: maxedOut }, ui: { tab: 'overview' } }, maxedOut.seasonReview);
  ok(maxedHtml.includes('fame maximum'), 'maxed season review explains the 4000 maximum');
}

// Transfer fan love keeps the 4000 scale (it is no longer capped at 600).
{
  const st = bdorCareer({ ovr: 99, avg: 9.5, goals: 40, assists: 15, rep: 1800, fans: 1900, condition: 80 });
  const rev = C.finishCareerSeason(st);
  ok(rev.offers.length > 0, 'transfer case: offers exist');
  const before = st.ratings.fans;
  const target = rev.offers[0].clubId;
  const bonus = CLUBS[target].prestige > CLUBS.liverpool.prestige ? 40 : 10;
  eq(C.startNextCareerSeason(st, target), true, 'transfer case: move accepted');
  eq(st.pro.clubId, target, 'transfer case: new club');
  eq(st.ratings.fans, Math.round(Math.max(120, before * 0.4) * 10) / 10, 'transfer case: fan love is 40% of the old value');
  ok(st.ratings.fans > 600, 'transfer case: fan love is not capped at 600');
  eq(st.ratings.reputation, 1800 + 15 + 500 + bonus, 'transfer case: reputation keeps the award and the move bonus');
}

// Loss: contender but not rank 1 — no reward, no title.
{
  // Lowest eligible line for an ST (target 7 -> 11 contributions), avg 7.31.
  const st = bdorCareer({ ovr: 89, avg: 7.31, goals: 8, assists: 3, rep: 300, fans: 400, condition: 60 });
  const rev = C.finishCareerSeason(st);
  const b = rev.ballonDor;
  eq(b.contender, true, 'loss case: contender');
  eq(b.won, false, 'loss case: not won');
  ok(b.rank >= 2 && b.rank <= 4, 'loss case: rank 2-4');
  eq(b.reward, null, 'loss case: no reward');
  eq(b.ballonDors, undefined, 'loss case: no ballonDors on the vote');
  eq(st.ballonDors, 0, 'loss case: counter stays 0');
  eq(st.ratings.reputation, 315, 'loss case: only the target bonus (+15)');
  eq(st.ratings.fans, 415, 'loss case: only the target bonus (+15)');
  eq(st.ratings.condition, 60, 'loss case: condition unchanged');
  eq(st.history.at(-1).ballonDor, false, 'loss case: season history marks no Ballon d Or');
  ok(b.winnerName !== st.pro.name && !!b.winnerName, 'loss case: a rival wins');
  ok(st.news.some((n) => n.tag === "Ballon d'Or" && n.title.includes('finishes')), 'loss case: news says where the pro finished');
  ok(rev.verdict.includes('contender'), 'loss case: verdict calls the pro a contender');
  ok(!rev.verdict.includes("d'Or is yours"), 'loss case: verdict does not claim the award');
}

// ---------------------------------------------------------------------------
section('Call-up threshold: 82+ OVR');
// ---------------------------------------------------------------------------
{
  const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  st.season = 1;
  st.pro.ovr = 81;
  st.stats = { apps: 12, goals: 10, assists: 5, motm: 2, ratingSum: 12 * 7.4, wins: 7, draws: 2, losses: 3 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev = C.finishCareerSeason(st);
  eq(rev.international?.calledUp, false, '81 OVR: not called up');
  eq(rev.international?.year, 2026, '81 OVR: call-up info still names the 2026 World Cup');
  eq(st.national.current, null, '81 OVR: no tournament created');
  eq(st.national.lastCallup?.calledUp, false, '81 OVR: last call-up marked not called up');
  eq(st.national.lastCallup?.ovr, 81, '81 OVR: last call-up records the OVR');
  eq(st.history.at(-1).calledUp, false, '81 OVR: history marks no call-up');
  ok(st.news.some((n) => n.tag === 'National team' && n.text.includes('82')), '81 OVR: news explains the 82 OVR rule');
  eq(C.startNextCareerSeason(st, null), true, '81 OVR: next season starts freely');
  eq(st.season, 2, '81 OVR: season 2');
  eq(st.national.history.length, 0, '81 OVR: nothing archived');
  // The "not called up" warning belongs to the season that just ended, not later ones.
  st.status = 'season-end';
  const staleHtml = nationTab(fakeApp(st, 'nation'), st);
  ok(!staleHtml.includes('Not called up'), '81 OVR: no stale not-called-up warning in a later blank season');
  clean(staleHtml, 'nation tab (later blank season)');
  st.season = 1;
  const freshHtml = nationTab(fakeApp(st, 'nation'), st);
  ok(freshHtml.includes('Not called up for World Cup 2026'), '81 OVR: warning shows in the season that just ended');
}
{
  const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  st.season = 1;
  st.pro.ovr = 82;
  st.stats = { apps: 12, goals: 14, assists: 6, motm: 3, ratingSum: 12 * 7.6, wins: 8, draws: 2, losses: 2 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev = C.finishCareerSeason(st);
  eq(rev.international?.calledUp, true, '82 OVR: called up');
  eq(rev.international?.name, 'World Cup', '82 OVR: called up to the World Cup');
  eq(rev.international?.year, 2026, '82 OVR: World Cup 2026');
  ok(Array.isArray(rev.international?.rivals) && rev.international.rivals.length === 3, '82 OVR: three group rivals');
  const t = st.national.current;
  ok(!!t, '82 OVR: tournament created');
  eq(t?.kind, 'worldcup', '82 OVR: kind is worldcup');
  eq(t?.year, 2026, '82 OVR: year 2026');
  eq(t?.nationId, 'ghana', '82 OVR: nation id');
  eq(t?.status, 'active', '82 OVR: tournament active');
  const all = Object.values(t.groups).flat();
  eq(all.length, 16, 'World Cup has 16 teams');
  eq(new Set(all).size, 16, 'World Cup teams are unique');
  ok(all.includes('ghana'), 'Ghana is in the World Cup');
  ok(Object.values(t.groups).every((g) => g.length === 4), 'four groups of four');
  ok(t.fixtures.length >= 24, 'group fixtures created');
  eq(st.history.at(-1).calledUp, true, '82 OVR: history marks the call-up');
  eq(st.national.lastCallup?.calledUp, true, '82 OVR: last call-up true');
  ok(Array.isArray(st.transferOffers), '82 OVR: transfer offers list exists during duty');
}
{
  // Other continents get their own cups with exactly their 8 nations.
  const samples = [
    ['england', 'UEFA', 'European Championship'],
    ['brazil', 'CONMEBOL', 'Copa América'],
    ['nigeria', 'CAF', 'Africa Cup of Nations'],
    ['japan', 'AFC', 'AFC Asian Cup'],
    ['mexico', 'CONCACAF', 'CONCACAF Gold Cup'],
    ['newzealand', 'OFC', 'OFC Nations Cup'],
  ];
  for (const [nationId, cont, cup] of samples) {
    const st = C.createCareerState({ ...NEW_CAREER, nationId, seed: 4321 });
    st.season = 3; // 2028: two years after the 2026 World Cup
    st.pro.ovr = 85;
    const t = W.createNationalTournament(st, { season: 3, seed: st.seed });
    ok(!!t, `${cont}: continental tournament created`);
    eq(t?.kind, 'continental', `${cont}: kind`);
    eq(t?.year, 2028, `${cont}: year`);
    eq(t?.name, cup, `${cont}: cup name`);
    const all = Object.values(t.groups).flat();
    eq(all.length, 8, `${cont}: 8 teams`);
    eq(new Set(all).size, 8, `${cont}: unique teams`);
    eq(Object.keys(t.groups).length, 2, `${cont}: two groups`);
    ok(Object.values(t.groups).every((g) => g.length === 4), `${cont}: groups of four`);
    ok(all.includes(nationId), `${cont}: user nation included`);
    ok(all.every((id) => NATIONS[id].continent === cont), `${cont}: every team is from ${cont}`);
    ok(t.fixtures.length >= 12, `${cont}: group fixtures created`);
  }
  // Two years later means the next season after the World Cup is a blank summer.
  const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 99 });
  eq(W.createNationalTournament(st, { season: 2 }), null, 'season 2 has no national tournament');
  eq(W.createNationalTournament({ ...st, nationId: 'atlantis' }, { season: 1 }), null, 'unknown nation creates nothing');
}

// ---------------------------------------------------------------------------
section('Playing and simulating a national tournament');
// ---------------------------------------------------------------------------
{
  const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  st.season = 1;
  st.pro.ovr = 86;
  st.stats = { apps: 12, goals: 14, assists: 6, motm: 3, ratingSum: 12 * 7.6, wins: 8, draws: 2, losses: 2 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  C.finishCareerSeason(st);
  const t0 = st.national.current;

  // Next season is blocked while the national team is still on duty.
  eq(C.startNextCareerSeason(st, null), false, 'next season is blocked during active duty');
  eq(st.season, 1, 'season does not advance while on duty');
  eq(st.status, 'season-end', 'still at season end while on duty');
  eq(st.national.current?.status, 'active', 'tournament is still active');

  // Next fixture info and live setup.
  const grp = t0.userGroup;
  const info = W.getNationalNextInfo(t0);
  eq(info.stage, 'group', 'first national match is a group match');
  eq(info.roundLabel, `Group ${grp} · Matchday 1`, 'first match round label');
  ok(info.me.id === 'ghana' || info.opp.id === 'ghana', 'user nation plays');
  eq(W.nationalVenue(t0), 'World Cup Stadium', 'World Cup venue');
  const setup = W.getNationalMatchSetup(st);
  ok(!!setup?.userLineup && setup.userLineup.length === 7, 'national live lineup has 7 starters');
  ok(setup.userLineup.some((p) => p.id === 'pro' && p.isPro), 'pro starts for the nation');
  ok(setup.oppLineup.length === 7, 'opponent lineup has 7 starters');
  eq(setup.userLineup.filter((p) => p.role === 'GK').length, 1, 'one GK in the national lineup');

  // Strict fixture id check.
  const before = { ...t0.record };
  eq(W.finalizeNationalRound(st, { fixtureId: 'nope', gf: 5, ga: 0 }), null, 'wrong fixture id is rejected');
  eq(t0.record.played, before.played, 'wrong fixture id changes nothing');
  eq(t0.proStats.apps, 0, 'wrong fixture id adds no appearance');

  // Live-shaped result for the first group match.
  const repBefore = st.ratings.reputation;
  const fansBefore = st.ratings.fans;
  const liveReview = W.finalizeNationalRound(st, {
    fixtureId: setup.info.fixture.id, gf: 3, ga: 1, simulated: false,
    goalsFor: [
      { minute: 11, playerId: 'pro', playerName: st.pro.name, assistId: null, assistName: null },
      { minute: 38, playerId: 'pro', playerName: st.pro.name, assistId: 'nat-x', assistName: 'Team-mate' },
      { minute: 70, playerId: 'nat-y', playerName: 'Team-mate', assistId: null, assistName: null },
    ],
    goalsAgainst: [{ minute: 55, playerId: 'nat-z', playerName: NATIONS[info.oppId].name + ' striker', assistId: null, assistName: null }],
    stats: { possession: [56, 44], shots: [12, 8], shotsOnTarget: [6, 3], passAccuracy: [82, 76], corners: [5, 2] },
    pro: { rating: 8.6, goals: 2, assists: 0, motm: true, minutesPlayed: 90 },
  });
  ok(!!liveReview, 'live-shaped result is accepted');
  eq(liveReview?.gf, 3, 'review score for');
  eq(liveReview?.ga, 1, 'review score against');
  eq(liveReview?.outcome, 'W', 'review outcome');
  eq(liveReview?.pro?.rating, 8.6, 'review pro rating');
  eq(liveReview?.pro?.goals, 2, 'review pro goals');
  eq(liveReview?.pro?.motm, true, 'review pro MOTM');
  eq(liveReview?.caps, 1, 'first cap');
  eq(liveReview?.simulated, false, 'live review is not simulated');
  eq(liveReview?.roundLabel, `Group ${grp} · Matchday 1`, 'review round label');
  eq(liveReview?.proTournament?.apps, 1, 'tournament pro apps');
  eq(liveReview?.proTournament?.goals, 2, 'tournament pro goals');
  eq(t0.record.played, 1, 'record played after the live match');
  eq(t0.record.won, 1, 'record won after the live match');
  eq(t0.proStats.apps, 1, 'pro apps after the live match');
  eq(t0.proStats.goals, 2, 'pro goals after the live match');
  eq(t0.proStats.motm, 1, 'pro MOTM after the live match');
  eq(st.national.caps, 1, 'career caps');
  eq(st.national.goals, 2, 'career international goals');
  ok(st.ratings.reputation > repBefore, 'reputation grows after a national win');
  ok(st.ratings.fans > fansBefore, 'fan love grows after a national win');
  ok(liveReview.deltas.reputation > 0 && liveReview.deltas.fans > 0, 'review deltas are positive');
  eq(liveReview.deltas.reputation, Math.round((st.ratings.reputation - repBefore) * 10) / 10, 'review rep delta matches the state');
  eq(liveReview.deltas.fans, Math.round((st.ratings.fans - fansBefore) * 10) / 10, 'review fans delta matches the state');
  const others = t0.fixtures.filter((f) => f.stage === 'group' && f.round === 1 && f.id !== setup.info.fixture.id);
  ok(others.every((f) => f.played), 'the rest of matchday 1 is simulated');
  eq(t0.round, 2, 'advances to matchday 2');

  // Simulate the rest of the tournament.
  let guard = 0;
  let simAppearances = 0;
  const seenStages = new Set(['group']);
  while (st.national.current?.status === 'active' && guard++ < 12) {
    const res = W.simulateNationalMatch(st);
    ok(!!res, `simulate match ${guard} returns a result`);
    if (!res) break;
    seenStages.add(res.stage);
    const r = W.finalizeNationalRound(st, res);
    ok(!!r, `finalize simulate match ${guard}`);
    if (!r) break;
    if (r.simulated) simAppearances++;
  }
  ok(guard < 12, 'tournament finishes in under 12 matches');
  eq(st.national.current.status, 'done', 'tournament is done');
  eq(st.national.current.proStats.apps, 1 + simAppearances, 'pro appearances match live + simulated matches');
  eq(st.national.current.proStats.apps, t0.record.played, 'pro played every user match');
  eq(W.getNationalNextInfo(t0), null, 'no next fixture after the tournament ends');
  ok(['champion', 'runner-up', 'sf', 'qf', 'group'].includes(t0.userFinish), 'user finish is valid');
  ok(!!t0.champion, 'a champion is crowned');
  const sum = W.summarizeNationalTournament(t0);
  eq(sum.name, 'World Cup', 'summary name');
  eq(sum.year, 2026, 'summary year');
  eq(sum.finish, t0.userFinish, 'summary finish');
  eq(sum.championName, NATIONS[t0.champion].name, 'summary champion name');
  eq(sum.proStats.apps, t0.proStats.apps, 'summary pro apps');
  ok(t0.news.length >= 3, 'tournament news accumulated');
  eq(W.getNationalMatchSetup(st), null, 'no live setup once the tournament is done');

  // After the final match the tournament is archived and the season rolls on.
  eq(C.startNextCareerSeason(st, null), true, 'next season starts after the tournament');
  eq(st.season, 2, 'season 2 begins');
  eq(st.national.current, null, 'current tournament cleared');
  eq(st.national.history.length, 1, 'tournament archived to history');
  eq(st.national.history[0].name, 'World Cup', 'history keeps the name');
  eq(st.national.history[0].year, 2026, 'history keeps the year');
  eq(st.national.history[0].finish, sum.finish, 'history keeps the finish');
  eq(st.status, 'active', 'season active again');
  eq(st.ratings.condition, 100, 'pre-season condition restored');
  ok(st.national.history[0].proStats.apps >= 3, 'history keeps the pro stats');

  // Season 2: no tournament, so no call-up and no duty.
  st.pro.ovr = 90;
  st.stats = { apps: 12, goals: 12, assists: 5, motm: 2, ratingSum: 12 * 7.5, wins: 7, draws: 2, losses: 3 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev2 = C.finishCareerSeason(st);
  eq(rev2.international, null, 'season 2 has no international tournament');
  eq(st.national.current, null, 'season 2 creates no national tournament');
  eq(C.startNextCareerSeason(st, null), true, 'season 3 starts freely');
  eq(st.season, 3, 'season 3');

  // Season 3: AFCON 2028 (two years after the World Cup).
  st.pro.ovr = 90;
  st.stats = { apps: 12, goals: 12, assists: 5, motm: 2, ratingSum: 12 * 7.5, wins: 7, draws: 2, losses: 3 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev3 = C.finishCareerSeason(st);
  eq(rev3.international?.calledUp, true, 'season 3: called up');
  eq(rev3.international?.name, 'Africa Cup of Nations', 'season 3: AFCON');
  eq(rev3.international?.shortName, 'AFCON', 'season 3: AFCON short name');
  eq(rev3.international?.year, 2028, 'season 3: 2028');
  const afcon = st.national.current;
  eq(afcon?.kind, 'continental', 'AFCON kind');
  eq(afcon?.year, 2028, 'AFCON year');
  eq(W.nationalVenue(afcon), 'AFCON Stadium', 'AFCON venue');
  const afconTeams = Object.values(afcon.groups).flat();
  eq(afconTeams.length, 8, 'AFCON has 8 teams');
  ok(afconTeams.every((id) => NATIONS[id].continent === 'CAF'), 'AFCON has only African nations');
  ok(afconTeams.includes('ghana'), 'Ghana plays in the AFCON');
  eq(Object.keys(afcon.groups).length, 2, 'AFCON has two groups');
  eq(C.startNextCareerSeason(st, null), false, 'next season is blocked during the AFCON');
  const firstAfcon = W.getNationalNextInfo(afcon);
  eq(firstAfcon.roundLabel, `Group ${afcon.userGroup} · Matchday 1`, 'AFCON first match label');
  guard = 0;
  while (st.national.current?.status === 'active' && guard++ < 10) {
    const res = W.simulateNationalMatch(st);
    if (!res) break;
    const r = W.finalizeNationalRound(st, res);
    if (!r) break;
    if (r.finish) eq(r.finish, st.national.current.userFinish, 'final review reports the finish');
  }
  eq(st.national.current.status, 'done', 'AFCON completes');
  ok(st.national.current.record.played >= 3, 'AFCON played group matches');
  eq(st.national.current.news.some((n) => n.tag === 'Champions' || /win the|is over|Champions/i.test(n.title)), true, 'AFCON closing news');
  eq(C.startNextCareerSeason(st, null), true, 'season 4 starts after the AFCON');
  eq(st.season, 4, 'season 4');
  eq(st.national.history.length, 2, 'second tournament archived');
  eq(st.national.history[0].name, 'Africa Cup of Nations', 'newest archive is the AFCON');
  eq(st.national.history[0].year, 2028, 'AFCON archived with year 2028');

  // Season 4: blank summer. Season 5: the next World Cup (2030, 4 years later).
  st.pro.ovr = 90;
  st.stats = { apps: 12, goals: 12, assists: 5, motm: 2, ratingSum: 12 * 7.5, wins: 7, draws: 2, losses: 3 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev4 = C.finishCareerSeason(st);
  eq(rev4.international, null, 'season 4 has no international tournament');
  eq(C.startNextCareerSeason(st, null), true, 'season 5 starts freely');
  eq(st.season, 5, 'season 5');
  st.pro.ovr = 90;
  st.stats = { apps: 12, goals: 12, assists: 5, motm: 2, ratingSum: 12 * 7.5, wins: 7, draws: 2, losses: 3 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const rev5 = C.finishCareerSeason(st);
  eq(rev5.international?.calledUp, true, 'season 5: called up again');
  eq(rev5.international?.name, 'World Cup', 'season 5: second World Cup');
  eq(rev5.international?.year, 2030, 'season 5: World Cup 2030');
  const wc2 = st.national.current;
  eq(wc2?.kind, 'worldcup', 'second World Cup kind');
  eq(wc2?.year, 2030, 'second World Cup year');
  eq(Object.values(wc2.groups).flat().length, 16, 'second World Cup has 16 teams');
  eq(C.startNextCareerSeason(st, null), false, 'next season is blocked during the second World Cup');
  guard = 0;
  while (st.national.current?.status === 'active' && guard++ < 12) {
    const res = W.simulateNationalMatch(st);
    const r = res ? W.finalizeNationalRound(st, res) : null;
    if (!r) break;
  }
  eq(st.national.current.status, 'done', 'second World Cup completes');
  eq(C.startNextCareerSeason(st, null), true, 'season 6 starts after the second World Cup');
  eq(st.season, 6, 'season 6');
  eq(st.national.history.length, 3, 'third tournament archived');
  eq(st.national.history[0].name, 'World Cup', 'newest archive is the second World Cup');
  eq(st.national.history[0].year, 2030, 'newest archive year is 2030');
}

// ---------------------------------------------------------------------------
section('UI templates render with national teams and the Ballon d Or');
// ---------------------------------------------------------------------------
function fakeApp(career, tab = 'overview') {
  const save = defaultSave();
  save.career = career;
  save.settings.sound = false;
  return {
    save,
    ui: {
      tab,
      carReplace: false,
      careerDraft: { name: 'Test Pro', position: 'ST', originId: 'dockyard', styleId: 'press', clubId: 'liverpool', nationId: 'ghana' },
    },
  };
}
function clean(html, label) {
  ok(typeof html === 'string' && html.length > 100, `${label}: renders`);
  ok(!/undefined/.test(html), `${label}: no undefined text`);
  ok(!/NaN/.test(html), `${label}: no NaN text`);
}
{
  const setupHtml = careerSetupScreen(fakeApp(null));
  clean(setupHtml, 'career setup');
  ok(setupHtml.includes('Your national team'), 'setup has the national team section');
  ok(setupHtml.includes('data-action="car-nation" data-id="ghana"'), 'setup lists Ghana');
  ok(setupHtml.includes('Africa Cup of Nations'), 'setup names the continental cup');
  ok(setupHtml.includes('Ballon d\'Or'), 'setup mentions the Ballon d Or');

  // Mid-season hub with a Ballon d'Or watch that is eligible.
  const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 321 });
  st.season = 2;
  st.pro.ovr = 91;
  st.stats = { apps: 12, goals: 24, assists: 12, motm: 5, ratingSum: 12 * 8.1, wins: 9, draws: 2, losses: 1 };
  st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  const hubHtml = careerHub(fakeApp(st, 'overview'));
  clean(hubHtml, 'career hub (overview)');
  ok(hubHtml.includes("Ballon d'Or race"), 'hub shows the Ballon d Or race');
  ok(hubHtml.includes('In the running'), 'hub shows the contender status');
  ok(hubHtml.includes('data-tab="nation"'), 'hub has the Nation tab');
  ok(hubHtml.includes('Ghana'), 'hub shows the nation');
  ok(hubHtml.includes(`width:${((st.ratings.fans / W.FAME_MAX) * 100).toFixed(1)}%`), 'fan love meter uses the 4000 scale');
  ok(hubHtml.includes(`width:${((st.ratings.reputation / W.FAME_MAX) * 100).toFixed(1)}%`), 'reputation meter uses the 4000 scale');
  for (const tab of ['squad', 'news', 'nation']) {
    clean(careerHub(fakeApp(st, tab)), `career hub (${tab})`);
  }
  clean(nationTab(fakeApp(st, 'nation'), st), 'nation tab home');

  // Season end: Ballon d'Or win + World Cup call-up for Ghana.
  const win = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  win.season = 1;
  win.pro.ovr = 99;
  win.ratings.reputation = 300; win.ratings.fans = 400; win.ratings.condition = 40;
  win.stats = { apps: 12, goals: 40, assists: 15, motm: 8, ratingSum: 12 * 9.5, wins: 10, draws: 1, losses: 1 };
  win.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  C.finishCareerSeason(win);
  eq(win.seasonReview.ballonDor.won, true, 'UI case: Ballon d Or won');
  eq(win.seasonReview.international.calledUp, true, 'UI case: called up');
  const reviewHtml = careerSeasonBody(fakeApp(win), win.seasonReview);
  clean(reviewHtml, 'season review (Ballon d Or + call-up)');
  ok(reviewHtml.includes('wins the Ballon d\'Or!'), 'review names the Ballon d Or winner');
  ok(reviewHtml.includes('Reputation <b>+500.0</b>'), 'review shows the +500 reputation reward');
  ok(reviewHtml.includes('Fan love <b>+500.0</b>'), 'review shows the +500 fan love reward');
  ok(reviewHtml.includes('Condition <b>100</b>'), 'review shows condition 100');
  ok(reviewHtml.includes('Called up! Ghana'), 'review shows the call-up box');
  ok(reviewHtml.includes('Report for'), 'review footer has the report for duty button');
  ok(!reviewHtml.includes('Where next season?'), 'contracts are hidden while on national duty');
  ok(reviewHtml.includes('bdor-vote-row'), 'review has the vote list');

  // Hub banner while on duty, Nation tab view, and national live match review.
  const app = fakeApp(win, 'nation');
  const hubOnDuty = careerHub(app);
  clean(hubOnDuty, 'career hub (on duty)');
  ok(hubOnDuty.includes('banner-nation'), 'hub shows the national duty banner');
  ok(hubOnDuty.includes('data-action="nat-play"'), 'hub banner has Play');
  ok(hubOnDuty.includes('data-action="nat-sim"'), 'hub banner has Sim');
  const tourHtml = nationTab(app, win);
  clean(tourHtml, 'nation tab (active tournament)');
  ok(tourHtml.includes('Play Match') && tourHtml.includes('Sim Match'), 'tournament view has play and sim buttons');
  ok(tourHtml.includes('Group tables') && tourHtml.includes('Golden Boot race'), 'tournament view has tables and scorers');

  const setupLive = W.getNationalMatchSetup(win);
  const liveReview = W.finalizeNationalRound(win, {
    fixtureId: setupLive.info.fixture.id, gf: 2, ga: 0, simulated: false,
    goalsFor: [
      { minute: 22, playerId: 'pro', playerName: win.pro.name, assistId: null, assistName: null },
      { minute: 64, playerId: 'pro', playerName: win.pro.name, assistId: 'nat-x', assistName: 'Team-mate' },
    ],
    goalsAgainst: [],
    stats: { possession: [55, 45], shots: [10, 5], shotsOnTarget: [5, 2], passAccuracy: [81, 74], corners: [4, 1] },
    pro: { rating: 8.9, goals: 2, assists: 0, motm: true, minutesPlayed: 90 },
  });
  const natReviewHtml = nationalReviewBody(app, liveReview);
  clean(natReviewHtml, 'national match review');
  ok(natReviewHtml.includes('International rewards'), 'national review shows the rewards block');
  ok(natReviewHtml.includes('Man of the Match'), 'national review shows MOTM');
  ok(natReviewHtml.includes('data-action="post-continue"'), 'national review has Continue');
  clean(nationTab(app, win), 'nation tab (after match)');

  // Simulate to the end, then the season review reopens with contract offers.
  let guard = 0;
  while (win.national.current?.status === 'active' && guard++ < 12) {
    const res = W.simulateNationalMatch(win);
    const r = res ? W.finalizeNationalRound(win, res) : null;
    if (!r) break;
  }
  eq(win.national.current?.status, 'done', 'UI case: tournament done');
  clean(nationTab(app, win), 'nation tab (done)');
  const afterHtml = careerSeasonBody(fakeApp(win), win.seasonReview);
  clean(afterHtml, 'season review (after national duty)');
  ok(afterHtml.includes('Where next season?'), 'contract offers return after national duty');
  ok(afterHtml.includes('Contract offers are open below'), 'review notes the tournament is finished');
  ok(!afterHtml.includes('car-national-go'), 'report for duty button is gone');
  clean(careerHub(fakeApp(win, 'overview')), 'career hub (season end, done)');
}

// ---------------------------------------------------------------------------
section('Knockout shootouts and penalty headlines');
// ---------------------------------------------------------------------------
{
  const matchStats = { possession: [50, 50], shots: [8, 8], shotsOnTarget: [3, 3], passAccuracy: [80, 80], corners: [2, 2] };
  // Ghana at 92 OVR, called up to the 2026 World Cup with seed 2.
  const mkGhana = () => {
    const st = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 2 });
    st.season = 1;
    st.pro.ovr = 92;
    st.stats = { apps: 12, goals: 14, assists: 6, motm: 3, ratingSum: 12 * 7.6, wins: 8, draws: 2, losses: 2 };
    st.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
    C.finishCareerSeason(st);
    return st;
  };
  // Win all three group matches 5-0 so the quarter-final draw is always reached.
  const winGroup = (st) => {
    const t = st.national.current;
    for (let md = 0; md < 3; md++) {
      const info = W.getNationalNextInfo(t);
      eq(info.stage, 'group', 'shootout case: group match');
      const r = W.finalizeNationalRound(st, {
        fixtureId: info.fixture.id, gf: 5, ga: 0, simulated: false,
        goalsFor: [{ minute: 10, playerId: 'pro', playerName: st.pro.name, assistId: null, assistName: null }],
        goalsAgainst: [], stats: matchStats,
        pro: { rating: 8.5, goals: 1, assists: 0, motm: true, minutesPlayed: 90 },
      });
      ok(!!r, 'shootout case: group win recorded');
    }
    eq(t.stage, 'qf', 'shootout case: through to the quarter-finals');
    eq(t.status, 'active', 'shootout case: tournament still active');
    const qfs = t.fixtures.filter((f) => f.stage === 'qf');
    ok(qfs.length === 4 && qfs.every((f) => !f.played), 'shootout case: QF draw is set');
  };

  // 1. Live-shaped QF draw with an explicit 3-5 shootout loss.
  {
    const st = mkGhana();
    const t = st.national.current;
    winGroup(st);
    const info = W.getNationalNextInfo(t);
    const me = NATIONS[t.nationId];
    const opp = NATIONS[info.oppId];
    const qf = W.finalizeNationalRound(st, {
      fixtureId: info.fixture.id, gf: 2, ga: 2, simulated: false, pens: { gf: 3, ga: 5 },
      goalsFor: [], goalsAgainst: [], stats: matchStats,
      pro: { rating: 7.4, goals: 1, assists: 0, motm: false, minutesPlayed: 90 },
    });
    ok(!!qf, 'QF shootout loss: result accepted');
    eq(qf.outcome, 'L', 'QF shootout loss: outcome');
    eq(qf.pens.gf, 3, 'QF shootout loss: user pens');
    eq(qf.pens.ga, 5, 'QF shootout loss: opponent pens');
    eq(qf.finish, 'qf', 'QF shootout loss: finish');
    eq(t.status, 'done', 'QF shootout loss: tournament done');
    eq(t.userFinish, 'qf', 'QF shootout loss: user finish');
    eq(qf.headline.title, `${opp.shortName} 2-2 ${me.shortName} (5-3 on penalties): the run ends here`, 'QF shootout loss: exit headline keeps score and pens in the same order');
    ok(!qf.headline.title.includes('(3-5 on penalties)'), 'QF shootout loss: headline does not flip the shootout score');
    ok(t.news.some((n) => n.title === qf.headline.title), 'QF shootout loss: news uses the same headline');
    const qfFixture = t.fixtures.find((f) => f.id === info.fixture.id);
    ok(qfFixture.played && qfFixture.penH != null && qfFixture.penA != null, 'QF shootout loss: shootout stored on the fixture');
    eq(qfFixture.penH, qfFixture.home === t.nationId ? 3 : 5, 'QF shootout loss: home pens stored from the user view');
    eq(qfFixture.penA, qfFixture.away === t.nationId ? 3 : 5, 'QF shootout loss: away pens stored from the user view');
    const html = nationalReviewBody(fakeApp(st, 'nation'), qf);
    clean(html, 'QF shootout review');
    ok(html.includes('on penalties'), 'QF shootout review: shows the shootout line');
    ok(html.includes('the run ends here'), 'QF shootout review: shows the exit headline');
    clean(nationTab(fakeApp(st, 'nation'), st), 'nation tab (shootout exit)');
  }

  // 2. A live-shaped knockout draw with no pens field runs its own shootout.
  {
    const st = mkGhana();
    const t = st.national.current;
    winGroup(st);
    const info = W.getNationalNextInfo(t);
    const qf = W.finalizeNationalRound(st, { fixtureId: info.fixture.id, gf: 1, ga: 1, simulated: false, goalsFor: [], goalsAgainst: [], stats: matchStats });
    ok(!!qf, 'auto shootout: accepted');
    ok(!!qf.pens && qf.pens.gf !== qf.pens.ga, 'auto shootout: pens are decided');
    eq(qf.outcome, qf.pens.gf > qf.pens.ga ? 'W' : 'L', 'auto shootout: outcome follows the pens');
    eq(qf.pens.gf, 5, 'auto shootout: user pens recorded');
    if (qf.outcome === 'W') eq(t.stage, 'sf', 'auto shootout: win moves to the semi-finals');
    else {
      eq(qf.finish, 'qf', 'auto shootout: loss ends the run');
      eq(t.status, 'done', 'auto shootout: done');
    }
  }

  // 3. Win the whole World Cup on penalties: QF, SF and final all 1-1 (5-4 pens).
  {
    const st = mkGhana();
    const t = st.national.current;
    winGroup(st);
    for (const stage of ['qf', 'sf', 'final']) {
      const info = W.getNationalNextInfo(t);
      eq(info.stage, stage, `pens champion: next stage is ${stage}`);
      const me = NATIONS[t.nationId];
      const opp = NATIONS[info.oppId];
      const r = W.finalizeNationalRound(st, {
        fixtureId: info.fixture.id, gf: 1, ga: 1, simulated: false, pens: { gf: 5, ga: 4 },
        goalsFor: [], goalsAgainst: [], stats: matchStats,
        pro: { rating: 7.8, goals: 0, assists: 0, motm: false, minutesPlayed: 90 },
      });
      ok(!!r, `pens champion: ${stage} accepted`);
      eq(r.outcome, 'W', `pens champion: ${stage} won on pens`);
      if (stage === 'qf') eq(r.headline.title, `${me.shortName} 1-1 ${opp.shortName} (5-4 on penalties): into the semi-finals!`, 'pens champion: QF headline');
      if (stage === 'sf') eq(r.headline.title, `${me.shortName} 1-1 ${opp.shortName} (5-4 on penalties): into the final!`, 'pens champion: SF headline');
      if (stage === 'final') {
        eq(r.finish, 'champion', 'pens champion: champion finish');
        eq(t.champion, t.nationId, 'pens champion: user nation is champion');
        ok(r.headline.title.includes('win the World Cup!'), 'pens champion: winners headline');
        ok(r.headline.body.includes('(5-4 on penalties)'), 'pens champion: final body has the shootout order and score');
        ok(!r.headline.body.includes('(4-5 on penalties)'), 'pens champion: final body does not flip the shootout score');
      }
    }
    eq(t.status, 'done', 'pens champion: tournament done');
    eq(t.userFinish, 'champion', 'pens champion: user finish champion');
    const sum = W.summarizeNationalTournament(t);
    eq(sum.finish, 'champion', 'pens champion: summary finish');
    eq(sum.championName, NATIONS[t.nationId].name, 'pens champion: summary champion');
    ok(t.record.won >= 6, 'pens champion: all matches won');
  }

  // 4. World Cup mode has the same penalty-exit headline order.
  {
    const wc = WC.createWorldCupState({ nationId: 'ghana', seed: 2 });
    for (let md = 0; md < 3; md++) {
      const info = WC.getWorldCupNextInfo(wc);
      eq(info.stage, 'group', 'WC shootout: group match');
      const r = WC.finalizeWorldCupRound(wc, {
        fixtureId: info.fixture.id, gf: 5, ga: 0, simulated: false,
        goalsFor: [{ minute: 10, playerId: 'wc-p', playerName: 'Pro', assistId: null, assistName: null }],
        goalsAgainst: [], stats: matchStats,
      });
      ok(!!r, 'WC shootout: group win recorded');
    }
    eq(wc.stage, 'qf', 'WC shootout: through to the QF');
    const info = WC.getWorldCupNextInfo(wc);
    const me = NATIONS[wc.nationId];
    const opp = NATIONS[info.oppId];
    const qf = WC.finalizeWorldCupRound(wc, { fixtureId: info.fixture.id, gf: 2, ga: 2, simulated: false, pens: { gf: 3, ga: 5 }, goalsFor: [], goalsAgainst: [], stats: matchStats });
    ok(!!qf, 'WC shootout: QF loss accepted');
    eq(qf.outcome, 'L', 'WC shootout: outcome');
    eq(qf.headline.title, `${opp.shortName} 2-2 ${me.shortName} (5-3 on penalties): the run ends here`, 'WC shootout: exit headline keeps score and pens in the same order');
    eq(wc.userFinish, 'qf', 'WC shootout: finish qf');
  }
}

// ---------------------------------------------------------------------------
section('Save validation and the 0-4000 fame migration');
// ---------------------------------------------------------------------------
{
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const S = await import('../src/state.js');

  // Legacy save: 0-100 reputation/fan love, no nation, no national block.
  const legacy = C.createCareerState({ ...NEW_CAREER, seed: 55 });
  legacy.ratings.reputation = 42;
  legacy.ratings.fans = 88;
  legacy.ratings.condition = 70;
  legacy.ratings.morale = 80;
  delete legacy.ratingsVersion;
  delete legacy.national;
  delete legacy.nationId;
  delete legacy.pro.nationId;
  delete legacy.pro.nation;
  delete legacy.ballonDors;
  delete legacy.ballonDorHistory;
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: legacy }));
  const loaded = S.loadSave();
  eq(loaded.career.ratings.reputation, 420, 'legacy reputation x10');
  eq(loaded.career.ratings.fans, 880, 'legacy fan love x10');
  eq(loaded.career.ratings.condition, 70, 'condition is not scaled');
  eq(loaded.career.ratingsVersion, 2, 'migrated save is version 2');
  eq(loaded.career.nationId, 'england', 'legacy save gets England as nation');
  eq(loaded.career.pro.nationId, 'england', 'legacy pro gets the nation id');
  eq(loaded.career.national.caps, 0, 'legacy save gets national defaults');
  eq(loaded.career.national.current, null, 'legacy save has no national tournament');
  ok(Array.isArray(loaded.career.national.history) && loaded.career.national.history.length === 0, 'legacy national history');
  eq(loaded.career.ballonDors, 0, 'legacy Ballon d Or count');
  ok(Array.isArray(loaded.career.ballonDorHistory), 'legacy Ballon d Or history array');
  eq(loaded.career.ratings.morale, 80, 'morale untouched');

  // Loading the migrated save again does not scale twice.
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify(loaded));
  const loaded2 = S.loadSave();
  eq(loaded2.career.ratings.reputation, 420, 'second load keeps reputation');
  eq(loaded2.career.ratings.fans, 880, 'second load keeps fan love');

  // Version 2 saves are not scaled.
  const fresh = C.createCareerState({ ...NEW_CAREER, seed: 56 });
  fresh.ratings.reputation = 300;
  fresh.ratings.fans = 640;
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: fresh }));
  eq(S.loadSave().career.ratings.reputation, 300, 'version 2 reputation is not scaled');
  eq(S.loadSave().career.ratings.fans, 640, 'version 2 fan love is not scaled');

  // Clamps and nation fallback.
  const wild = C.createCareerState({ ...NEW_CAREER, seed: 57 });
  wild.ratings.reputation = 99999;
  wild.ratings.fans = -50;
  wild.ratings.condition = 5;
  wild.ratings.morale = 500;
  wild.nationId = 'atlantis';
  wild.pro.nationId = 'nigeria';
  wild.ballonDors = 3.7;
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: wild }));
  const fixed = S.loadSave().career;
  eq(fixed.ratings.reputation, 4000, 'reputation clamps to 4000');
  eq(fixed.ratings.fans, 0, 'fan love clamps to 0');
  eq(fixed.ratings.condition, 35, 'condition clamps to 35');
  eq(fixed.ratings.morale, 100, 'morale clamps to 100');
  eq(fixed.nationId, 'nigeria', 'invalid nation falls back to the pro nation');
  eq(fixed.ballonDors, 3, 'Ballon d Or count is an integer');

  // A valid active national tournament survives a save/load round trip.
  const valid = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  valid.season = 3;
  valid.status = 'season-end';
  const tour = W.createNationalTournament(valid, { season: 3, seed: valid.seed });
  valid.national.current = tour;
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: valid }));
  const kept = S.loadSave().career;
  ok(!!kept.national.current, 'valid national tournament is kept');
  eq(kept.national.current?.year, 2028, 'kept tournament year');
  eq(kept.national.current?.fixtures.length, tour.fixtures.length, 'kept tournament fixtures');

  // Broken national tournaments are dropped instead of breaking the career.
  const corruptions = [
    ['group without 4 teams', (t) => { t.groups.A = ['ghana', 'nigeria']; }],
    ['unknown nation in a group', (t) => { t.groups.A[0] = 'atlantis'; }],
    ['wrong user group', (t) => { t.userGroup = 'Z'; }],
    ['nation mismatch', (t) => { t.nationId = 'england'; }],
    ['bad kind', (t) => { t.kind = 'olympics'; }],
    ['bad status', (t) => { t.status = 'paused'; }],
    ['bad stage', (t) => { t.stage = 'round16'; }],
    ['bad record', (t) => { t.record.won = -1; }],
    ['bad pro stats', (t) => { t.proStats.apps = 'many'; }],
    ['bad fixture', (t) => { t.fixtures[0].home = 'atlantis'; }],
    ['missing fixtures', (t) => { t.fixtures = []; }],
    ['bad finish', (t) => { t.userFinish = 'relegated'; }],
    ['bad champion', (t) => { t.champion = 'atlantis'; }],
    ['missing groupIds', (t) => { delete t.groupIds; }],
  ];
  for (const [label, mutate] of corruptions) {
    const c = JSON.parse(JSON.stringify(valid));
    mutate(c.national.current);
    globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: c }));
    const out = S.loadSave().career;
    eq(out.national.current, null, `corrupt tournament dropped: ${label}`);
    eq(out.nationId, 'ghana', `career still loads: ${label}`);
    ok(Array.isArray(out.fixtures) && out.fixtures.length > 0, `fixtures survive: ${label}`);
  }

  // lastCallup is validated: broken objects are dropped, real ones are kept.
  const callupBase = JSON.parse(JSON.stringify(valid));
  const badCallups = [
    ['missing fields', { junk: true }],
    ['bad kind', { season: 1, year: 2026, kind: 'olympics', name: 'World Cup', shortName: 'World Cup', calledUp: false, ovr: 81 }],
    ['missing calledUp', { season: 1, year: 2026, kind: 'worldcup', name: 'World Cup', shortName: 'World Cup', ovr: 81 }],
    ['string season', { season: '1', year: 2026, kind: 'worldcup', name: 'World Cup', shortName: 'World Cup', calledUp: false, ovr: 81 }],
    ['year zero', { season: 1, year: 0, kind: 'worldcup', name: 'World Cup', shortName: 'World Cup', calledUp: true, ovr: 81 }],
    ['not an object', 'World Cup'],
  ];
  for (const [label, bad] of badCallups) {
    const c = JSON.parse(JSON.stringify(callupBase));
    c.national.lastCallup = bad;
    globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: c }));
    const out = S.loadSave().career;
    eq(out.national.lastCallup, null, `corrupt lastCallup dropped: ${label}`);
    const html = nationTab(fakeApp(out, 'nation'), out);
    ok(!/undefined/.test(html), `corrupt lastCallup renders clean: ${label}`);
  }
  const goodCallup = { season: 1, year: 2026, kind: 'worldcup', name: 'World Cup', shortName: 'World Cup', calledUp: false, ovr: 81 };
  {
    const c = JSON.parse(JSON.stringify(callupBase));
    c.national.lastCallup = goodCallup;
    globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: c }));
    const out = S.loadSave().career;
    eq(out.national.lastCallup?.name, 'World Cup', 'valid lastCallup is kept');
    eq(out.national.lastCallup?.ovr, 81, 'valid lastCallup keeps the OVR');
    eq(out.national.lastCallup?.calledUp, false, 'valid lastCallup keeps the flag');
  }
  {
    // A valid lastCallup with no OVR gets the pro OVR as a safe default.
    const c = JSON.parse(JSON.stringify(callupBase));
    delete goodCallup.ovr;
    c.national.lastCallup = { ...goodCallup };
    globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: c }));
    const out = S.loadSave().career;
    eq(out.national.lastCallup?.ovr, out.pro.ovr, 'lastCallup OVR falls back to the pro OVR');
  }

  // A finished tournament also survives.
  const doneSt = C.createCareerState({ ...NEW_CAREER, nationId: 'ghana', seed: 1234 });
  doneSt.season = 1;
  doneSt.pro.ovr = 85;
  doneSt.stats = { apps: 12, goals: 12, assists: 5, motm: 2, ratingSum: 12 * 7.5, wins: 7, draws: 2, losses: 3 };
  doneSt.rivalStats.season = { apps: 12, goals: 3, assists: 2, ratingSum: 12 * 6.8 };
  C.finishCareerSeason(doneSt);
  let guard = 0;
  while (doneSt.national.current?.status === 'active' && guard++ < 12) {
    const res = W.simulateNationalMatch(doneSt);
    const r = res ? W.finalizeNationalRound(doneSt, res) : null;
    if (!r) break;
  }
  globalThis.localStorage.setItem(S.SAVE_KEY, JSON.stringify({ version: 1, career: doneSt }));
  const keptDone = S.loadSave().career;
  eq(keptDone.national.current?.status, 'done', 'finished tournament is kept');
  eq(keptDone.national.current?.userFinish, doneSt.national.current.userFinish, 'finished tournament keeps the finish');
  eq(keptDone.national.history.length, doneSt.national.history.length, 'history length survives');
  delete globalThis.localStorage;
}

// ---------------------------------------------------------------------------
if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Player Career national team and Ballon d\'Or checks passed.');
