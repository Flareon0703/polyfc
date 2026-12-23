// World Cup checks: squad generation, draw, attribute points, bracket
// progression, penalties, full simulated runs, live engine with nations and
// save validation. Run: node tools/check-world-cup.mjs

import { NATIONS, NATION_ORDER } from '../src/data/nations.js';
import { NATIONAL_STARS } from '../src/data/national-players.js';
import { getTeam } from '../src/data/teams.js';
import { ATTRIBUTE_KEYS, computeOvr } from '../src/data/players.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { MatchEngine } from '../src/engine/match.js';
import * as W from '../src/engine/worldcup.js';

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

// ---------------------------------------------------------------------------
section('Nations and squads');
// ---------------------------------------------------------------------------
eq(NATION_ORDER.length, 16, '16 nations');
ok(new Set(NATION_ORDER).size === 16, 'nation order has no duplicates');
for (const id of NATION_ORDER) {
  const n = NATIONS[id];
  ok(!!n, `nation ${id} exists`);
  const sq = W.buildNationSquad(id);
  eq(sq.length, 10, `${id} squad size`);
  const roles = sq.reduce((m, p) => { m[p.role] = (m[p.role] ?? 0) + 1; return m; }, {});
  eq(roles.GK, 2, `${id} GK count`);
  eq(roles.DEF, 3, `${id} DEF count`);
  eq(roles.MID, 3, `${id} MID count`);
  eq(roles.FWD, 2, `${id} FWD count`);
  ok(new Set(sq.map((p) => p.id)).size === 10, `${id} unique player ids`);
  ok(new Set(sq.map((p) => p.number)).size === 10, `${id} unique shirt numbers`);
  ok(new Set(sq.map((p) => p.name)).size === 10, `${id} unique player names`);
  for (const p of sq) {
    ok(p.ovr === computeOvr(p.attrs, p.role), `${id} ${p.name} OVR matches attrs`);
    ok(ATTRIBUTE_KEYS.every((k) => p.attrs[k] >= 25 && p.attrs[k] <= 99), `${id} ${p.name} attrs in range`);
  }
  const stars = sq.filter((p) => p.isMarquee);
  eq(stars.length, 1, `${id} squad has one star`);
  eq(stars[0]?.ovr, Math.max(...sq.map((p) => p.ovr)), `${id} star has the best OVR`);
  eq(stars[0]?.name, NATIONAL_STARS[id], `${id} star is the named star player`);
  const starters = W.getWorldCupStarters({ nationId: id, squad: sq });
  eq(starters.length, 7, `${id} starting VII size`);
  const sRoles = starters.reduce((m, p) => { m[p.role] = (m[p.role] ?? 0) + 1; return m; }, {});
  eq(JSON.stringify([sRoles.GK, sRoles.DEF, sRoles.MID, sRoles.FWD]), JSON.stringify([1, 2, 2, 2]), `${id} starting VII shape`);
  ok(getTeam(id)?.colors?.primary, `${id} has kit colors`);
  const sq2 = W.buildNationSquad(id);
  eq(JSON.stringify(sq2.map((p) => [p.id, p.name, p.ovr])), JSON.stringify(sq.map((p) => [p.id, p.name, p.ovr])), `${id} squad is deterministic`);
}
ok(getTeam('liverpool')?.stadium === 'Anfield', 'getTeam still resolves clubs');

// ---------------------------------------------------------------------------
section('Draw and fixtures');
// ---------------------------------------------------------------------------
{
  const st = W.createWorldCupState({ nationId: 'england', seed: 4242 });
  const all = Object.values(st.groups).flat();
  eq(all.length, 16, 'draw has 16 teams');
  eq(new Set(all).size, 16, 'draw has no duplicates');
  ok(Object.values(st.groups).every((g) => g.length === 4), 'each group has 4 teams');
  eq(st.fixtures.length, 24, '24 group fixtures');
  ok(st.fixtures.every((f) => f.stage === 'group' && f.group && f.round >= 1 && f.round <= 3), 'group fixture fields');
  const perTeam = {};
  for (const f of st.fixtures) { perTeam[f.home] = (perTeam[f.home] ?? 0) + 1; perTeam[f.away] = (perTeam[f.away] ?? 0) + 1; }
  ok(all.every((id) => perTeam[id] === 3), 'each team plays 3 group matches');
  ok(st.groups[st.userGroup].includes('england'), 'user group contains user nation');
  eq(st.ap, W.WC_START_AP, 'starting AP');
  eq(st.status, 'active', 'new state active');
  ok(st.news.length >= 2, 'opening news exists');
  const info = W.getWorldCupNextInfo(st);
  ok(info && info.stage === 'group' && info.roundLabel.includes('Group'), 'next info is a group match');
  eq(W.getWorldCupProgress(st), `Group ${st.userGroup} · Matchday 1 of 3`, 'progress label');
  // Only the user's next fixture can be finalized.
  const foreign = st.fixtures.find((f) => f.home !== 'england' && f.away !== 'england');
  eq(W.finalizeWorldCupRound(st, { fixtureId: foreign.id, gf: 5, ga: 0, goalsFor: [], goalsAgainst: [] }), null, 'foreign fixture rejected');
  eq(st.record.played, 0, 'foreign fixture leaves record alone');
  eq(foreign.played, false, 'foreign fixture stays unplayed');
  eq(W.getWorldCupNextInfo(st).fixture.id, info.fixture.id, 'next fixture unchanged after rejection');
  const tables = W.getWorldCupGroupTables(st);
  eq(tables.length, 4, 'four group tables');
  ok(tables.every((t) => t.rows.length === 4 && t.rows.every((r) => r.played === 0 && r.pts === 0)), 'tables start empty');
  // Draw is deterministic per seed and changes across seeds.
  const stA = W.createWorldCupState({ nationId: 'england', seed: 4242 });
  eq(JSON.stringify(stA.groups), JSON.stringify(st.groups), 'draw deterministic per seed');
  const stB = W.createWorldCupState({ nationId: 'england', seed: 9999 });
  ok(JSON.stringify(stB.groups) !== JSON.stringify(st.groups), 'draw changes with seed');
  eq(W.createWorldCupState({ nationId: 'narnia', seed: 1 }), null, 'unknown nation rejected');
}

// ---------------------------------------------------------------------------
section('Attribute points');
// ---------------------------------------------------------------------------
{
  const st = W.createWorldCupState({ nationId: 'england', seed: 77 });
  const fwd = st.squad.find((p) => p.role === 'FWD' && !p.isMarquee) ?? st.squad.find((p) => p.role === 'FWD');
  const before = { attr: fwd.attrs.shooting, ovr: fwd.ovr, ap: st.ap, squadOvr: W.getSquadOvr(st) };
  const r = W.upgradeSquadAttribute(st, fwd.id, 'shooting');
  ok(r.ok, 'upgrade succeeds with AP');
  eq(fwd.attrs.shooting, before.attr + 1, 'shooting +1');
  eq(st.ap, before.ap - 1, 'AP -1');
  eq(fwd.ovr, computeOvr(fwd.attrs, fwd.role), 'OVR recomputed');
  const lineup = W.getWorldCupStarters(st);
  const inXI = lineup.find((p) => p.id === fwd.id);
  if (inXI) eq(inXI.attrs.shooting, fwd.attrs.shooting, 'starter lineup uses upgraded attribute');
  // Upgrade until AP runs out.
  let guard = 0;
  while (st.ap > 0 && guard++ < 20) {
    ok(W.upgradeSquadAttribute(st, fwd.id, 'shooting').ok, 'spend remaining AP');
  }
  eq(st.ap, 0, 'AP can reach zero');
  const noAp = W.upgradeSquadAttribute(st, fwd.id, 'shooting');
  eq(noAp.ok, false, 'upgrade blocked with 0 AP');
  ok(!W.upgradeSquadAttribute(st, fwd.id, 'nonsense').ok, 'unknown attribute rejected');
  ok(!W.upgradeSquadAttribute(st, 'no-such-player', 'pace').ok, 'unknown player rejected');
  // Refill AP and check the 99 cap.
  st.ap = 200;
  fwd.attrs.pace = 98;
  fwd.ovr = computeOvr(fwd.attrs, fwd.role);
  ok(W.upgradeSquadAttribute(st, fwd.id, 'pace').ok, 'attribute can reach 99');
  eq(fwd.attrs.pace, 99, 'attribute at 99');
  eq(fwd.ovr, computeOvr(fwd.attrs, fwd.role), 'OVR in sync at 99');
  const maxed = W.upgradeSquadAttribute(st, fwd.id, 'pace');
  eq(maxed.ok, false, 'maxed attribute rejected');
  eq(fwd.attrs.pace, 99, 'attribute stays at 99');
  eq(st.ap, 199, 'rejected upgrade spends no AP');
}

// ---------------------------------------------------------------------------
section('Forced win path: group -> QF -> SF -> Final -> champions');
// ---------------------------------------------------------------------------
function goalForUser(st) {
  const p = st.squad.find((x) => x.role === 'FWD') ?? st.squad[0];
  return { playerId: p.id, playerName: p.name, assistId: null, assistName: null, clubId: st.nationId };
}
function goalForOpp(st, info) {
  const oppSquad = W.buildNationSquad(info.oppId);
  const p = oppSquad.find((x) => x.role === 'FWD') ?? oppSquad[0];
  return { playerId: p.id, playerName: p.name, assistId: null, assistName: null, clubId: info.oppId };
}
function fakeResult(st, gf, ga, simulated = false) {
  const info = W.getWorldCupNextInfo(st);
  const goalsFor = Array.from({ length: gf }, (_, i) => ({ ...goalForUser(st), minute: 5 + i * 7 }));
  const goalsAgainst = Array.from({ length: ga }, (_, i) => ({ ...goalForOpp(st, info), minute: 9 + i * 9 }));
  return {
    fixtureId: info.fixture.id, oppId: info.oppId, isHome: info.isHome, gf, ga, goalsFor, goalsAgainst, simulated,
    stats: { possession: [55, 45], shots: [gf + 5, ga + 4], shotsOnTarget: [gf + 2, ga + 1], passAccuracy: [84, 78], corners: [4, 3] },
  };
}
{
  const st = W.createWorldCupState({ nationId: 'brazil', seed: 2026 });
  const stagesSeen = [];
  const reviews = [];
  let guard = 0;
  while (st.status === 'active' && guard++ < 10) {
    const info = W.getWorldCupNextInfo(st);
    stagesSeen.push(info.stage);
    const rev = W.finalizeWorldCupRound(st, fakeResult(st, 2, 0));
    ok(!!rev, 'champion run review exists');
    ok(rev.pens === null, 'no penalties in a 2-0 win');
    ok(rev.apGain >= 4, 'AP gain for win + 2 goals');
    ok(rev.nextFixture || rev.finish === 'champion', 'review has next step or finish');
    reviews.push(rev);
  }
  eq(JSON.stringify(stagesSeen), JSON.stringify(['group', 'group', 'group', 'qf', 'sf', 'final']), 'champion path stages');
  eq(st.status, 'done', 'champion run done');
  eq(st.userFinish, 'champion', 'userFinish champion');
  eq(st.champion, 'brazil', 'champion is user nation');
  eq(reviews[0].apGain, 5, '2-0 win earns 5 AP');
  eq(reviews[reviews.length - 1].apGain, 2 + 2 + 1 + 5, 'final win gives +5 AP bonus');
  eq(st.ap, W.WC_START_AP + reviews.reduce((s, r) => s + r.apGain, 0), 'AP total = start + all gains');
  eq(st.apEarned, reviews.reduce((s, r) => s + r.apGain, 0), 'apEarned counts match gains only');
  eq(st.record.played, 6, 'champion plays 6 matches');
  eq(st.record.won, 6, 'champion wins 6');
  eq(st.record.gf, 12, 'goals for');
  eq(st.record.ga, 0, 'goals against');
  eq(W.getWorldCupNextInfo(st), null, 'no next match when done');
  eq(W.getWorldCupProgress(st), 'World Champions', 'progress label after title');
  // Full bracket is played.
  ok(st.fixtures.filter((f) => f.stage === 'qf').length === 4, '4 quarter-finals');
  ok(st.fixtures.filter((f) => f.stage === 'sf').length === 2, '2 semi-finals');
  ok(st.fixtures.filter((f) => f.stage === 'final').length === 1, '1 final');
  ok(st.fixtures.every((f) => f.played), 'all fixtures played');
  ok(st.fixtures.filter((f) => f.stage !== 'group').every((f) => f.penH === undefined || f.penH !== f.penA), 'shootouts never level');
  for (const g of W.WC_GROUP_IDS) {
    const rows = W.computeGroupTable(st, g);
    eq(rows.reduce((s, r) => s + r.played, 0), 12, `group ${g} total played rows`);
    eq(rows.reduce((s, r) => s + r.won, 0), rows.reduce((s, r) => s + r.lost, 0), `group ${g} wins = losses`);
    eq(rows.reduce((s, r) => s + r.gf, 0), rows.reduce((s, r) => s + r.ga, 0), `group ${g} gf = ga`);
    ok(rows[0].pts >= rows[1].pts && rows[1].pts >= rows[2].pts, `group ${g} sorted by points`);
  }
  // Upgrades are closed after the tournament.
  const p = st.squad[0];
  st.ap = 5;
  ok(!W.upgradeSquadAttribute(st, p.id, 'pace').ok, 'upgrades blocked after tournament');
  // Extra finalize is ignored.
  eq(W.finalizeWorldCupRound(st, fakeResult0(st)), null, 'finalize ignored when done');
  ok(st.news.length > 0 && st.news.some((n) => n.tag === 'World Champions'), 'champion news entry');
}
function fakeResult0(st) {
  return { fixtureId: st.fixtures[0].id, gf: 1, ga: 0, goalsFor: [], goalsAgainst: [], stats: { possession: [50, 50], shots: [1, 1], shotsOnTarget: [1, 0], passAccuracy: [80, 80], corners: [1, 1] } };
}

// ---------------------------------------------------------------------------
section('Group-stage exit still finishes the bracket');
// ---------------------------------------------------------------------------
{
  const st = W.createWorldCupState({ nationId: 'jamaica', seed: 555 });
  const reviews = [];
  for (let i = 0; i < 3; i++) reviews.push(W.finalizeWorldCupRound(st, fakeResult(st, 0, 1)));
  eq(st.status, 'done', 'group exit ends tournament');
  eq(st.userFinish, 'group', 'finish is group');
  ok(!!st.champion && st.champion !== 'jamaica', 'another nation wins the cup');
  eq(st.record.played, 3, 'played 3 group matches');
  eq(st.record.lost, 3, 'lost 3 group matches');
  eq(reviews[2].finish, 'group', 'last review carries finish');
  eq(reviews[2].nextFixture, null, 'no next fixture after exit');
  ok(st.fixtures.filter((f) => f.stage === 'qf').length === 4, 'QF created after exit');
  ok(st.fixtures.filter((f) => f.stage === 'sf').length === 2, 'SF simulated after exit');
  ok(st.fixtures.filter((f) => f.stage === 'final').length === 1 && st.fixtures.find((f) => f.stage === 'final').played, 'final simulated after exit');
  ok(st.fixtures.every((f) => f.played), 'full bracket complete after group exit');
  eq(reviews[0].apGain, 2, '0-1 defeat still earns 2 AP');
  eq(st.apEarned, 6, 'apEarned after three defeats');
  eq(st.ap, W.WC_START_AP + 6, 'AP total after three defeats');
  const next = W.getWorldCupNextInfo(st);
  eq(next, null, 'no next match after exit');
  // Group tie-breaks: table rows all have pos 1..4.
  for (const g of W.WC_GROUP_IDS) eq(W.computeGroupTable(st, g).map((r) => r.pos).join(','), '1,2,3,4', `group ${g} positions`);
}

// ---------------------------------------------------------------------------
section('Knockout penalties');
// ---------------------------------------------------------------------------
{
  const st = W.createWorldCupState({ nationId: 'france', seed: 808 });
  for (let i = 0; i < 3; i++) W.finalizeWorldCupRound(st, fakeResult(st, 2, 0));
  eq(st.stage, 'qf', 'reached QF');
  const qfInfo = W.getWorldCupNextInfo(st);
  const rev = W.finalizeWorldCupRound(st, fakeResult(st, 1, 1));
  ok(rev.pens && rev.pens.gf !== rev.pens.ga, 'shootout has a winner');
  ok(rev.outcome === (rev.pens.gf > rev.pens.ga ? 'W' : 'L'), 'outcome follows shootout');
  const fx = st.fixtures.find((f) => f.id === qfInfo.fixture.id);
  ok(fx.penH != null && fx.penA != null && fx.penH !== fx.penA, 'shootout stored on fixture');
  eq(fx.scoreH === fx.scoreA, true, 'fixture score stays level');
  if (rev.outcome === 'W') {
    eq(st.stage, 'sf', 'shootout win advances to SF');
    eq(rev.finish, null, 'no finish after shootout win');
    eq(rev.nextFixture?.stage, 'sf', 'next fixture is SF');
    // Supply explicit pens object and make sure it is respected.
    const sfInfo = W.getWorldCupNextInfo(st);
    const r2 = fakeResult(st, 0, 0);
    r2.pens = { gf: 4, ga: 3 };
    const rev2 = W.finalizeWorldCupRound(st, r2);
    eq(rev2.pens.gf, 4, 'explicit pens gf');
    eq(rev2.pens.ga, 3, 'explicit pens ga');
    eq(rev2.outcome, 'W', 'explicit pens win');
    eq(st.stage, 'final', 'advanced to final via pens');
    const sfx = st.fixtures.find((f) => f.id === sfInfo.fixture.id);
    const isHome = sfx.home === 'france';
    eq(isHome ? sfx.penH : sfx.penA, 4, 'explicit pens stored home/away');
  } else {
    eq(st.status, 'done', 'shootout loss ends tournament');
    eq(st.userFinish, 'qf', 'finish is qf');
    eq(rev.finish, 'qf', 'review finish qf');
    ok(st.fixtures.some((f) => f.stage === 'final' && f.played), 'rest of bracket simulated');
    ok(!!st.champion, 'champion set after QF exit');
  }
  // CPU knockout fixtures that end level also get a shootout.
  const ko = st.fixtures.filter((f) => f.stage !== 'group' && f.played && f.scoreH === f.scoreA);
  ok(ko.every((f) => f.penH != null && f.penH !== f.penA), 'every drawn knockout tie has pens');
}

// ---------------------------------------------------------------------------
section('Random simulated tournaments');
// ---------------------------------------------------------------------------
{
  const finishes = {};
  for (let seed = 1; seed <= 14; seed++) {
    const nationId = NATION_ORDER[(seed * 3) % 16];
    const st = W.createWorldCupState({ nationId, seed: seed * 131 });
    let guard = 0;
    let apFromReviews = 0;
    while (st.status === 'active' && guard++ < 12) {
      const res = W.simulateWorldCupMatch(st);
      ok(!!res, `seed ${seed}: sim result`);
      ok(Number.isFinite(res.gf) && Number.isFinite(res.ga) && res.gf >= 0 && res.ga >= 0, `seed ${seed}: valid score`);
      ok(res.stats.possession[0] + res.stats.possession[1] === 100, `seed ${seed}: possession sums to 100`);
      for (const g of [...res.goalsFor, ...res.goalsAgainst]) {
        ok(typeof g.playerName === 'string' && g.playerName.length > 0 && g.minute >= 0 && g.minute <= 90, `seed ${seed}: goal has name and minute`);
      }
      eq(res.goalsFor.length, res.gf, `seed ${seed}: goalsFor count`);
      eq(res.goalsAgainst.length, res.ga, `seed ${seed}: goalsAgainst count`);
      const rev = W.finalizeWorldCupRound(st, res);
      ok(!!rev, `seed ${seed}: review`);
      ok(rev.headline?.title && rev.headline?.body, `seed ${seed}: headline text`);
      const wantGain = 2 + (rev.outcome === 'W' ? 2 : rev.outcome === 'D' ? 1 : 0) + (rev.gf >= 2 ? 1 : 0) + (rev.finish === 'champion' ? 5 : 0);
      eq(rev.apGain, wantGain, `seed ${seed}: AP gain matches rules`);
      apFromReviews += rev.apGain;
      if (st.status === 'active') {
        const n = W.getWorldCupNextInfo(st);
        ok(!!n, `seed ${seed}: next info while active`);
        ok(!n.fixture.played, `seed ${seed}: next fixture unplayed`);
      }
    }
    eq(st.status, 'done', `seed ${seed}: tournament finished`);
    ok(['champion', 'runner-up', 'sf', 'qf', 'group'].includes(st.userFinish), `seed ${seed}: valid finish`);
    finishes[st.userFinish] = (finishes[st.userFinish] ?? 0) + 1;
    eq(st.ap, W.WC_START_AP + apFromReviews, `seed ${seed}: AP accounting`);
    eq(st.apEarned, apFromReviews, `seed ${seed}: AP earned accounting`);
    eq(st.record.played, W.getUserFixtures(st).filter((f) => f.played).length, `seed ${seed}: record matches fixtures`);
    eq(st.record.won + st.record.drawn + st.record.lost, st.record.played, `seed ${seed}: W+D+L = played`);
    ok(!!st.champion, `seed ${seed}: champion decided`);
    ok(st.fixtures.every((f) => f.played), `seed ${seed}: every fixture played`);
    ok(st.fixtures.filter((f) => f.stage === 'qf').length === 4 && st.fixtures.filter((f) => f.stage === 'sf').length === 2 && st.fixtures.filter((f) => f.stage === 'final').length === 1, `seed ${seed}: bracket shape`);
    ok(W.getUserFixtures(st).every((f, i, arr) => i === 0 || (f.stage === 'group' ? 0 : ['group', 'qf', 'sf', 'final'].indexOf(f.stage)) >= (arr[i - 1].stage === 'group' ? 0 : ['group', 'qf', 'sf', 'final'].indexOf(arr[i - 1].stage))), `seed ${seed}: user fixtures in order`);
    const scorers = W.getWorldCupTopScorers(st, 5);
    ok(scorers.length > 0 && scorers[0].goals >= 1, `seed ${seed}: golden boot has goals`);
    if (st.userFinish === 'champion') eq(st.userFinish === 'champion' && W.worldCupFinishLabel(st.userFinish), 'World Champions', `seed ${seed}: champion label`);
    ok(!/stage stage/i.test(W.worldCupFinishSentence(st.userFinish)), `seed ${seed}: finish sentence reads well`);
  }
  console.log('finish distribution:', JSON.stringify(finishes));
  ok(Object.keys(finishes).length >= 2, 'simulated runs produce different outcomes');
}

// ---------------------------------------------------------------------------
section('Live engine with nations');
// ---------------------------------------------------------------------------
{
  const st = W.createWorldCupState({ nationId: 'england', seed: 3131 });
  const setup = W.getWorldCupMatchSetup(st);
  const nationTeam = (id, players) => {
    const n = NATIONS[id];
    return {
      clubId: id, name: n.name, code: n.code, shortName: n.shortName,
      styleId: n.playstyle, style: getStyleEngine(n.playstyle), players,
    };
  };
  for (const minutes of [2]) {
    const eng = new MatchEngine({
      userTeam: nationTeam(st.nationId, setup.userLineup),
      oppTeam: nationTeam(setup.info.oppId, setup.oppLineup),
      minutes, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'authentic',
      userControl: 'ai', userIsHome: true, seed: 99,
    });
    const dt = 1 / 60;
    let steps = 0;
    let halfSwitched = false;
    let bad = null;
    while (eng.phase !== 'fulltime' && steps < 60 * 60 * 30) {
      if (eng.phase === 'halftime') {
        if (!halfSwitched) { halfSwitched = true; eng.resumeSecondHalf(); } else break;
      }
      eng.step(dt, {});
      eng.drainEvents();
      steps++;
      for (const p of eng.players) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.stamina)) bad = p.name;
      }
      if (!Number.isFinite(eng.ball.x) || !Number.isFinite(eng.ball.z)) bad = 'ball';
      if (bad) break;
    }
    eq(eng.phase, 'fulltime', 'nation match reaches full time');
    eq(bad, null, 'nation match keeps finite state');
    ok(eng.players.length === 14, '14 players on the pitch');
    const s = eng.getMatchStats();
    ok(s.possession[0] + s.possession[1] === 100, 'live nation match possession sums to 100');
    ok(eng.getUserRatings().every((r) => Number.isFinite(r.rating)), 'user ratings finite');
    ok(eng.players.every((p) => p.team.clubId === st.nationId || p.team.clubId === setup.info.oppId), 'player teams are nations');
  }
}

// ---------------------------------------------------------------------------
section('Live-shaped result reporting');
// ---------------------------------------------------------------------------
{
  // Find a seed where the user's first match is away.
  let st = null;
  let info = null;
  for (const nationId of ['japan', 'ireland', 'jamaica', 'ghana', 'england']) {
    for (let seed = 1; seed < 60 && !st; seed++) {
      const s = W.createWorldCupState({ nationId, seed });
      const n = W.getWorldCupNextInfo(s);
      if (n && !n.isHome) { st = s; info = n; }
    }
    if (st) break;
  }
  ok(!!st, 'found an away group fixture');
  if (st) {
    const me = st.squad.find((p) => p.role === 'FWD');
    const oppPlayer = W.buildNationSquad(info.oppId).find((p) => p.role === 'FWD');
    const live = {
      fixtureId: info.fixture.id, oppClubId: info.oppId, isHome: false, gf: 3, ga: 1,
      goalsFor: [
        { playerId: me.id, playerName: me.name, assistId: null, assistName: null, minute: 12, clubId: st.nationId },
        { playerId: me.id, playerName: me.name, assistId: null, assistName: null, minute: 44, clubId: st.nationId },
        { playerId: 'own-goal', playerName: oppPlayer.name, assistId: null, assistName: null, minute: 70, clubId: st.nationId },
      ],
      goalsAgainst: [
        { playerId: oppPlayer.id, playerName: oppPlayer.name, assistId: null, assistName: null, minute: 30, clubId: info.oppId },
      ],
      stats: { possession: [46, 54], shots: [11, 9], shotsOnTarget: [6, 3], passAccuracy: [81, 85], corners: [2, 5] },
      simulated: false, pro: { rating: 6.5, goals: 0, assists: 0, motm: false, minutesPlayed: 90 },
    };
    const rev = W.finalizeWorldCupRound(st, live);
    ok(!!rev, 'live-shaped result accepted');
    eq(rev.outcome, 'W', 'live away win outcome');
    eq(rev.isHome, false, 'review keeps away flag');
    eq(rev.simulated, false, 'review keeps live flag');
    eq(rev.apGain, 2 + 2 + 1, 'live 3-1 win earns 5 AP');
    eq(st.record.played, 1, 'live result recorded');
    eq(st.record.gf, 3, 'live GF counted for user');
    eq(st.record.ga, 1, 'live GA counted for user');
    const fx = st.fixtures.find((f) => f.id === info.fixture.id);
    eq(fx.scoreH, 1, 'away user score stored on home side');
    eq(fx.scoreA, 3, 'away user score stored on away side');
    eq(rev.goalsFor.length, 3, 'live goals for kept');
    const boot = W.getWorldCupTopScorers(st, 10);
    const row = boot.find((r) => r.playerId === me.id);
    ok(row && row.goals === 2, 'live goals credited to user scorer');
  }
  // Missing stats fall back to defaults instead of crashing.
  const st2 = W.createWorldCupState({ nationId: 'england', seed: 11 });
  const info2 = W.getWorldCupNextInfo(st2);
  const rev2 = W.finalizeWorldCupRound(st2, { fixtureId: info2.fixture.id, gf: 0, ga: 0, simulated: true });
  ok(rev2 && Array.isArray(rev2.stats.possession) && rev2.stats.possession.length === 2, 'missing stats fall back to defaults');
  eq(rev2.apGain, 3, '0-0 draw earns 3 AP');
}

// ---------------------------------------------------------------------------
section('Save validation');
// ---------------------------------------------------------------------------
{
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const S = await import('../src/state.js');
  const base = S.defaultSave();
  eq(base.worldCup, null, 'default worldCup is null');
  const good = W.createWorldCupState({ nationId: 'spain', seed: 5 });
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: good });
  const loaded = S.loadSave();
  ok(loaded.worldCup && loaded.worldCup.nationId === 'spain' && loaded.worldCup.squad.length === 10, 'valid worldCup save loads');
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, nationId: 'atlantis' } });
  eq(S.loadSave().worldCup, null, 'bad nation worldCup is dropped');
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, squad: 'nope' } });
  eq(S.loadSave().worldCup, null, 'bad squad worldCup is dropped');
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, ap: 'lots' } });
  eq(S.loadSave().worldCup, null, 'bad AP worldCup is dropped');
  for (const [label, patch] of [
    ['negative AP', { ap: -5 }],
    ['empty squad', { squad: [] }],
    ['null squad entry', { squad: [null, ...good.squad.slice(1)] }],
    ['duplicate player ids', { squad: [good.squad[0], ...good.squad.slice(0, 9)] }],
    ['broken attrs', { squad: [{ ...good.squad[0], attrs: {} }, ...good.squad.slice(1)] }],
    ['bad status', { status: 'weird' }],
    ['bad stage', { stage: 'foo' }],
    ['bad round', { round: 0 }],
    ['bad groups', { groups: { ...good.groups, A: ['brazil'] } }],
    ['bad news', { news: 'nope' }],
    ['bad record', { record: { ...good.record, played: 'one' } }],
    ['bad finish', { userFinish: 'winner' }],
    ['bad champion', { champion: 'atlantis' }],
    ['old fictional player id', { squad: [{ ...good.squad[0], id: 'england-marcus-kane', name: 'Marcus Kane' }, ...good.squad.slice(1)] }],
  ]) {
    store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, ...patch } });
    eq(S.loadSave().worldCup, null, `${label} worldCup is dropped`);
  }
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, apEarned: 'x', difficultyId: '???', scorers: null } });
  const fixed = S.loadSave().worldCup;
  ok(fixed && fixed.apEarned === 0 && fixed.difficultyId === 'pro' && fixed.scorers && typeof fixed.scorers === 'object', 'loose fields are normalized');
  store[S.SAVE_KEY] = JSON.stringify({ ...base, worldCup: { ...good, apVersion: undefined, apEarned: 11 } });
  const legacy = S.loadSave().worldCup;
  ok(legacy && legacy.apEarned === 8 && legacy.apVersion === 2, 'legacy apEarned is converted to match-only gains');
  store[S.SAVE_KEY] = JSON.stringify({ ...base, manager: null, career: null });
  eq(S.loadSave().worldCup, null, 'missing worldCup stays null');
  delete globalThis.localStorage;
}

console.log(failures === 0 ? '\nWorld Cup checks: ALL PASS' : `\nWorld Cup checks: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
