import { MatchEngine } from '../src/engine/match.js';
import { FIELD } from '../src/engine/match-helpers.js';
import { CLUBS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';

function teamConfig(clubId) {
  const club = CLUBS[clubId];
  return { clubId, name: club.name, code: club.code, shortName: club.shortName, styleId: club.playstyle, style: getStyleEngine(club.playstyle), players: buildClubLineup(clubId) };
}
function run(home, away, seed) {
  const eng = new MatchEngine({ userTeam: teamConfig(home), oppTeam: teamConfig(away), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'ai', userIsHome: true, seed });
  const shots = [];
  const origShoot = eng.shoot.bind(eng);
  eng.shoot = function (p, charge, aimX, isAI) {
    const goalZ = p.attackDir * FIELD.halfL;
    const d = Math.hypot(p.x, goalZ - p.z);
    const s = { team: p.teamIndex, role: p.role, d: +d.toFixed(1), x: +p.x.toFixed(1), z: +p.z.toFixed(1), outcome: null, t: +this.time.toFixed(1) };
    origShoot(p, charge, aimX, isAI);
    shots.push(s);
  };
  const dt = 1 / 60; let k = 0; let half = false;
  let lastShot = null;
  while (eng.phase !== 'fulltime' && k < 60000) {
    if (eng.phase === 'halftime') { if (half) break; half = true; eng.resumeSecondHalf(); }
    eng.step(dt, {});
    for (const ev of eng.drainEvents()) {
      if (ev.type === 'shot') lastShot = shots[shots.length - 1];
      if (ev.type === 'goal') { const s = shots.filter((q) => q.outcome === null && q.team === ev.team); if (lastShot && lastShot.outcome === null) lastShot.outcome = ev.ownGoal ? 'own' : 'goal'; else if (s.length) s[s.length - 1].outcome = 'goal'; lastShot = null; }
      if (ev.type === 'save') { if (lastShot && lastShot.outcome === null) lastShot.outcome = ev.catch ? 'catch' : 'parry'; }
      if (ev.type === 'post') { if (lastShot && lastShot.outcome === null) lastShot.outcome = 'post'; }
      if (ev.type === 'goalkick') { const s = shots.filter((q) => q.outcome === null); for (const q of s) if (eng.time - q.t < 6) q.outcome = 'wide/over'; lastShot = null; }
      if (ev.type === 'throwin' || ev.type === 'steal' || ev.type === 'intercept') { if (lastShot && lastShot.outcome === null) lastShot.outcome = 'dead'; lastShot = null; }
    }
    k++;
  }
  for (const s of shots) if (s.outcome === null) s.outcome = 'rebound/dead';
  const bins = { '0-6': [], '6-10': [], '10-15': [], '15-20': [], '20+': [] };
  for (const s of shots) {
    const key = s.d < 6 ? '0-6' : s.d < 10 ? '6-10' : s.d < 15 ? '10-15' : s.d < 20 ? '15-20' : '20+';
    bins[key].push(s);
  }
  console.log(`\n${home} ${eng.teams[0].score}-${eng.teams[1].score} ${away} | shots ${shots.length} | score by team ${shots.filter((s) => s.outcome === 'goal' && s.team === 0).length}/${shots.filter((s) => s.outcome === 'goal' && s.team === 1).length}`);
  for (const [key, arr] of Object.entries(bins)) {
    if (!arr.length) continue;
    const by = {};
    for (const s of arr) by[s.outcome] = (by[s.outcome] ?? 0) + 1;
    const roles = {};
    for (const s of arr) roles[s.role] = (roles[s.role] ?? 0) + 1;
    console.log(`  ${key}: ${arr.length} shots | ${JSON.stringify(by)} | roles ${JSON.stringify(roles)}`);
  }
  console.log('  sample:', shots.slice(0, 12).map((s) => `T${s.team} ${s.role} d=${s.d} -> ${s.outcome}`).join(' | '));
  console.log('  stats', JSON.stringify(eng.getMatchStats()), 'ev goals', eng.events.filter((e) => e.type === 'goal').length);
}
run('northbridge', 'kingsmoor', 7);
run('ironvale', 'verdant', 9);
run('blackwater', 'northbridge', 19);
