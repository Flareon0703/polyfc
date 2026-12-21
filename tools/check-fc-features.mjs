// Dev check for the FC-style mechanics: presets, timed finishing and through balls.
import { MatchEngine } from '../src/engine/match.js';
import { CLUBS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';

function team(clubId) {
  const club = CLUBS[clubId];
  return {
    clubId, name: club.name, code: club.code, shortName: club.shortName,
    styleId: club.playstyle, style: getStyleEngine(club.playstyle),
    players: buildClubLineup(clubId, { styleId: club.playstyle }),
  };
}

function makeEngine(preset = 'authentic') {
  const eng = new MatchEngine({
    userTeam: team('northbridge'), oppTeam: team('kingsmoor'), minutes: 4,
    difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset,
    userControl: 'team', userIsHome: true, seed: 12,
  });
  return eng;
}

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
}

// 1. Presets are applied to the engine.
const auth = makeEngine('authentic');
const comp = makeEngine('competitive');
check('preset authentic', auth.preset.id === 'authentic' && auth.preset.aiAutoTackle < 1);
check('preset competitive', comp.preset.id === 'competitive' && comp.preset.passSpeed > 1);

// 2. Timed finish: release at ~0.78 charge (0.62s hold) -> timed shot event.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  p.x = 0; p.z = 20; p.faceGoal = true;
  // Keep the ball with the active player, in range.
  eng.ball.owner = p; p.controlUntil = 0;
  let steps = 37;
  for (let i = 0; i < steps; i++) eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: false, shootHeld: true, shootUp: false, shootDown: false, switchPlayer: false }, 1 / 60);
  const charge = eng.userCharge;
  eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: false, shootHeld: false, shootUp: true, shootDown: false, switchPlayer: false }, 1 / 60);
  const ev = eng.drainEvents().find((e) => e.type === 'shot');
  check('timed finish window', charge >= 0.68 && charge <= 0.88 && ev?.timed === true, `charge=${charge.toFixed(2)} timed=${ev?.timed}`);
}

// 3. Late release is not timed.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  p.x = 0; p.z = 20;
  eng.ball.owner = p; p.controlUntil = 0;
  for (let i = 0; i < 58; i++) eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: false, shootHeld: true, shootUp: false, shootDown: false, switchPlayer: false }, 1 / 60);
  eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: false, shootHeld: false, shootUp: true, shootDown: false, switchPlayer: false }, 1 / 60);
  const ev = eng.drainEvents().find((e) => e.type === 'shot');
  check('late release not timed', ev && ev.timed === false, `charge=${eng.userCharge.toFixed(2)} timed=${ev?.timed}`);
}

// 4. Through ball event and target point ahead of the receiver.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  const mate = eng.teams[0].outfield.find((q) => q !== p && q.role === 'FWD') ?? eng.teams[0].outfield.find((q) => q !== p);
  eng.ball.owner = p; p.controlUntil = 0;
  eng.teams[0].players.forEach((q) => { q.x = 0; q.z = 0; });
  p.x = 0; p.z = -4; p.dirX = 0; p.dirZ = 1;
  mate.x = 2; mate.z = 6; mate.vx = 0; mate.vz = 0;
  eng.ball.x = p.x; eng.ball.z = p.z + 0.6;
  eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: true, shootHeld: false, shootUp: false, shootDown: false, switchPlayer: false }, 1 / 60);
  const ev = eng.drainEvents().find((e) => e.type === 'pass');
  const b = eng.ball;
  check('through ball event', ev?.through === true && ev?.team === 0, JSON.stringify({ through: ev?.through, kind: b.passKind }));
  check('through ball played into space', b.inPass && b.passKind === 'through' && b.z + b.vz * 0.5 > mate.z + 2 && b.passTargetZ > mate.z + 4, `ball z=${b.z.toFixed(1)} target z=${b.passTargetZ.toFixed(1)} mate z=${mate.z.toFixed(1)}`);
}

// 5. Through ball outcome: the receiver runs onto it and collects it in space.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  const mate = eng.teams[0].outfield.find((q) => q !== p && q.role === 'FWD') ?? eng.teams[0].outfield.find((q) => q !== p);
  eng.ball.owner = p; p.controlUntil = 0;
  eng.players.forEach((q) => { q.x = -16; q.z = -20; q.vx = 0; q.vz = 0; });
  p.x = 0; p.z = -4; p.dirX = 0; p.dirZ = 1;
  mate.x = 2; mate.z = 6;
  eng.ball.x = p.x; eng.ball.z = p.z + 0.6;
  eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: false, through: true, shootHeld: false, shootUp: false, shootDown: false, switchPlayer: false }, 1 / 60);
  eng.drainEvents();
  const z0 = mate.z;
  let frames = 0;
  while (frames < 240 && eng.ball.owner !== mate) {
    eng.step(1 / 60, { mx: 0, mz: 1, sprint: true });
    eng.drainEvents();
    frames++;
    if (eng.ball.owner && eng.ball.owner !== mate) break;
  }
  check('through ball receiver runs into space', eng.ball.owner === mate && mate.z > z0 + 2,
    `owner=${eng.ball.owner?.id ?? 'none'} mate z ${z0.toFixed(1)}->${mate.z.toFixed(1)} ball z=${eng.ball.z.toFixed(1)} frames=${frames}`);
}

// 6. Shoot release only fires after a press that started while owning the ball.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  p.x = 0; p.z = 20;
  eng.ball.owner = p; p.controlUntil = 0;
  eng.drainEvents();
  eng.handleUserActions({ mx: 0, mz: 0, sprint: false, pass: false, through: false, shootHeld: false, shootUp: true, shootDown: false, switchPlayer: false }, 1 / 60);
  check('unarmed shoot release ignored', !eng.drainEvents().some((e) => e.type === 'shot') && eng.ball.owner === p);
  eng.handleUserActions({ mx: 0, mz: 0, sprint: false, pass: false, through: false, shootHeld: false, shootUp: true, shootDown: true, switchPlayer: false }, 1 / 60);
  const ev = eng.drainEvents().find((e) => e.type === 'shot');
  check('quick shoot tap fires', ev?.timed === false, `shot=${!!ev}`);
}

console.log(failed ? `FAILED ${failed}` : 'ALL FEATURE CHECKS PASSED');
process.exit(failed ? 1 : 0);
