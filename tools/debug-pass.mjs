import { MatchEngine } from '../src/engine/match.js';
import { CLUBS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';

function teamConfig(clubId) {
  const club = CLUBS[clubId];
  return { clubId, name: club.name, code: club.code, shortName: club.shortName, styleId: club.playstyle, style: getStyleEngine(club.playstyle), players: buildClubLineup(clubId) };
}
const eng = new MatchEngine({ userTeam: teamConfig('northbridge'), oppTeam: teamConfig('kingsmoor'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'ai', userIsHome: true, seed: 7 });

const pending = [];
const origPassTo = eng.passTo.bind(eng);
eng.passTo = function (from, to, opts = {}) {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  origPassTo(from, to, opts);
  if (!opts.clear) {
    let oppNearFrom = 99; let oppNearTo = 99;
    for (const o of this.teams[1 - from.teamIndex].outfield) {
      oppNearFrom = Math.min(oppNearFrom, Math.hypot(o.x - from.x, o.z - from.z));
      oppNearTo = Math.min(oppNearTo, Math.hypot(o.x - to.x, o.z - to.z));
    }
    pending.push({ t: this.time, from: from.name, team: from.teamIndex, fromRole: from.role, to: to.name, toRole: to.role, d, kind: opts.cross ? 'cross' : opts.lofted ? 'loft' : 'ground', x: from.x, z: from.z, tx: to.x, tz: to.z, pressure: this.pressureCount(from.teamIndex, from.x, from.z, 2.5), oppNearFrom: +oppNearFrom.toFixed(1), oppNearTo: +oppNearTo.toFixed(1) });
  }
};
const outcomes = [];
const origReception = eng.handleReception.bind(eng);
eng.handleReception = function (p, intercepted) {
  const hadPass = this.ball.inPass;
  const passTeam = this.ball.passTeam;
  const pass = hadPass ? pending.shift() : null;
  origReception(p, intercepted);
  if (pass) {
    outcomes.push({ ...pass, outcome: (p.teamIndex === passTeam) ? 'complete' : 'intercept', dt: +(this.time - pass.t).toFixed(2), by: p.name, byRole: p.role, ix: +this.ball.x.toFixed(1), iz: +this.ball.z.toFixed(1) });
  }
};
const dt = 1 / 60;
let k = 0; let half = false;
while (eng.phase !== 'fulltime' && k < 60000) {
  if (eng.phase === 'halftime') { if (half) break; half = true; eng.resumeSecondHalf(); }
  const beforePasses = pending.length;
  eng.step(dt, {});
  for (const ev of eng.drainEvents()) {
    if (['goal', 'save', 'corner', 'goalkick', 'throwin', 'post'].includes(ev.type) && pending.length && eng.ball.owner === null) {
      const p = pending.shift(); outcomes.push({ ...p, outcome: 'loose->' + ev.type, dt: +(eng.time - p.t).toFixed(2) });
    }
  }
  void beforePasses;
}
const tally = {};
for (const o of outcomes) {
  const key = `${o.team} ${o.kind} ${o.outcome}`;
  tally[key] = (tally[key] ?? 0) + 1;
}
console.log('score', eng.teams[0].score, eng.teams[1].score, 'stats', JSON.stringify(eng.getMatchStats()));
console.log('outcomes', tally);
const comp = outcomes.filter((o) => o.outcome === 'complete');
const inter = outcomes.filter((o) => o.outcome === 'intercept');
const avg = (a, f) => a.length ? (a.reduce((s, x) => s + f(x), 0) / a.length).toFixed(2) : '-';
for (const [label, arr] of [['complete', comp], ['intercept', inter]]) {
  console.log(label, arr.length, 'avg len', avg(arr, (o) => o.d), 'avg dt', avg(arr, (o) => o.dt), 'avg pressure', avg(arr, (o) => o.pressure), 'avg oppNearFrom', avg(arr, (o) => o.oppNearFrom), 'avg oppNearTo', avg(arr, (o) => o.oppNearTo));
}
const byTarget = {};
for (const o of outcomes) { const key = `${o.toRole} ${o.kind} ${o.outcome}`; byTarget[key] = (byTarget[key] ?? 0) + 1; }
console.log('by target', byTarget);
console.log('sample intercepts:');
for (const o of inter.slice(0, 16)) console.log(`  T${o.team} ${o.fromRole}->${o.toRole} ${o.kind} d=${o.d.toFixed(1)} dt=${o.dt} from(${o.bx ?? o.x.toFixed(1)},${o.z.toFixed(1)}) to(${o.tx.toFixed(1)},${o.tz.toFixed(1)}) ball@(${o.ix},${o.iz}) pressure=${o.pressure} oppFrom=${o.oppNearFrom} oppTo=${o.oppNearTo} by ${o.byRole}`);
console.log('sample completes:');
for (const o of comp.slice(0, 8)) console.log(`  T${o.team} ${o.fromRole}->${o.toRole} ${o.kind} d=${o.d.toFixed(1)} dt=${o.dt} pressure=${o.pressure} oppFrom=${o.oppNearFrom} oppTo=${o.oppNearTo}`);
