// Style balance matrix: every style against every style with identical players.
import { MatchEngine } from '../src/engine/match.js';
import { CLUBS } from '../src/data/clubs.js';
import { STYLE_ORDER, PLAYSTYLES, getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';

const CLUB = process.env.CLUB ?? 'kingsmoor';
const SEEDS = Number(process.env.SEEDS ?? 2);
const MINUTES = Number(process.env.MINUTES ?? 4);

function teamConfig(clubId, styleId) {
  const club = CLUBS[clubId];
  return { clubId, name: club.name, code: club.code, shortName: club.shortName, styleId, style: getStyleEngine(styleId), players: buildClubLineup(clubId) };
}

function run(styleA, styleB, seed) {
  const eng = new MatchEngine({
    userTeam: teamConfig(CLUB, styleA), oppTeam: teamConfig(CLUB, styleB), minutes: MINUTES,
    difficultyId: 'pro', difficulty: DIFFICULTIES.pro, userControl: 'ai', userIsHome: true, seed,
  });
  const dt = 1 / 60; let k = 0; let half = false;
  while (eng.phase !== 'fulltime' && k < 60000) {
    if (eng.phase === 'halftime') { if (half) break; half = true; eng.resumeSecondHalf(); }
    eng.step(dt, {}); eng.drainEvents(); k++;
  }
  return { a: eng.teams[0].score, b: eng.teams[1].score, stats: eng.getMatchStats() };
}

const agg = Object.fromEntries(STYLE_ORDER.map((s) => [s, { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, SF: 0, SA: 0, Poss: 0, Passes: 0, PassAcc: 0, Clean: 0 }]));
const matrix = {};
for (const A of STYLE_ORDER) {
  matrix[A] = {};
  for (const B of STYLE_ORDER) {
    let gf = 0, ga = 0, sf = 0, sa = 0;
    for (let s = 1; s <= SEEDS; s++) {
      const r = run(A, B, s * 131 + STYLE_ORDER.indexOf(A) * 17 + STYLE_ORDER.indexOf(B) * 5);
      gf += r.a; ga += r.b; sf += r.stats.shots[0]; sa += r.stats.shots[1];
      const x = agg[A]; const y = agg[B];
      x.P++; x.GF += r.a; x.GA += r.b; x.SF += r.stats.shots[0]; x.SA += r.stats.shots[1]; x.Poss += r.stats.possession[0]; x.PassAcc += r.stats.passAccuracy[0]; x.Passes += r.stats.passes[0];
      y.P++; y.GF += r.b; y.GA += r.a; y.SF += r.stats.shots[1]; y.SA += r.stats.shots[0]; y.Poss += r.stats.possession[1]; y.PassAcc += r.stats.passAccuracy[1]; y.Passes += r.stats.passes[1];
      if (r.a > r.b) { x.W++; y.L++; } else if (r.a < r.b) { x.L++; y.W++; } else { x.D++; y.D++; }
      if (r.b === 0) x.Clean++;
    }
    matrix[A][B] = `${(gf / SEEDS).toFixed(1)}-${(ga / SEEDS).toFixed(1)}`;
  }
}
console.log(`Style matrix (${CLUB} players both sides, ${SEEDS} seeds, ${MINUTES} min) — row goals for-against`);
console.log('          ' + STYLE_ORDER.map((s) => s.padEnd(10)).join(''));
for (const A of STYLE_ORDER) console.log(PLAYSTYLES[A].name.slice(0, 9).padEnd(10) + STYLE_ORDER.map((B) => matrix[A][B].padEnd(10)).join(''));
console.log('\nAggregate (each style plays 6 opponents x', SEEDS, 'seeds, includes itself):');
for (const s of STYLE_ORDER) {
  const a = agg[s];
  console.log(`${PLAYSTYLES[s].name.padEnd(16)} W${a.W} D${a.D} L${a.L} | GF/g ${(a.GF / a.P).toFixed(2)} GA/g ${(a.GA / a.P).toFixed(2)} | SF/g ${(a.SF / a.P).toFixed(1)} SA/g ${(a.SA / a.P).toFixed(1)} | poss ${(a.Poss / a.P).toFixed(0)}% passAcc ${(a.PassAcc / a.P).toFixed(0)}% passes/g ${(a.Passes / a.P).toFixed(0)} cleanSheets ${a.Clean}`);
}
