// Dev smoke checks for the PolyFC engines. Run: node tools/smoke.mjs [match|manager|career|all]
import { MatchEngine } from '../src/engine/match.js';
import { CLUBS, CLUB_IDS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';
import * as M from '../src/engine/manager.js';
import * as C from '../src/engine/career.js';
import { getProEffectiveAttrs } from '../src/engine/lineup.js';

function teamConfig(clubId, styleId) {
  const club = CLUBS[clubId];
  const sid = styleId ?? club.playstyle;
  return {
    clubId, name: club.name, code: club.code, shortName: club.shortName,
    styleId: sid, style: getStyleEngine(sid), players: buildClubLineup(clubId, { styleId: sid }),
  };
}

function runAI(userClub, oppClub, seed, minutes = 4, difficulty = 'pro') {
  const eng = new MatchEngine({
    userTeam: teamConfig(userClub), oppTeam: teamConfig(oppClub), minutes,
    difficultyId: difficulty, difficulty: DIFFICULTIES[difficulty], userControl: 'ai', userIsHome: true, seed,
  });
  const dt = 1 / 60;
  let steps = 0;
  let halfSwitched = false;
  const evCounts = {};
  let bad = null;
  while (eng.phase !== 'fulltime' && steps < 60 * 60 * 60) {
    if (eng.phase === 'halftime') { if (!halfSwitched) { halfSwitched = true; eng.resumeSecondHalf(); } else break; }
    const before = eng.events.length;
    eng.step(dt, {});
    for (const ev of eng.drainEvents()) evCounts[ev.type] = (evCounts[ev.type] ?? 0) + 1;
    steps++;
    for (const p of eng.players) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.stamina)) { bad = { p: p.name, x: p.x, z: p.z }; break; }
    }
    if (!Number.isFinite(eng.ball.x) || !Number.isFinite(eng.ball.y) || !Number.isFinite(eng.ball.z)) { bad = { ball: eng.ball }; break; }
    if (bad) break;
    void before;
  }
  return { eng, evCounts, steps, bad, stats: eng.getMatchStats(), score: [eng.teams[0].score, eng.teams[1].score] };
}

function testMatch() {
  console.log('--- AI vs AI matches ---');
  const pairs = [['northbridge', 'kingsmoor'], ['redhaven', 'solaris'], ['ironvale', 'verdant'], ['meridian', 'blackwater'], ['kingsmoor', 'blackwater'], ['blackwater', 'northbridge']];
  for (let i = 0; i < pairs.length; i++) {
    for (let seed = 1; seed <= 2; seed++) {
      const r = runAI(pairs[i][0], pairs[i][1], seed * 7 + i);
      const s = r.stats;
      console.log(
        `${pairs[i][0]} ${r.score[0]}-${r.score[1]} ${pairs[i][1]} [seed ${seed * 7 + i}] phase=${r.eng.phase} bad=${r.bad ? JSON.stringify(r.bad) : 'no'}`,
        `poss ${s.possession.join('/')} shots ${s.shots.join('/')} sot ${s.shotsOnTarget.join('/')} passAcc ${s.passAccuracy.join('/')} passes ${s.passes.join('/')} saves ${s.saves.join('/')} corners ${s.corners.join('/')} tackles ${s.tackles.join('/')}`,
        `ev ${JSON.stringify(r.evCounts)}`,
      );
    }
  }
  // One full sample with events listing
  const r = runAI('northbridge', 'redhaven', 42);
  const goals = r.eng.events.filter((e) => e.type === 'goal');
  console.log('Sample timeline:', r.eng.events.filter((e) => ['goal', 'save', 'corner', 'post', 'halftime', 'fulltime'].includes(e.type)).map((e) => e.type === 'goal' ? `GOAL ${e.minute}' ${e.scorerName} (${e.assistName ?? '-'}) ${e.score.join('-')}` : e.type === 'save' ? `save ${e.catch ? 'catch' : 'parry'}` : e.type).join(' | '));
  console.log('Goals sample:', JSON.stringify(goals.slice(0, 3)));
  console.log('MOTM:', r.eng.getMotm()?.name, r.eng.getMotm()?.rating);
  console.log('Ratings:', r.eng.getUserRatings().map((p) => `${p.name.slice(0, 12)} ${p.rating}`).join(', '));
}

function testUserControls() {
  console.log('--- User-controlled match (team mode) ---');
  const eng = new MatchEngine({
    userTeam: teamConfig('northbridge'), oppTeam: teamConfig('blackwater'), minutes: 2,
    difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'team', userIsHome: true, seed: 5,
  });
  const dt = 1 / 60;
  let t = 0; let steps = 0; let bad = null;
  while (eng.phase !== 'fulltime' && steps < 60 * 60 * 30) {
    if (eng.phase === 'halftime') { eng.resumeSecondHalf(); }
    t += dt;
    const input = { mx: Math.sin(t * 0.7) * 0.6, mz: 1, sprint: Math.sin(t * 1.3) > 0.2, pass: (Math.floor(t * 60) % 37 === 0), switchPlayer: Math.floor(t * 60) % 311 === 0, shootHeld: Math.floor(t * 60) % 90 > 45 && Math.floor(t * 60) % 90 < 85, shootUp: Math.floor(t * 60) % 90 === 85, shootDown: Math.floor(t * 60) % 211 === 0 };
    eng.step(dt, input);
    eng.drainEvents();
    steps++;
    for (const p of eng.players) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) { bad = p.name; break; }
    if (bad) break;
  }
  console.log('team mode result', eng.teams[0].score, '-', eng.teams[1].score, 'phase', eng.phase, 'bad', bad, 'stats', JSON.stringify(eng.getMatchStats()));

  console.log('--- Pro career match (pro mode) ---');
  const st = C.createCareerState({ name: 'Test Pro', position: 'ST', originId: 'dockyard', styleId: 'press', clubId: 'redhaven', seed: 3 });
  st.ratings.condition = 100;
  const setup = C.getCareerMatchSetup(st);
  const oppClub = setup.info.oppId;
  const userClub = CLUBS[st.pro.clubId];
  const userTeam = { clubId: st.pro.clubId, name: userClub.name, code: userClub.code, shortName: userClub.shortName, styleId: st.pro.styleId, style: getStyleEngine(st.pro.styleId), players: setup.userLineup };
  const oppTeam = { clubId: oppClub, name: setup.info.opp.name, code: setup.info.opp.code, shortName: setup.info.opp.shortName, styleId: setup.info.opp.playstyle, style: getStyleEngine(setup.info.opp.playstyle), players: setup.oppLineup };
  const eng2 = new MatchEngine({ userTeam, oppTeam, minutes: 2, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'pro', userIsHome: setup.info.isHome, seed: 9 });
  let t2 = 0; let steps2 = 0;
  while (eng2.phase !== 'fulltime' && steps2 < 60 * 60 * 30) {
    if (eng2.phase === 'halftime') eng2.resumeSecondHalf();
    t2 += dt;
    const frame = Math.floor(t2 * 60);
    const input = { mx: Math.cos(t2 * 0.9) * 0.5, mz: 0.9, sprint: frame % 200 < 120, pass: frame % 45 === 0, shootHeld: frame % 120 > 50 && frame % 120 < 100, shootUp: frame % 120 === 100, shootDown: frame % 260 === 0, switchPlayer: false };
    eng2.step(dt, input);
    eng2.drainEvents();
    steps2++;
  }
  console.log('pro mode result', eng2.teams[0].score, '-', eng2.teams[1].score, 'phase', eng2.phase, 'pro exists', !!eng2.proPlayer, 'active', eng2.activePlayer()?.name, 'pro stats', JSON.stringify(eng2.proPlayer?.stats), 'rating', eng2.proPlayer?.rating);
  console.log('stats', JSON.stringify(eng2.getMatchStats()));
}

function extractResult(eng, info, isHome, userClubId, oppClubId) {
  const homeIsUser = isHome;
  const gf = eng.teams[0].score;
  const ga = eng.teams[1].score;
  const goalsFor = [];
  const goalsAgainst = [];
  for (const e of eng.events) {
    if (e.type !== 'goal') continue;
    const g = { playerId: e.scorerId, playerName: e.scorerName, assistId: e.assistId, assistName: e.assistName, minute: e.minute, clubId: e.team === 0 ? userClubId : oppClubId };
    if (e.team === 0) goalsFor.push(g); else goalsAgainst.push(g);
  }
  const s = eng.getMatchStats();
  return {
    fixtureId: info.fixture.id, oppClubId, isHome, gf, ga, goalsFor, goalsAgainst,
    stats: { possession: [s.possession[0], s.possession[1]], shots: [...s.shots], shotsOnTarget: [...s.shotsOnTarget], passAccuracy: [...s.passAccuracy], corners: [...s.corners] },
    simulated: false,
    pro: { rating: eng.proPlayer?.rating ?? 6.5, goals: eng.proPlayer?.stats.goals ?? 0, assists: eng.proPlayer?.stats.assists ?? 0, motm: eng.getMotm()?.id === 'pro', minutesPlayed: 70 },
  };
}

function testManager() {
  console.log('--- Manager mode season ---');
  const st = M.createManagerState({ managerName: 'Test Boss', archetypeId: 'motivator', clubId: 'redhaven', seed: 11 });
  let steps = 0; let bad = null;
  while (st.status === 'active' && steps < 30) {
    const setup = M.getManagerMatchSetup(st);
    const info = setup.info;
    let res;
    if (steps % 2 === 0) {
      res = M.simulateManagerMatch(st);
    } else {
      const userClub = CLUBS[st.clubId];
      const eng = new MatchEngine({
        userTeam: { clubId: st.clubId, name: userClub.name, code: userClub.code, shortName: userClub.shortName, styleId: st.styleId, style: getStyleEngine(st.styleId), players: setup.userLineup },
        oppTeam: { clubId: info.oppId, name: info.opp.name, code: info.opp.code, shortName: info.opp.shortName, styleId: info.opp.playstyle, style: getStyleEngine(info.opp.playstyle), players: setup.oppLineup },
        minutes: 1, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'ai', userIsHome: info.isHome, seed: 100 + steps,
      });
      let k = 0; let half = false;
      while (eng.phase !== 'fulltime' && k < 60000) {
        if (eng.phase === 'halftime') { if (half) break; half = true; eng.resumeSecondHalf(); }
        eng.step(1 / 60, {}); eng.drainEvents(); k++;
      }
      res = extractResult(eng, info, info.isHome, st.clubId, info.oppId);
    }
    const rev = M.finalizeManagerRound(st, res);
    if (!rev) { bad = 'no review round ' + steps; break; }
    if (steps === 0) console.log('First review:', rev.headline.title, '| deltas', JSON.stringify(rev.deltas), '| overall', rev.overall, rev.grade);
    steps++;
  }
  console.log('Manager after season: status', st.status, 'round', st.round, 'season', st.season, 'record', JSON.stringify(st.record), 'ratings', JSON.stringify(st.ratings));
  if (st.seasonReview) console.log('Season review:', st.seasonReview.position, st.seasonReview.verdict, st.seasonReview.verdictGrade, 'sacked', st.seasonReview.sacked, '|', st.seasonReview.message);
  if (st.status === 'season-end') {
    const ok = M.startNextManagerSeason(st);
    console.log('Next season started:', ok, 'season', st.season, 'status', st.status, 'fixtures', st.fixtures.length);
  }
  console.log('manager bad:', bad);
}

function testCareer() {
  console.log('--- Career mode season ---');
  const st = C.createCareerState({ name: 'Rowan Vex', position: 'ST', originId: 'dockyard', styleId: 'press', clubId: 'redhaven', seed: 5 });
  console.log('Pro:', st.pro.name, 'ovr', st.pro.ovr, 'pot', st.pro.potential, 'attrs', JSON.stringify(st.pro.attrs), 'number', st.pro.number);
  let steps = 0; let bad = null; let livePlayed = 0;
  while (st.status === 'active' && steps < 30) {
    let res;
    if (steps % 2 === 0) {
      res = C.simulateCareerMatch(st);
    } else {
      const setup = C.getCareerMatchSetup(st);
      const info = setup.info;
      const userClub = CLUBS[st.pro.clubId];
      const eng = new MatchEngine({
        userTeam: { clubId: st.pro.clubId, name: userClub.name, code: userClub.code, shortName: userClub.shortName, styleId: st.pro.styleId, style: getStyleEngine(st.pro.styleId), players: setup.userLineup },
        oppTeam: { clubId: info.oppId, name: info.opp.name, code: info.opp.code, shortName: info.opp.shortName, styleId: info.opp.playstyle, style: getStyleEngine(info.opp.playstyle), players: setup.oppLineup },
        minutes: 1, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'ai', userIsHome: info.isHome, seed: 300 + steps,
      });
      let k = 0; let half = false; let t = 0;
      while (eng.phase !== 'fulltime' && k < 60000) {
        if (eng.phase === 'halftime') { if (half) break; half = true; eng.resumeSecondHalf(); }
        t += 1 / 60;
        eng.step(1 / 60, { mx: Math.sin(t), mz: 1, sprint: true }); eng.drainEvents(); k++;
      }
      res = extractResult(eng, info, info.isHome, st.pro.clubId, info.oppId);
      livePlayed++;
    }
    const rev = C.finalizeCareerRound(st, res);
    if (!rev) { bad = 'no review round ' + steps; break; }
    if (steps === 0) console.log('First review:', rev.headline.title, '| pro', JSON.stringify(rev.pro), '| deltas', JSON.stringify(rev.deltas));
    if (rev.unlockedChapter !== null) console.log('  Chapter unlocked:', rev.unlockedChapter);
    if (rev.newMilestones.length) console.log('  Milestones:', rev.newMilestones.map((m) => m.key).join(','));
    if (st.pendingDecision) {
      const out = C.resolveCareerDecision(st, 0);
      console.log(`  Decision ${steps}: ${out.label} -> attrs ${JSON.stringify(out.attrChanges)}`);
    }
    // spend skill points
    if (st.development.skillPoints > 0) {
      const up = C.upgradeProAttribute(st, 'shooting');
      if (steps === 2) console.log('  Upgrade:', up.msg);
    }
    steps++;
  }
  console.log('Career after season: status', st.status, 'round', st.round, 'season', st.season, 'livePlayed', livePlayed);
  console.log('Pro stats:', JSON.stringify(st.stats), 'ovr', st.pro.ovr, 'pot', st.pro.potential, 'dev', JSON.stringify(st.development));
  console.log('Ratings:', JSON.stringify(st.ratings));
  if (st.seasonReview) console.log('Season review:', st.seasonReview.position, 'avg', st.seasonReview.avgRating, 'verdict:', st.seasonReview.verdict, '| offers', st.seasonReview.offers.map((o) => `${o.clubId} $${o.wage}`).join(', '));
  console.log('Rival:', JSON.stringify(st.rivalStats.season));
  if (st.status === 'season-end') {
    const target = st.seasonReview.offers[0]?.clubId ?? null;
    const ok = C.startNextCareerSeason(st, target);
    console.log('Next career season:', ok, 'season', st.season, 'club', st.pro.clubId, 'status', st.status);
  }
  console.log('career bad:', bad);
}

const which = process.argv[2] ?? 'all';
if (which === 'match' || which === 'all') { testMatch(); testUserControls(); }
if (which === 'manager' || which === 'all') testManager();
if (which === 'career' || which === 'all') testCareer();
