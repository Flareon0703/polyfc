// Dev check for the FC-style mechanics: presets, timed finishing, through balls,
// shot types and goalkeeper rushing / chipping.
import { MatchEngine } from '../src/engine/match.js';
import { CLUBS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES } from '../src/data/origins.js';
import { buildClubLineup } from '../src/engine/lineup.js';
import {
  CAMERA_TYPES, CAMERA_TYPE_ORDER, CAMERA_SLIDERS, DEFAULT_CAMERA_SETTINGS, cameraType, normalizeCameraSettings, cameraLens,
} from '../src/data/cameras.js';
import {
  LOOK_SKINS, LOOK_HAIRS, LOOK_STYLES, LOOK_BOOTS, LOOK_ACCESSORIES, defaultLook, normalizeLook,
} from '../src/data/look.js';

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
    userTeam: team('bayern'), oppTeam: team('man-utd'), minutes: 4,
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

// 7. Shot buttons: each type sets the shot event and a distinct ball flight.
{
  const fire = (shotType) => {
    const eng = makeEngine();
    const p = eng.activePlayer();
    p.x = 0; p.z = 22; p.dirX = 0; p.dirZ = 1;
    eng.ball.owner = p; p.controlUntil = 0;
    eng.ball.x = 0; eng.ball.z = 22.6;
    eng.teams[1].gk.x = 0; eng.teams[1].gk.z = 31;
    eng.drainEvents();
    for (let i = 0; i < 24; i++) {
      eng.handleUserActions({ mx: 0.4, mz: 1, sprint: false, pass: false, through: false, shootHeld: true, shootUp: false, shootDown: i === 0, switchPlayer: false, shotType }, 1 / 60);
    }
    eng.handleUserActions({ mx: 0.4, mz: 1, sprint: false, pass: false, through: false, shootHeld: false, shootUp: true, shootDown: false, switchPlayer: false, shotType }, 1 / 60);
    const ev = eng.drainEvents().find((e) => e.type === 'shot');
    return { eng, ev, b: eng.ball };
  };
  const hSpeed = (b) => Math.hypot(b.vx, b.vz);
  const norm = fire('normal');
  const curve = fire('curve');
  const power = fire('power');
  const chip = fire('chip');
  check('shot type events', norm.ev?.shotType === 'normal' && curve.ev?.shotType === 'curve' && power.ev?.shotType === 'power' && chip.ev?.shotType === 'chip',
    `normal=${norm.ev?.shotType} curve=${curve.ev?.shotType} power=${power.ev?.shotType} chip=${chip.ev?.shotType}`);
  check('power shot is faster than normal', hSpeed(power.b) > hSpeed(norm.b) + 3,
    `normal=${hSpeed(norm.b).toFixed(1)} power=${hSpeed(power.b).toFixed(1)}`);
  check('chip shot is lofted and slower', chip.b.vy > norm.b.vy + 3 && hSpeed(chip.b) < hSpeed(norm.b),
    `vy normal=${norm.b.vy.toFixed(1)} chip=${chip.b.vy.toFixed(1)} speed=${hSpeed(chip.b).toFixed(1)}`);
  check('curve shot bends the ball', Math.abs(curve.b.curve) > 5 && Math.abs(norm.b.curve) < 0.01,
    `curve=${curve.b.curve.toFixed(1)} normal=${norm.b.curve}`);

  // The curved strike deviates from a straight line in flight.
  {
    const eng = curve.eng;
    const b = eng.ball;
    const x0 = b.x;
    const z0 = b.z;
    const ratio = b.vx / b.vz;
    eng.drainEvents();
    for (let i = 0; i < 120 && b.z < 29.4 && !b.owner; i++) eng.updateBall(1 / 60);
    const dev = (b.x - x0) - ratio * (b.z - z0);
    check('curve shot curls in flight', Math.abs(dev) > 0.2, `deviation=${dev.toFixed(2)}m z=${b.z.toFixed(1)}`);
  }
}

// 8. Keeper rushes out to close the angle when an opponent carries the ball near goal.
{
  const eng = makeEngine();
  const gk = eng.teams[1].gk; // team 1 defends the +z goal
  const carrier = eng.teams[0].outfield.find((q) => q.role === 'FWD');
  for (const q of eng.players) {
    q.x = q.teamIndex === 1 ? 14 : -14;
    q.z = q.teamIndex === 1 ? 20 : -20;
    q.vx = 0; q.vz = 0;
  }
  gk.x = 0; gk.z = 30.6; gk.dirX = 0; gk.dirZ = -1;
  carrier.x = 0; carrier.z = 22.5; carrier.dirX = 0; carrier.dirZ = 1;
  eng.ball.owner = carrier; eng.ball.x = 0; eng.ball.z = 23.1; eng.ball.vx = 0; eng.ball.vz = 0;
  eng.time = 20;
  const startOff = 32 - gk.z;
  for (let i = 0; i < 90; i++) {
    eng.gkControl(gk, 1 / 60);
    gk.x += gk.vx / 60; gk.z += gk.vz / 60;
  }
  const offLine = 32 - gk.z;
  check('keeper rushes out to close the angle', offLine > startOff + 2 && offLine < 10,
    `off line ${startOff.toFixed(1)}m -> ${offLine.toFixed(1)}m`);
}

// 9. A chip beats a keeper caught off his line, in a full match step.
{
  const eng = makeEngine();
  const p = eng.activePlayer();
  const gk = eng.teams[1].gk;
  for (const q of eng.players) {
    q.x = q.teamIndex === 1 ? 18 : -18;
    q.z = q.teamIndex === 1 ? 24 : -24;
    q.vx = 0; q.vz = 0;
  }
  p.x = 0; p.z = 21; p.dirX = 0; p.dirZ = 1; // 11m out
  eng.ball.owner = p; eng.ball.x = 0; eng.ball.z = 21.6; p.controlUntil = 0;
  gk.x = 0; gk.z = 27; gk.dirX = 0; gk.dirZ = -1; // 5m off his line
  eng.drainEvents();
  const base = { mx: 0, mz: 0, sprint: false, pass: false, through: false, shootHeld: false, shootUp: false, shootDown: false, switchPlayer: false, shotType: 'chip' };
  eng.handleUserActions({ ...base, shootHeld: true, shootDown: true }, 1 / 60);
  for (let i = 0; i < 16; i++) eng.handleUserActions({ ...base, shootHeld: true }, 1 / 60);
  eng.handleUserActions({ ...base, shootUp: true }, 1 / 60);
  eng.drainEvents();
  let goal = false;
  let saved = false;
  let maxKeeperOff = 0;
  for (let i = 0; i < 200 && !goal && !saved; i++) {
    eng.step(1 / 60, {});
    maxKeeperOff = Math.max(maxKeeperOff, 32 - gk.z);
    for (const ev of eng.drainEvents()) {
      if (ev.type === 'goal') goal = true;
      if (ev.type === 'save') saved = true;
    }
  }
  check('chip beats a keeper caught off his line', goal && !saved && maxKeeperOff > 4.5,
    `goal=${goal} saved=${saved} maxKeeperOff=${maxKeeperOff.toFixed(1)}m`);
}

// 10. Goal celebrations: scorer runs for the corner, slides, team-mates run
// over, opponents slump, the ball drops in the net and kickoff resets it all.
{
  const eng = makeEngine();
  // Let two seconds of normal play roll first so the replay buffer has build-up.
  for (let i = 0; i < 200; i++) eng.step(1 / 60, {});
  const scorer = eng.teams[0].outfield.find((q) => q.role === 'FWD');
  const gk = eng.teams[1].gk;
  for (const q of eng.players) { q.x = q.teamIndex === 1 ? 14 : -14; q.z = q.teamIndex === 1 ? 12 : -12; q.vx = 0; q.vz = 0; }
  scorer.x = 3; scorer.z = 26; scorer.dirX = 0; scorer.dirZ = 1;
  gk.x = 6; gk.z = 30.6;
  const b = eng.ball;
  b.owner = null; b.inPass = false; b.isShot = true; b.shotBy = scorer.id; b.shotTeam = 0;
  b.lastTouchTeam = 0; b.lastTouchId = scorer.id; b.shotSeq = 77; b.lastSavedSeq = null; b.curve = 0;
  b.x = 0; b.y = 0.9; b.z = 30.8; b.vx = 0; b.vy = 1.5; b.vz = 14;
  eng.drainEvents();
  let goalEv = null;
  for (let i = 0; i < 40 && !goalEv; i++) {
    eng.step(1 / 60, {});
    goalEv = eng.drainEvents().find((e) => e.type === 'goal');
  }
  const goalOk = goalEv?.type === 'goal' && goalEv.scorerId === scorer.id && eng.phase === 'goal';
  check('goal starts the celebration', goalOk && eng.goalTimer > 3.5 && scorer.celebrate === true && scorer.celebrateMode === 'run'
    && eng.teams[1].outfield.every((q) => q.dejected && !q.celebrate),
    `phase=${eng.phase} timer=${eng.goalTimer.toFixed(1)} mode=${scorer.celebrateMode} scorer=${goalEv?.scorerId === scorer.id}`);
  const corner = eng.celebration?.corner ?? { x: 0, z: 0 };
  const startCornerDist = Math.hypot(scorer.x - corner.x, scorer.z - corner.z);
  const mates = (eng.celebration?.mobIds ?? []).map((id) => eng.playersById[id]);
  const mateStart = mates.map((m) => ({ x: m.x, z: m.z }));
  let minCornerDist = startCornerDist;
  let sawSlide = false;
  let mateRan = 0;
  let ballNetLow = false;
  for (let i = 0; i < 170 && eng.phase === 'goal'; i++) {
    eng.step(1 / 60, {});
    minCornerDist = Math.min(minCornerDist, Math.hypot(scorer.x - corner.x, scorer.z - corner.z));
    if (scorer.celebrateMode === 'slide') sawSlide = true;
    mateRan = Math.max(mateRan, ...mates.map((m, j) => Math.hypot(m.x - mateStart[j].x, m.z - mateStart[j].z)));
    if (i === 150) ballNetLow = b.y <= 0.6 && Math.abs(b.z) > 31.9 && Math.abs(b.x) < 3.8;
  }
  check('scorer runs to the corner and slides', minCornerDist < startCornerDist - 4 && sawSlide,
    `corner distance ${startCornerDist.toFixed(1)} -> ${minCornerDist.toFixed(1)} slide=${sawSlide}`);
  check('team-mates run over to celebrate', mates.length >= 1 && mateRan > 2, `mates=${mates.length} ran=${mateRan.toFixed(1)}m`);
  check('ball drops into the net during the celebration', ballNetLow, `ball y=${b.y.toFixed(2)} z=${b.z.toFixed(2)}`);
  // After the celebration the match cuts to the recorded goal replay.
  let replayClip = null;
  let replayTimerStart = 0;
  const phasesSeen = new Set([eng.phase]);
  for (let i = 0; i < 700 && (eng.phase === 'goal' || eng.phase === 'replay'); i++) {
    eng.step(1 / 60, {});
    phasesSeen.add(eng.phase);
    if (eng.phase === 'replay' && !replayClip && eng.lastReplay) {
      replayClip = eng.lastReplay;
      replayTimerStart = eng.replayTimer;
    }
  }
  const lastFrame = replayClip ? replayClip.frames[replayClip.frames.length - 1] : null;
  const replayOk = !!replayClip && replayClip.frames.length >= 50
    && replayClip.duration >= 2.4 && replayClip.duration <= 3.2
    && replayClip.playTime > replayClip.duration && replayClip.dir === 1 && replayClip.team === 0
    && replayTimerStart > 3
    && !!lastFrame && Math.abs(lastFrame.ball.z) >= 31.9 && Math.abs(lastFrame.ball.z) <= 33.7;
  check('goal replay is recorded before kickoff', replayOk,
    replayClip
      ? `frames=${replayClip.frames.length} clip=${replayClip.duration.toFixed(1)}s play=${replayClip.playTime}s dir=${replayClip.dir} lastBallZ=${lastFrame?.ball.z.toFixed(1)}`
      : 'no replay clip');
  const resetOk = eng.phase === 'play' && eng.celebration === null
    && eng.players.every((p) => !p.celebrate && !p.dejected && p.celebrateMode === null);
  check('celebration and replay end with a clean kickoff', resetOk, `phase=${eng.phase} seen=${[...phasesSeen].join('>')}`);
}

// 10b. The replay buffer stays small, and a replay can be skipped to the kickoff.
{
  const eng = makeEngine();
  for (let i = 0; i < 600; i++) eng.step(1 / 60, {});
  const buffered = eng.replayBuffer.length;
  check('replay buffer stays small', buffered >= 20 && buffered <= 140, `frames=${buffered}`);
  const idle = eng.skipReplay();
  eng.phase = 'replay';
  eng.replayTimer = 2;
  eng.lastReplay = {
    team: 0, dir: 1, duration: 0, playTime: 3.7, goalX: 0, goalY: 0.5, goalZ: 32,
    frames: [{ t: 0, ball: { x: 0, y: 0.42, z: 30, vx: 0, vz: 0 }, players: [] }],
  };
  const skipped = eng.skipReplay();
  check('replay can be skipped to the kickoff', idle === false && skipped === true && eng.phase === 'play' && eng.lastReplay === null,
    `idle=${idle} skipped=${skipped} phase=${eng.phase}`);
}

// 11. FC-style camera types and custom camera settings.
{
  const names = CAMERA_TYPE_ORDER.map((id) => CAMERA_TYPES[id].name);
  const want = ['Tele Broadcast', 'Broadcast', 'Tactical', 'Co-op', 'Classic', 'Dynamic', 'Pro', 'End to End'];
  check('FC camera types are available', want.every((n) => names.includes(n)) && CAMERA_TYPE_ORDER.length === want.length, names.join(', '));

  const clean = normalizeCameraSettings({ type: 'nope', custom: 'yes', height: 99, zoom: -5, farSide: 12, proZoom: 7.6, powerZoom: 1 });
  check('camera settings load clean', clean.type === 'tele' && clean.custom === false && clean.height === 20 && clean.zoom === 0
    && clean.farSide === 10 && clean.proZoom === 8 && clean.powerZoom === false,
    `type=${clean.type} custom=${clean.custom} height=${clean.height} zoom=${clean.zoom} far=${clean.farSide} power=${clean.powerZoom}`);
  check('camera sliders match FC ranges', CAMERA_SLIDERS.every((sl) => sl.min === 0 && sl.max === (sl.key === 'farSide' ? 10 : 20))
    && DEFAULT_CAMERA_SETTINGS.custom === false && DEFAULT_CAMERA_SETTINGS.type === 'tele');

  const aspect = 16 / 9;
  const tele = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'tele' }, aspect, 800);
  const coop = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'coop' }, aspect, 800);
  const broadcast = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'broadcast' }, aspect, 800);
  check('Co-op is wider than Tele Broadcast and Broadcast', coop.fov > broadcast.fov && broadcast.fov > tele.fov && coop.side > tele.side,
    `fov tele=${tele.fov} broadcast=${broadcast.fov} coop=${coop.fov}`);
  check('default camera is a side-on TV rig', tele.mode === 'side' && tele.fov === CAMERA_TYPES.tele.lens.fov);

  const custom = (extra) => ({ ...DEFAULT_CAMERA_SETTINGS, type: 'tele', custom: true, ...extra });
  const low = cameraLens(custom({ height: 0 }), aspect, 800);
  const high = cameraLens(custom({ height: 20 }), aspect, 800);
  check('Height slider raises the camera', high.height > low.height + 5, `height ${low.height.toFixed(1)} -> ${high.height.toFixed(1)}`);
  const far = cameraLens(custom({ zoom: 0 }), aspect, 800);
  const near = cameraLens(custom({ zoom: 20 }), aspect, 800);
  check('Zoom slider moves the camera closer', near.fov < far.fov - 5 && near.side < far.side - 4,
    `fov ${far.fov.toFixed(1)} -> ${near.fov.toFixed(1)}, side ${far.side.toFixed(1)} -> ${near.side.toFixed(1)}`);
  const leanLo = cameraLens(custom({ farSide: 0 }), aspect, 800);
  const leanHi = cameraLens(custom({ farSide: 10 }), aspect, 800);
  check('Far Side Focus changes how the camera leans across the pitch', leanLo.lookX === 0 && leanHi.lookX > tele.lookX * 1.9,
    `lookX ${leanLo.lookX} -> ${leanHi.lookX.toFixed(2)}`);
  const off = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'coop', custom: false, height: 20, zoom: 20 }, aspect, 800);
  check('Default mode ignores the sliders', Math.abs(off.fov - coop.fov) < 1e-6 && Math.abs(off.height - coop.height) < 1e-6);

  const proLo = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proZoom: 0 }, aspect, 800);
  const proHi = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proZoom: 20 }, aspect, 800);
  const speedLo = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proSpeed: 0 }, aspect, 800);
  const speedHi = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proSpeed: 20 }, aspect, 800);
  const swingLo = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proSwing: 0 }, aspect, 800);
  const swingHi = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'pro', custom: true, proSwing: 20 }, aspect, 800);
  check('Pro camera has its own Zoom, Speed and Swing sliders', proHi.fov < proLo.fov - 4 && speedHi.panRate > speedLo.panRate + 4
    && swingHi.swing > swingLo.swing + 0.4 && proLo.mode === 'pro',
    `fov ${proLo.fov.toFixed(1)}/${proHi.fov.toFixed(1)} speed ${speedLo.panRate.toFixed(1)}/${speedHi.panRate.toFixed(1)} swing ${swingLo.swing}/${swingHi.swing}`);

  const end = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'endtoend' }, aspect, 800);
  const endZoom = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'endtoend', custom: true, zoom: 20 }, aspect, 800);
  check('End to End is an end-on drone camera with Height/Zoom', end.mode === 'end' && end.behind < 41 && end.height > 30 && endZoom.behind < end.behind - 5,
    `behind ${end.behind.toFixed(1)} -> ${endZoom.behind.toFixed(1)}, height ${end.height.toFixed(1)}`);

  const portrait = cameraLens({ ...DEFAULT_CAMERA_SETTINGS, type: 'tele' }, 390 / 844, 844);
  check('portrait phones widen and pull back the chosen camera', portrait.fov > tele.fov + 3 && portrait.side > tele.side + 2,
    `fov ${tele.fov} -> ${portrait.fov.toFixed(1)}, side ${tele.side} -> ${portrait.side.toFixed(1)}`);
  check('unknown camera falls back to Tele Broadcast', cameraType('missing').id === 'tele');
}

// 12. Character customisation: look options, clean loading and your player on the pitch.
{
  const d = defaultLook();
  const colors = [...LOOK_SKINS, ...LOOK_HAIRS, ...LOOK_BOOTS];
  check('character look options are valid', LOOK_SKINS.length >= 6 && LOOK_HAIRS.length >= 6 && LOOK_STYLES.length >= 4
    && LOOK_BOOTS.length >= 5 && LOOK_ACCESSORIES.length >= 4 && colors.every((o) => /^#[0-9A-Fa-f]{6}$/.test(o.color)));
  const clean = normalizeLook({ skin: 99, hair: -3, style: 'mohawk', boots: 'x', accessory: 'jetpack', number: 500 });
  check('character look loads clean', clean.skin === d.skin && clean.hair === d.hair && clean.style === d.style
    && clean.boots === d.boots && clean.accessory === d.accessory && clean.number === 99, JSON.stringify(clean));
  const valid = normalizeLook({ skin: 5, hair: 3, style: 'curly', boots: 2, accessory: 'headband', number: 17 });
  check('character look keeps valid choices', valid.skin === 5 && valid.hair === 3 && valid.style === 'curly'
    && valid.boots === 2 && valid.accessory === 'headband' && valid.number === 17);
  const eng = makeEngine();
  const stars = eng.players.filter((p) => p.userStar);
  check('user team has one star player for the custom look', stars.length === 1 && stars[0].teamIndex === 0 && stars[0].role === 'FWD',
    stars.map((p) => `${p.name} #${p.number} ${p.role}`).join(', '));
}

console.log(failed ? `FAILED ${failed}` : 'ALL FEATURE CHECKS PASSED');
process.exit(failed ? 1 : 0);
