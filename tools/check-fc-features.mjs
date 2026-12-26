// Dev check for the FC-style mechanics: presets, timed finishing, through balls,
// shot types and goalkeeper rushing / chipping.
import { MatchEngine } from '../src/engine/match.js';
import { CLUBS } from '../src/data/clubs.js';
import { getStyleEngine } from '../src/data/playstyles.js';
import { DIFFICULTIES, POSITIONS, POSITION_ORDER } from '../src/data/origins.js';
import { buildClubLineup, boostLineup, buildProPlayer } from '../src/engine/lineup.js';
import {
  createCareerState, getCareerMatchSetup, simulateCareerMatch, finalizeCareerRound, contributionCount,
  upgradeProAttribute, setProFoot, getCareerTitles, CAREER_TITLES,
} from '../src/engine/career.js';
import {
  FREEKICK_ATTRIBUTE_KEYS, ALL_ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, deriveFreeKick, normalizeFoot, FOOT_LABELS,
} from '../src/data/players.js';
import { FIELD, classifyFreeKickShot, FREEKICK_SHOT_LABELS } from '../src/engine/match-helpers.js';
import {
  PERSONALITIES, PERSONALITY_ORDER, PLAYSTYLE_GROUPS, PLAYSTYLE_LIST, normalizeTraits,
} from '../src/data/traits.js';
import {
  shotErrorMul, shotBendMul, lowDrivenActive, passSpeedMul, tackleChanceBonus, blockChance,
  moveSpeedMul, staminaDrainMul, gkReachBonus,
} from '../src/engine/trait-effects.js';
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

// 13. Fouls, yellow and red cards, free kicks and penalties.
{
  const eng = makeEngine();
  eng.phase = 'play';
  const fu = eng.teams[1].outfield[0];
  const victim = eng.activePlayer();
  victim.x = 0; victim.z = 20;
  // Park the other defenders deep so the fouler is the last man.
  eng.teams[1].outfield.forEach((q, i) => { if (i > 0) { q.x = -10 - i * 2; q.z = -20; } });
  fu.x = 0; fu.z = 18.5;
  // rng 0.15: a standing tackle is never a DOGSO red, and 0.15 < 0.18 gives a yellow card.
  eng.rng = () => 0.15;
  const ev = eng.commitFoul(fu, victim, 'tackle');
  const evs = eng.drainEvents();
  check('foul gives a free kick to the victim team', !!ev && ev.type === 'foul' && ev.card === 'yellow' && !ev.penalty
    && eng.setPiece?.type === 'freekick' && eng.setPiece.team === 0 && eng.setPiece.takerId === victim.id,
    `card=${ev?.card} setPiece=${eng.setPiece?.type} fouls=${eng.teams[1].stats.fouls} yellow=${eng.teams[1].stats.yellow}`);
  check('foul event is emitted with the referee details', evs.some((e) => e.type === 'foul' && e.playerId === fu.id && e.victimId === victim.id && e.minute >= 0)
    && evs.some((e) => e.type === 'freekick'));
  check('foul counts on the player and the team', fu.stats.fouls === 1 && eng.teams[1].stats.fouls === 1 && fu.yellow === 1);

  // Second yellow = red: the player leaves the pitch and his team has one fewer outfield player.
  const before = eng.teams[1].outfield.length;
  fu.x = 0; fu.z = 18.5; victim.x = 0; victim.z = 20;
  eng.rng = () => 0.15;
  const ev2 = eng.commitFoul(fu, victim, 'tackle');
  check('second yellow card becomes a red card', ev2?.card === 'second-yellow' && ev2.sentOff === true && fu.sentOff === true
    && eng.teams[1].stats.red === 1 && eng.teams[1].outfield.length === before - 1 && !eng.teams[1].outfield.includes(fu),
    `card=${ev2?.card} outfield ${before} -> ${eng.teams[1].outfield.length}`);
  check('sent-off player stays in the player list but off the pitch', eng.players.includes(fu) && eng.lastSentOff?.id === fu.id);

  // Straight red for a last-man slide (DOGSO).
  const eng3 = makeEngine();
  eng3.phase = 'play';
  const fu3 = eng3.teams[1].outfield[0];
  const v3 = eng3.activePlayer();
  v3.x = 1; v3.z = 20;
  // Team 1 defend the +z goal: the other defenders are caught upfield (z = 5), so the fouler is the last man.
  eng3.teams[1].outfield.forEach((q, i) => { if (i > 0) { q.x = -10 - i * 2; q.z = 5; } });
  fu3.x = 1; fu3.z = 18.5;
  eng3.rng = () => 0.1;
  const ev3 = eng3.commitFoul(fu3, v3, 'slide');
  check('last-man slide outside the box can be a straight red', ev3?.card === 'red' && ev3.sentOff && !ev3.penalty && fu3.sentOff,
    `card=${ev3?.card} penalty=${ev3?.penalty}`);
  // Kickoff after the red card does not put the sent-off player back on the pitch.
  eng3.drainEvents();
  eng3.resetKickoff(0, true);
  check('kickoff leaves the sent-off player out', fu3.sentOff && (fu3.x === fu3.sentOffX && fu3.z === fu3.sentOffZ));

  // A sent-off player is off for good: never the kickoff taker, never a pass option, never picks up a loose ball.
  const eng5 = makeEngine();
  eng5.phase = 'play';
  const fu5 = eng5.teams[0].outfield.find((p) => p.role === 'FWD' && p.slot === 0);
  const v5 = eng5.teams[1].outfield[0];
  eng5.rng = () => 0.15;
  eng5.commitFoul(fu5, v5, 'tackle');
  fu5.x = 0; fu5.z = -10; v5.x = 0; v5.z = -8;
  eng5.rng = () => 0.15;
  const ev5 = eng5.commitFoul(fu5, v5, 'tackle');
  eng5.drainEvents();
  eng5.resetKickoff(0, true);
  const koOwner = eng5.ball.owner;
  check('a sent-off kickoff taker is skipped', !!ev5?.sentOff && fu5.sentOff && koOwner && !koOwner.sentOff && koOwner.id !== fu5.id
    && eng5.activeId !== fu5.id, `owner=${koOwner?.name}`);
  const owner5 = eng5.teams[0].outfield.find((p) => p.role === 'MID') ?? eng5.teams[0].outfield[0];
  owner5.x = 0; owner5.z = 0; fu5.x = 0; fu5.z = 6;
  for (const p of eng5.players) if (p !== owner5 && p !== fu5 && !p.isGK) { p.x = p.teamIndex === 0 ? -20 : 20; p.z = -10; }
  let ghostPass = false;
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    const dir = { mx: Math.sin(ang), mz: Math.cos(ang) };
    if (eng5.pickUserPassTarget(owner5, dir) === fu5 || eng5.pickThroughTarget(owner5, dir) === fu5) ghostPass = true;
  }
  check('passes never pick a sent-off team-mate', !ghostPass);
  eng5.placeBall(0, 6);
  const b5 = eng5.ball;
  b5.owner = null; b5.inPass = false; b5.isShot = false; b5.vx = 0; b5.vy = 0; b5.vz = 0; b5.y = 0.22; b5.pickupLockUntil = 0;
  for (const p of eng5.players) if (!p.isGK && !p.sentOff) { p.x = p.teamIndex === 0 ? -22 : 22; p.z = -20; p.stunTimer = 0; p.kickTimer = 0; p.lungeTimer = 0; }
  eng5.tryPickups(1 / 60);
  check('a sent-off player never picks up a loose ball', b5.owner !== fu5, `owner=${b5.owner?.name ?? 'none'}`);

  // The user's penalty taker stays on the spot until the kick.
  const eng6 = makeEngine();
  eng6.phase = 'play';
  const fouler6 = eng6.teams[1].outfield[0];
  const vic6 = eng6.teams[0].outfield.find((p) => p.role === 'FWD');
  eng6.teams[1].outfield.forEach((q) => { if (q !== fouler6) { q.x = 14; q.z = 4; } });
  fouler6.x = 0; fouler6.z = 28; vic6.x = 0; vic6.z = 29.5;
  eng6.rng = () => 0.5;
  const ev6 = eng6.commitFoul(fouler6, vic6, 'tackle');
  eng6.drainEvents();
  const taker6 = eng6.ball.owner;
  const spot6 = eng6.setPiece?.spotZ ?? 0;
  const idle = { mx: 0, mz: 1, pass: false, through: false, shootHeld: false, shootDown: false, shootUp: false, switchPlayer: false, sprint: true };
  let maxDrift = 0;
  for (let i = 0; i < 24 && eng6.setPiece?.type === 'penalty'; i++) {
    eng6.step(1 / 60, idle);
    maxDrift = Math.max(maxDrift, Math.abs(taker6.z - (spot6 - 1.25)), Math.abs(taker6.x));
  }
  check('the user penalty taker cannot walk in off the spot', ev6?.penalty === true && eng6.setPiece?.type === 'penalty' && taker6 === eng6.activePlayer()
    && maxDrift < 0.05, `drift=${maxDrift.toFixed(3)} taker=${taker6?.name}`);

  // In Goalkeeper mode the user keeper must stay near his line while a penalty is pending.
  const gkEng = new MatchEngine({ userTeam: team('liverpool'), oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'competitive', userControl: 'gk', userIsHome: true, seed: 21 });
  gkEng.phase = 'play';
  const gkP = gkEng.teams[0].gk;
  const gkFouler = gkEng.teams[0].outfield.find((p) => p.role === 'DEF');
  const gkVictim = gkEng.teams[1].outfield.find((p) => p.role === 'FWD');
  gkFouler.x = 0; gkFouler.z = -22; gkVictim.x = 0; gkVictim.z = -24;
  gkEng.rng = () => 0.5;
  const gkEv = gkEng.commitFoul(gkFouler, gkVictim, 'tackle');
  let maxProg = 0;
  for (let i = 0; i < 20 && gkEng.setPiece?.type === 'penalty'; i++) {
    gkEng.step(1 / 60, { ...idle, mz: -1, mzWorld: -1 });
    maxProg = Math.max(maxProg, (gkP.z - 32) * 1);
  }
  check('the user keeper cannot rush an AI penalty', gkEv?.penalty === true && gkEng.setPiece?.type === 'penalty' && gkP.z < -32 + 1.7,
    `keeper z=${gkP.z.toFixed(2)} prog=${maxProg.toFixed(2)}`);

  // Foul in the box = penalty. The AI taker strikes it after the referee's wait.
  const eng4 = makeEngine();
  eng4.phase = 'play';
  const fu4 = eng4.teams[0].outfield[0];
  const v4 = eng4.teams[1].outfield.find((p) => p.role === 'FWD');
  eng4.teams[1].outfield.forEach((q, i) => { if (q !== v4) { q.x = 12 + (i % 3) * 2; q.z = -22; } });
  fu4.x = 0; fu4.z = -25.5;
  v4.x = 0; v4.z = -27;
  eng4.rng = () => 0.7;
  const ev4 = eng4.commitFoul(fu4, v4, 'tackle');
  const penEv = eng4.drainEvents();
  const sp = eng4.setPiece;
  check('foul in the penalty box gives a penalty', ev4?.penalty === true && ev4.inBox && sp?.type === 'penalty' && sp.team === 1
    && Math.abs(eng4.ball.x) < 0.01 && Math.abs(eng4.ball.z - (-32 + 7.2)) < 0.01 && eng4.ball.owner?.id === sp.takerId
    && penEv.some((e) => e.type === 'penalty' && e.team === 1), `spot=(${eng4.ball.x.toFixed(1)}, ${eng4.ball.z.toFixed(1)}) taker=${eng4.ball.owner?.name}`);
  const takerId = sp?.takerId;
  let penaltyShot = null;
  for (let i = 0; i < 150 && !penaltyShot; i++) {
    eng4.step(1 / 60, { mx: 0, mz: 0, pass: false, through: false, shootHeld: false, shootDown: false, shootUp: false, switchPlayer: false });
    penaltyShot = eng4.drainEvents().find((e) => e.type === 'shot' && e.playerId === takerId) ?? null;
    if (eng4.phase !== 'play') break;
  }
  check('AI penalty taker shoots after the wait', !!penaltyShot && eng4.setPiece === null, `shot=${!!penaltyShot} t=${eng4.time.toFixed(2)}`);
}

// 14. Your character: Personality and PlayStyles (one character only).
{
  const names = ['Scoring', 'Passing', 'Ball Control', 'Defending', 'Physical', 'Goalkeeping'];
  const counts = Object.fromEntries(PLAYSTYLE_GROUPS.map((g) => [g.id, g.items.length]));
  check('PlayStyle groups match the requested counts', PLAYSTYLE_GROUPS.length === 6 && PLAYSTYLE_GROUPS.every((g, i) => g.name === names[i])
    && counts.scoring === 10 && counts.passing === 6 && counts.control === 6 && counts.defending === 6 && counts.physical === 6
    && counts.defending + counts.physical === 12 && counts.goalkeeping === 7 && PLAYSTYLE_LIST.length === 41, JSON.stringify(counts));
  const ids = new Set(PLAYSTYLE_LIST.map((it) => it.id));
  check('PlayStyle list has no duplicate ids', ids.size === PLAYSTYLE_LIST.length && PLAYSTYLE_LIST.every((it) => it.name && it.desc));
  const wantNames = ['Finesse Shot', 'Low Driven Shot', 'Gamechanger', 'Incisive Pass', 'Pinged Pass', 'Tiki Taka', 'Technical', 'Rapid', 'First Touch',
    'Intercept', 'Bruiser', 'Aerial Fortress', 'Far Reach', 'Footwork', 'Rush Out'];
  check('named PlayStyles are present', wantNames.every((n) => PLAYSTYLE_LIST.some((it) => it.name === n)),
    wantNames.filter((n) => !PLAYSTYLE_LIST.some((it) => it.name === n)).join(', '));
  check('Personalities are Maverick, Heartbeat and Virtuoso', PERSONALITY_ORDER.length === 3 && PERSONALITIES.maverick.name === 'Maverick'
    && PERSONALITIES.heartbeat.name === 'Heartbeat' && PERSONALITIES.virtuoso.name === 'Virtuoso' && PERSONALITIES.heartbeat.teamBonus === 2);
  const clean = normalizeTraits({ personality: 'nope', playstyles: ['finesse', 'finesse', 'bogus', 'power', 'chip', 'trivela', 'deadball'] });
  check('traits load clean: valid ids, no repeats, four slots', clean.personality === null && clean.playstyles.join(',') === 'finesse,power,chip,trivela', clean.playstyles.join(','));
  check('no-trait players get neutral effects', shotErrorMul({}) === 1 && passSpeedMul({}) === 1 && shotBendMul({}) === 1 && gkReachBonus({}) === 0 && blockChance({}) === 0);
  const fin = { playstyles: ['finesse'] };
  const pw = { playstyles: ['power'] };
  const ld = { playstyles: ['lowdriven'] };
  check('PlayStyle effects change only what they should', shotBendMul(fin) > 1 && shotErrorMul(fin, { shotType: 'curve' }) < 1 && shotErrorMul(pw, { shotType: 'power' }) < 1
    && lowDrivenActive(ld, 'normal') && !lowDrivenActive(ld, 'curve') && passSpeedMul({ playstyles: ['pinged'] }, { ground: true }) > 1
    && gkReachBonus({ playstyles: ['farreach'] }) > 0 && blockChance({ playstyles: ['block'] }) > 0 && tackleChanceBonus({ playstyles: ['slidetackle'] }, 'slide') > 0);

  // Traits reach the live engine for your star striker only.
  const withStar = (traits, mutate = (l) => l) => {
    const t = team('bayern');
    const i = t.players.findIndex((p) => p.role === 'FWD' && p.slot === 0);
    t.players[i] = mutate({ ...t.players[i], ...traits });
    return new MatchEngine({ userTeam: t, oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'authentic', userControl: 'team', userIsHome: true, seed: 12 });
  };
  const base = withStar({});
  const starBase = base.players.find((p) => p.userChar);
  const finesseEng = withStar({ playstyles: ['finesse'] });
  const starFin = finesseEng.players.find((p) => p.userChar);
  check('PlayStyles and Personality go on exactly one character', base.players.filter((p) => p.userChar).length === 1 && starBase.userStar
    && finesseEng.players.filter((p) => p.userChar).length === 1 && finesseEng.players.filter((p) => p.playstyles.length).length === 1 && starFin.playstyles.includes('finesse'));
  const curveShot = (eng, p) => {
    eng.phase = 'play'; eng.ball.owner = p; eng.ball.inPass = false; p.x = 0; p.z = 20; p.controlUntil = 0;
    eng.shoot(p, 0.7, 0, false, { shotType: 'curve' });
    return Math.abs(eng.ball.curve);
  };
  base.rng = () => 0.5; finesseEng.rng = () => 0.5;
  const cBase = curveShot(base, starBase);
  const cFin = curveShot(finesseEng, starFin);
  check('Finesse Shot bends the ball more in a live match', cFin > cBase * 1.1 && cBase > 0, `curve ${cBase.toFixed(2)} -> ${cFin.toFixed(2)}`);
  // Personality: Maverick shoots better, Heartbeat lifts his team-mates, Virtuoso has more stamina.
  const mavBase = withStar({}).players.find((p) => p.userChar);
  const mav = withStar({ personality: 'maverick' }).players.find((p) => p.userChar);
  check('Maverick adds shooting, dribbling and pace', mav.attrs.shooting >= mavBase.attrs.shooting + 5 && mav.attrs.dribbling > mavBase.attrs.dribbling && mav.attrs.pace > mavBase.attrs.pace,
    `shooting ${mavBase.attrs.shooting} -> ${mav.attrs.shooting}`);
  const hbTeam = withStar({ personality: 'heartbeat' });
  const mate = hbTeam.players.find((p) => p.teamIndex === 0 && !p.userChar && p.role === 'MID');
  const mateBase = base.players.find((p) => p.id === mate.id);
  check('Heartbeat gives every team-mate +2', mate.attrs.passing === mateBase.attrs.passing + 2 && mate.attrs.defending === mateBase.attrs.defending + 2,
    `passing ${mateBase.attrs.passing} -> ${mate.attrs.passing}`);
  const virt = withStar({ personality: 'virtuoso' }).players.find((p) => p.userChar);
  check('Virtuoso adds stamina and work rate', virt.staminaMax === starBase.staminaMax + 15 && staminaDrainMul(virt) < 1 && moveSpeedMul(virt, { sprinting: true }) > 1,
    `staminaMax ${starBase.staminaMax} -> ${virt.staminaMax}`);
}

// 15. Goalkeeper mode: the active player is the keeper, the dive follows the save stick.
{
  const t = team('liverpool');
  const gi = t.players.findIndex((p) => p.role === 'GK');
  t.players[gi] = { ...t.players[gi], personality: 'virtuoso', playstyles: ['farreach', 'footwork'] };
  const eng = new MatchEngine({
    userTeam: t, oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro,
    preset: 'competitive', userControl: 'gk', userIsHome: true, seed: 21,
  });
  eng.phase = 'play';
  const gk = eng.teams[0].gk;
  check('Goalkeeper mode controls only your keeper', eng.userControl === 'gk' && eng.activePlayer() === gk && gk.userChar && !gk.userStar
    && eng.players.filter((p) => p.userChar).length === 1 && gk.playstyles.includes('farreach') && gk.personality === 'virtuoso');
  // Save stick: a push to screen right dives to world -x; pushing up adds height.
  const empty = { mx: 0, mz: 0, pass: false, through: false, shootHeld: false, shootDown: false, shootUp: false, switchPlayer: false };
  eng.handleUserActions({ ...empty, dive: { x: 1, y: 0, wx: -1, wz: 0, mag: 1 } }, 1 / 60);
  check('save stick starts a dive in its direction', gk.diveTimer > 0 && gk.diveDirX < -0.9 && gk.divePower === 1,
    `timer=${gk.diveTimer.toFixed(2)} dir=${gk.diveDirX.toFixed(2)}`);
  eng.step(1 / 60, { ...empty, dive: { x: 1, y: 0, wx: -1, wz: 0, mag: 1 } });
  check('dive carries the keeper towards the ball side', gk.x < -0.05, `x=${gk.x.toFixed(2)}`);
  // A standing keeper cannot reach a shot into the corner; a dive in that direction saves it.
  const shot = (e) => {
    const k = e.teams[0].gk;
    k.x = 0; k.z = -31.4; k.diveTimer = 0; k.divePower = 0; k.diveUp = 0; k.stunTimer = 0; k.kickTimer = 0;
    e.ball.owner = null; e.ball.isShot = true; e.ball.shotSeq = 77; e.ball.lastSavedSeq = null; e.ball.shotTeam = 1; e.ball.shotBy = e.teams[1].outfield[0].id;
    e.ball.x = -2.0; e.ball.y = 0.5; e.ball.z = -30.2; e.ball.vx = 0; e.ball.vz = -10; e.ball.vy = 0.4; e.ball.curve = 0; e.ball.shotRange = 14;
    e.blockSeq = null;
  };
  const standEng = new MatchEngine({ userTeam: team('liverpool'), oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'competitive', userControl: 'gk', userIsHome: true, seed: 21 });
  standEng.phase = 'play';
  shot(standEng);
  standEng.checkGoalkeeperSaves();
  const standGk = standEng.teams[0].gk;
  // Without a dive the reach is short: the stubbed corner shot is out of reach... unless the keeper has the traits, so use a plain keeper here.
  const standSaved = standGk.stats.saves;
  shot(eng);
  // The save stick is pushed to the ball side: the keeper is diving right as the shot arrives.
  gk.diveTimer = 0.4; gk.divePower = 1; gk.diveDirX = -1; gk.diveDirZ = 0; gk.diveUp = 0;
  eng.rng = () => 0.01;
  eng.checkGoalkeeperSaves();
  check('a dive towards the ball turns a corner shot into a save', standSaved === 0 && gk.stats.saves === 1 && eng.ball.owner === gk,
    `standing saves=${standSaved}, diving saves=${gk.stats.saves}`);
  // Distribution: PASS rolls it to a team-mate, SHOOT/F punts it clear.
  eng.giveBall(gk, 'save');
  eng.handleUserActions({ ...empty, pass: true }, 1 / 60);
  const passed = eng.ball.inPass && eng.ball.passTeam === 0 && eng.ball.passFromId === gk.id && eng.ball.owner === null;
  let receiver = null;
  for (let i = 0; i < 150 && !receiver; i++) {
    eng.step(1 / 60, empty);
    if (eng.ball.owner && eng.ball.owner.teamIndex === 0) receiver = eng.ball.owner;
  }
  check('keeper PASS rolls the ball to a team-mate', passed && !!receiver && receiver !== gk, `receiver=${receiver?.name ?? 'none'}`);
  const gk2 = eng.teams[0].gk;
  eng.setPiece = null; eng.giveBall(gk2, 'save');
  eng.handleUserActions({ ...empty, shootDown: true }, 1 / 60);
  check('keeper punt clears the ball downfield', eng.ball.owner === null && Math.abs(eng.ball.vz) > 8, `vz=${eng.ball.vz.toFixed(1)}`);
}

// 16. Goalkeeper career: GK position, mix of clean sheets, stronger opponents only live.
{
  check('Goalkeeper is a career position', POSITIONS.GK?.role === 'GK' && POSITION_ORDER.includes('GK') && POSITIONS.GK.targetContributions === 4);
  const st = createCareerState({ name: 'Kai Glove', position: 'GK', originId: 'dockyard', styleId: 'press', clubId: 'liverpool', seed: 5 });
  check('Goalkeeper career starts with your keeper in goal', st.pro.role === 'GK' && st.pro.position === 'GK' && [1, 13, 22, 31, 40].includes(st.pro.number),
    `number=${st.pro.number} ovr=${st.pro.ovr}`);
  const setup = getCareerMatchSetup(st);
  const proInLineup = setup.userLineup.find((p) => p.isPro);
  check('career lineup puts your pro in the goalkeeper slot', proInLineup?.role === 'GK' && setup.userLineup.filter((p) => p.role === 'GK').length === 1);
  const plainOpp = buildClubLineup(setup.info.oppId);
  check('simulated career matches use the normal opponent lineup (no boost)',
    setup.oppLineup.every((p, i) => p.attrs.defending === plainOpp[i].attrs.defending && p.attrs.shooting === plainOpp[i].attrs.shooting));
  const boosted = boostLineup(setup.oppLineup, 8);
  check('boostLineup raises every opponent attribute by 8 for live matches', boosted.every((p, i) => p.attrs.defending === Math.min(99, setup.oppLineup[i].attrs.defending + 8)
    && p.attrs.shooting === Math.min(99, setup.oppLineup[i].attrs.shooting + 8)));
  const sim = simulateCareerMatch(st);
  check('Goalkeeper sim gives a keeper rating from goals conceded', sim?.pro && sim.pro.rating >= 5.3 && sim.pro.rating <= 9.5 && sim.pro.goals === 0 && sim.pro.assists === 0,
    `gf=${sim?.gf} ga=${sim?.ga} rating=${sim?.pro?.rating}`);
  const rev = finalizeCareerRound(st, sim);
  check('clean sheet is counted for a goalkeeper', st.stats.cleanSheets === (sim.ga === 0 ? 1 : 0) && (sim.ga !== 0 || contributionCount(st) === 1) && rev.seasonAvg > 5,
    `ga=${sim.ga} cleanSheets=${st.stats.cleanSheets}`);
}

// 17. Goalkeeper attributes, slower shots, live ratings, headers/volleys and corners.
{
  const gkKeys = ['gkDiving', 'gkHandling', 'gkReflexes', 'gkKicking', 'gkPositioning'];
  const eng = makeEngine();
  const gk = eng.teams[1].gk;
  check('goalkeeper attributes are on every runtime player',
    gkKeys.every((k) => Number.isFinite(gk.attrs[k])) && eng.players.every((p) => gkKeys.every((k) => Number.isFinite(p.attrs[k]))),
    gkKeys.map((k) => `${k}=${gk.attrs[k]}`).join(' '));

  // Shots are slower than the old 29-32 m/s AI strikes.
  const slowEng = makeEngine();
  slowEng.phase = 'play';
  slowEng.rng = () => 0.5;
  const aiShooter = slowEng.teams[1].outfield.find((q) => q.role === 'FWD');
  aiShooter.x = 0; aiShooter.z = -21; aiShooter.controlUntil = 0;
  slowEng.giveBall(aiShooter, 'test');
  slowEng.shoot(aiShooter, 0.6, 0, true, { shotType: 'normal' });
  const aiShotSpeed = Math.hypot(slowEng.ball.vx, slowEng.ball.vz);
  check('AI shots are slower', aiShotSpeed < 26, `speed=${aiShotSpeed.toFixed(1)} m/s`);
}

// Headers and volleys: a high ball is headed, a waist-high ball is volleyed.
{
  const eng = makeEngine();
  eng.phase = 'play';
  eng.setPiece = null;
  const p = eng.teams[0].outfield.find((q) => q.role === 'FWD');
  const b = eng.ball;
  const place = (y) => {
    b.owner = null; b.inPass = false; b.isShot = false; b.shotBy = null; b.shotTeam = null;
    b.vx = 0; b.vy = 0; b.vz = 0; b.curve = 0; b.lastSavedSeq = null; b.passKind = null;
    b.x = 0; b.z = 26; b.y = y; b.lastTouchTeam = 0; b.lastTouchId = p.id;
    p.x = 0.7; p.z = 26.4; p.vx = 0; p.vz = 0; p.aerialCooldown = 0; p.stunTimer = 0; p.kickTimer = 0;
    eng.teams[1].gk.x = 0; eng.teams[1].gk.z = 31.2;
    eng.drainEvents();
  };
  place(1.7);
  const okHeader = eng.tryAerialShot(p, 0.5, false);
  const evH = eng.drainEvents().find((e) => e.type === 'shot');
  const headerSpeed = Math.hypot(eng.ball.vx, eng.ball.vz);
  place(0.9);
  const okVolley = eng.tryAerialShot(p, -0.4, false);
  const evV = eng.drainEvents().find((e) => e.type === 'shot');
  check('a high ball is headed and a mid-height ball is volleyed',
    okHeader && evH?.shotType === 'header' && evH?.aerial === 'header' && okVolley && evV?.shotType === 'volley' && evV?.aerial === 'volley'
    && eng.ball.isShot && eng.ball.shotBy === p.id && headerSpeed < 20,
    `header=${evH?.shotType}@${headerSpeed.toFixed(1)} volley=${evV?.shotType}`);
}

// Conceding drops the keeper and defender ratings immediately; a tackle lifts a defender.
{
  const eng = makeEngine();
  eng.phase = 'play';
  const gk = eng.teams[0].gk;
  const def = eng.teams[0].outfield.find((q) => q.role === 'DEF');
  const beforeGk = gk.rating;
  const beforeDef = def.rating;
  eng.handleGoal(1);
  check('conceding drops the keeper and defender ratings',
    gk.rating < beforeGk && def.rating < beforeDef,
    `gk ${beforeGk} -> ${gk.rating}, def ${beforeDef} -> ${def.rating}`);

  const eng2 = makeEngine();
  eng2.phase = 'play';
  const def2 = eng2.teams[0].outfield.find((q) => q.role === 'DEF');
  const carrier = eng2.teams[1].outfield.find((q) => q.role === 'MID');
  eng2.giveBall(carrier, 'test');
  def2.x = carrier.x; def2.z = carrier.z + 0.5;
  const before = def2.rating;
  eng2.stealBall(def2, carrier, 'tackle');
  check('a successful tackle raises a defender rating',
    def2.stats.tackles === 1 && def2.rating > before,
    `rating ${before} -> ${def2.rating}`);
}

// Defender mode: a pro defender who drifts far from his station loses rating.
{
  const userT = team('bayern');
  const di = userT.players.findIndex((q) => q.role === 'DEF');
  userT.players[di] = { ...userT.players[di], isPro: true };
  const eng = new MatchEngine({
    userTeam: userT, oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro,
    preset: 'authentic', userControl: 'pro', userIsHome: true, seed: 12,
  });
  eng.phase = 'play';
  eng.setPiece = null;
  const pro = eng.proPlayer;
  const carrier = eng.teams[1].outfield.find((q) => q.role === 'MID');
  eng.giveBall(carrier, 'test');
  carrier.x = 0; carrier.z = 10;
  for (const q of eng.players) if (q !== pro && q !== carrier) { q.x = q.teamIndex === 0 ? 9 : -9; q.z = q.teamIndex === 0 ? -6 : 12; }
  pro.x = 18; pro.z = 24; pro.vx = 0; pro.vz = 0;
  const before = pro.rating;
  for (let i = 0; i < 200; i++) eng.updateDefenderPosition(1 / 60);
  check('a defender out of position loses rating',
    pro?.role === 'DEF' && eng.activePlayer() === pro && pro.outOfPosition === true && pro.rating < before && pro.stats.misposition > 0,
    `rating ${before} -> ${pro.rating}, out=${pro.outOfPosition}, misposition=${pro.stats.misposition.toFixed(1)}s`);
}

// Corners: the user's corner is a cross into the box aimed at an attacker.
{
  const eng = makeEngine();
  eng.phase = 'play';
  eng.restartCorner(0, 1);
  eng.updateActiveSelection(true);
  const taker = eng.ball.owner;
  const box = eng.pickCornerTarget(taker);
  eng.drainEvents();
  eng.handleUserActions({ mx: 0, mz: 1, sprint: false, pass: true, through: false, shootHeld: false, shootUp: false, shootDown: false, switchPlayer: false }, 1 / 60);
  const b = eng.ball;
  check('a user corner is crossed into the box',
    !!taker && b.inPass && b.passKind === 'cross' && b.isCornerCross === true && b.passTargetId === box?.id && b.passTargetZ > 22,
    `taker=${taker?.name} target=${box?.name} kind=${b.passKind} targetZ=${b.passTargetZ?.toFixed(1)}`);

  // The cross comes in high, the user's receiver stays in the air, and a SHOOT
  // press turns it into a header or a volley.
  const boxTarget = eng.playersById[b.passTargetId];
  const idle = { mx: 0, mz: 0, sprint: false, pass: false, through: false, shootHeld: false, shootUp: false, shootDown: false, switchPlayer: false };
  let userAerial = null;
  let crossedInAir = false;
  let minCrossY = 99;
  for (let i = 0; i < 150 && !userAerial; i++) {
    const active = eng.activePlayer();
    if (eng.ball.inPass && eng.ball.passKind === 'cross' && eng.ball.y > 1.0) {
      crossedInAir = true;
      minCrossY = Math.min(minCrossY, eng.ball.y);
    }
    const press = active === boxTarget && eng.canAerialShoot(active);
    eng.step(1 / 60, { ...idle, ...(press ? { shootDown: true, mx: 0.3 } : {}) });
    userAerial = eng.drainEvents().find((e) => e.type === 'shot' && e.aerial) ?? null;
    if (eng.ball.owner) break;
  }
  check('a corner cross stays in the air and SHOOT heads or volleys it',
    crossedInAir && !!userAerial && eng.activePlayer() === boxTarget && (userAerial.shotType === 'header' || userAerial.shotType === 'volley') && userAerial.user === true,
    `aerial=${userAerial?.shotType} y=${minCrossY.toFixed(1)} active=${eng.activePlayer()?.name}`);

  // AI attackers also attack a corner cross with a header or a volley.
  const aiEng = new MatchEngine({
    userTeam: team('bayern'), oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro,
    preset: 'authentic', userControl: 'ai', userIsHome: true, seed: 12,
  });
  aiEng.phase = 'play';
  aiEng.restartCorner(0, 1);
  const aiTaker = aiEng.ball.owner;
  const aiTarget = aiEng.pickCornerTarget(aiTaker);
  aiEng.passTo(aiTaker, aiTarget, { lofted: true, cross: true, corner: true });
  aiEng.rng = () => 0.01;
  aiEng.drainEvents();
  let aiAerial = null;
  for (let i = 0; i < 150 && !aiAerial; i++) {
    aiEng.step(1 / 60, {});
    aiAerial = aiEng.drainEvents().find((e) => e.type === 'shot' && e.aerial) ?? null;
  }
  check('AI attackers head or volley a corner cross',
    !!aiAerial && aiAerial.user === false && (aiAerial.shotType === 'header' || aiAerial.shotType === 'volley') && aiAerial.team === 0,
    `aerial=${aiAerial?.shotType} by=${aiAerial ? aiEng.playersById[aiAerial.playerId]?.name : 'none'}`);
}

// A save starts the dive and the catch/parry pose.
{
  const eng = makeEngine();
  eng.phase = 'play';
  eng.setPiece = null;
  eng.rng = () => 0.01;
  const gk = eng.teams[1].gk;
  gk.x = 0; gk.z = 31.2; gk.diveTimer = 0; gk.saveTimer = 0;
  const b = eng.ball;
  b.owner = null; b.inPass = false; b.isShot = true; b.shotSeq = 501; b.lastSavedSeq = null;
  b.shotTeam = 0; b.shotBy = eng.teams[0].outfield[0].id;
  b.x = 0.4; b.y = 0.6; b.z = 30.4; b.vx = 0; b.vz = 10; b.vy = 0.5; b.curve = 0; b.shotRange = 10;
  eng.checkGoalkeeperSaves();
  check('a save starts the diving and save poses',
    gk.stats.saves === 1 && gk.diveTimer > 0 && gk.saveTimer > 0 && gk.divePower > 0
    && (gk.saveKind === 'catch' || gk.saveKind === 'parry'),
    `dive=${gk.diveTimer.toFixed(2)} save=${gk.saveTimer.toFixed(2)} kind=${gk.saveKind} power=${gk.divePower.toFixed(2)}`);
}

// Goalkeeper attributes change what the keeper can reach: the same corner shot
// beats a low-diving keeper and is saved by a high-diving keeper.
{
  const run = (diving) => {
    const eng = new MatchEngine({
      userTeam: team('liverpool'), oppTeam: team('man-utd'), minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro,
      preset: 'competitive', userControl: 'gk', userIsHome: true, seed: 21,
    });
    eng.phase = 'play';
    eng.setPiece = null;
    eng.rng = () => 0.01;
    const gk = eng.teams[0].gk;
    gk.x = 0; gk.z = -31.4; gk.diveTimer = 0; gk.stunTimer = 0; gk.kickTimer = 0;
    gk.attrs.gkDiving = diving; gk.attrs.gkPositioning = 82; gk.attrs.gkHandling = 86; gk.attrs.gkReflexes = 82;
    const b = eng.ball;
    b.owner = null; b.inPass = false; b.isShot = true; b.shotSeq = 602; b.lastSavedSeq = null; b.shotTeam = 1; b.shotBy = eng.teams[1].outfield[0].id;
    b.x = -1.5; b.y = 0.5; b.z = -31.0; b.vx = 0; b.vz = -10; b.vy = 0.4; b.curve = 0; b.shotRange = 9;
    eng.checkGoalkeeperSaves();
    return gk.stats.saves;
  };
  const low = run(40);
  const high = run(95);
  check('goalkeeper attributes change save reach', low === 0 && high === 1, `low diving saves=${low}, high diving saves=${high}`);
}

// 18. Free kick accuracy, drawn free kicks and penalties, titles and horror tackles.
{
  const empty = { mx: 0, mz: 0, pass: false, through: false, shootHeld: false, shootDown: false, shootUp: false, switchPlayer: false };
  const newMid = (seed = 7) => createCareerState({ name: 'Nico Tempo', position: 'CM', originId: 'dockyard', styleId: 'press', clubId: 'bayern', seed });

  // 18a. Free kick accuracy: a midfielder-only attribute.
  const midState = newMid();
  const stState = createCareerState({ name: 'Rio Nine', position: 'ST', originId: 'dockyard', styleId: 'press', clubId: 'bayern', seed: 7 });
  const gkState = createCareerState({ name: 'Kai Glove', position: 'GK', originId: 'dockyard', styleId: 'press', clubId: 'liverpool', seed: 5 });
  check('free kick accuracy is a midfield attribute option',
    FREEKICK_ATTRIBUTE_KEYS.length === 1 && FREEKICK_ATTRIBUTE_KEYS[0] === 'freeKick'
    && ATTRIBUTE_LABELS.freeKick === 'Free kick accuracy' && ALL_ATTRIBUTE_KEYS.includes('freeKick')
    && Number.isFinite(midState.pro.attrs.freeKick) && midState.pro.role === 'MID'
    && deriveFreeKick({ passing: 80, shooting: 70 }) === Math.round(80 * 0.55 + 70 * 0.45),
    `freeKick=${midState.pro.attrs.freeKick} derived=${deriveFreeKick({ passing: 80, shooting: 70 })}`);
  midState.development.skillPoints = 5; stState.development.skillPoints = 5; gkState.development.skillPoints = 5;
  const beforeFk = midState.pro.attrs.freeKick;
  const midUp = upgradeProAttribute(midState, 'freeKick');
  const stUp = upgradeProAttribute(stState, 'freeKick');
  const gkUp = upgradeProAttribute(gkState, 'freeKick');
  check('only a midfielder can upgrade free kick accuracy',
    midUp.ok === true && midState.pro.attrs.freeKick === beforeFk + 1 && !stUp.ok && !gkUp.ok,
    `mid ${beforeFk}->${midState.pro.attrs.freeKick} st=${stUp.ok} gk=${gkUp.ok}`);
  const setup = getCareerMatchSetup(newMid());
  const proLineup = setup.userLineup.find((p) => p.isPro);
  check('your career pro keeps free kick accuracy in the match lineup',
    proLineup?.role === 'MID' && Number.isFinite(proLineup.attrs.freeKick) && proLineup.attrs.freeKick >= 25,
    `freeKick=${proLineup?.attrs.freeKick}`);

  // 18b. Titles unlock only past 50 free kick goals and past 100 penalty goals.
  const titleState = newMid();
  titleState.careerTotals.freeKickGoals = 50; titleState.careerTotals.penaltyGoals = 100;
  const atLine = getCareerTitles(titleState);
  titleState.careerTotals.freeKickGoals = 51; titleState.careerTotals.penaltyGoals = 101;
  const pastLine = getCareerTitles(titleState);
  check('career titles unlock past 50 free kicks and 100 penalties',
    CAREER_TITLES.length === 2 && atLine.length === 2 && atLine.every((t) => !t.earned) && pastLine.every((t) => t.earned)
    && pastLine[0].name === 'Free Kick Maestro' && pastLine[1].name === 'Penalty Kick Maestro'
    && pastLine[0].target === 51 && pastLine[1].target === 101,
    `${atLine.map((t) => `${t.name} ${t.count}/${t.target}`).join(', ')} -> earned ${pastLine.filter((t) => t.earned).length}/2`);
  const simState = newMid(11);
  const sim = simulateCareerMatch(simState);
  sim.pro.freeKickGoals = 51; sim.pro.penaltyGoals = 101;
  const simRev = finalizeCareerRound(simState, sim);
  const simTitles = simRev.titles ?? [];
  check('the career report counts free kick and penalty goals for the titles',
    simState.careerTotals.freeKickGoals === 51 && simState.stats.freeKickGoals === 51
    && simState.careerTotals.penaltyGoals === 101 && simState.stats.penaltyGoals === 101
    && simTitles.length === 2 && simTitles.every((t) => t.earned)
    && simState.milestones.freeKickMaestro === true && simState.milestones.penaltyKickMaestro === true,
    `fk=${simState.careerTotals.freeKickGoals} pen=${simState.careerTotals.penaltyGoals} milestones=${!!simState.milestones.freeKickMaestro}/${!!simState.milestones.penaltyKickMaestro}`);

  // 18c. Free kick: play stops, everyone freezes, the cursor locks on the taker,
  // and the normal buttons do nothing until the drawn shot is released.
  const fkEng = makeEngine();
  fkEng.phase = 'play';
  const fkVictim = fkEng.activePlayer();
  fkVictim.x = 8; fkVictim.z = 3;
  const fkFouler = fkEng.teams[1].outfield.find((q) => q.role === 'DEF');
  fkFouler.x = 8; fkFouler.z = 1.6;
  fkEng.teams[1].outfield.forEach((q) => { if (q !== fkFouler) { q.x = -6; q.z = -10; } });
  fkEng.rng = () => 0.5;
  const fkFoul = fkEng.commitFoul(fkFouler, fkVictim, 'slide');
  fkEng.drainEvents();
  const fkSp = fkEng.setPiece;
  const fkInfo = fkEng.getSetPieceInfo();
  check('a free kick outside the box stops play for you',
    fkFoul?.type === 'foul' && fkFoul.penalty === false && fkFoul.card == null
    && fkSp?.type === 'freekick' && fkSp.team === 0 && fkSp.takerId === fkVictim.id
    && fkEng.isUserSetPiece() === true && fkEng.activePlayer() === fkVictim && fkEng.ball.owner === fkVictim
    && fkInfo?.type === 'freekick' && fkInfo.hasWall && fkInfo.wall.length >= 2 && fkInfo.freeKick >= 25,
    `sp=${fkSp?.type} taker=${fkSp?.takerId} wall=${fkInfo?.wall?.length} freeKick=${fkInfo?.freeKick}`);
  const fkStart = new Map(fkEng.players.filter((q) => q.id !== fkSp.takerId).map((q) => [q.id, { x: q.x, z: q.z }]));
  const fkClock = fkEng.elapsed;
  let fkAutoShots = 0; let fkAutoPasses = 0;
  for (let i = 0; i < 600; i++) {
    fkEng.step(1 / 60, empty);
    for (const e of fkEng.drainEvents()) { if (e.type === 'shot') fkAutoShots++; if (e.type === 'pass') fkAutoPasses++; }
  }
  let fkDrift = 0;
  for (const q of fkEng.players) {
    if (q.id === fkSp.takerId || q.sentOff) continue;
    const s = fkStart.get(q.id);
    fkDrift = Math.max(fkDrift, Math.hypot(q.x - s.x, q.z - s.z));
  }
  check('everyone freezes and the game waits for your free kick',
    fkEng.setPiece?.type === 'freekick' && fkEng.isUserSetPiece() && fkAutoShots === 0 && fkAutoPasses === 0
    && fkEng.ball.owner === fkVictim && fkEng.activePlayer() === fkVictim
    && fkDrift < 0.05 && Math.abs(fkEng.elapsed - fkClock) < 1e-6,
    `setPiece=${fkEng.setPiece?.type} shots=${fkAutoShots} passes=${fkAutoPasses} drift=${fkDrift.toFixed(3)} clock=${(fkEng.elapsed - fkClock).toFixed(2)}`);
  fkEng.handleUserActions({ ...empty, shootDown: true, shootHeld: true }, 1 / 60);
  fkEng.handleUserActions({ ...empty, shootUp: true, pass: true, through: true }, 1 / 60);
  check('shoot and pass buttons do nothing during your free kick',
    fkEng.ball.owner === fkVictim && fkEng.setPiece?.type === 'freekick' && fkEng.userCharge === 0
    && fkEng.drainEvents().every((e) => e.type !== 'shot' && e.type !== 'pass'));

  // 18d. Aim preview: the wall blocks a straight line; a curved line goes around it.
  const wallEng = makeEngine();
  wallEng.phase = 'play';
  const wVictim = wallEng.activePlayer();
  wVictim.x = 0; wVictim.z = 14;
  const wFouler = wallEng.teams[1].outfield.find((q) => q.role === 'DEF');
  wFouler.x = 0; wFouler.z = 12.6;
  wallEng.teams[1].outfield.forEach((q) => { if (q !== wFouler) { q.x = -8; q.z = -12; } });
  wallEng.rng = () => 0.5;
  wallEng.commitFoul(wFouler, wVictim, 'slide');
  wallEng.drainEvents();
  const wallStraight = wallEng.previewUserSetPiece({ targetX: 2.5, targetY: 1.0, bend: 0, power: 0.9 });
  wallEng.strikeUserSetPiece({ targetX: 2.5, targetY: 1.0, bend: 0, power: 0.9 });
  const wallEvs = [];
  for (let i = 0; i < 180; i++) {
    wallEng.step(1 / 60, empty);
    wallEvs.push(...wallEng.drainEvents());
    if (wallEng.phase !== 'play') break;
  }
  check('a straight free kick into the wall is blocked',
    wallStraight?.wallHit === true && wallEvs.some((e) => e.type === 'block' && e.wall === true) && !wallEvs.some((e) => e.type === 'goal'),
    `previewHit=${wallStraight?.wallHit} events=${wallEvs.map((e) => e.type).join(',')}`);
  const curveEng = makeEngine();
  curveEng.phase = 'play';
  const cVictim = curveEng.activePlayer();
  cVictim.x = 4; cVictim.z = 12;
  const cFouler = curveEng.teams[1].outfield.find((q) => q.role === 'DEF');
  cFouler.x = 4; cFouler.z = 10.6;
  curveEng.teams[1].outfield.forEach((q) => { if (q !== cFouler) { q.x = -8; q.z = -12; } });
  curveEng.rng = () => 0.5;
  curveEng.commitFoul(cFouler, cVictim, 'slide');
  curveEng.drainEvents();
  const straightLine = curveEng.previewUserSetPiece({ targetX: 0, targetY: 0.9, bend: 0, power: 0.85 });
  const curledLine = curveEng.previewUserSetPiece({ targetX: 0, targetY: 0.9, bend: 4, power: 0.85 });
  check('a curved aim line goes around the wall',
    straightLine?.wallHit === true && curledLine?.wallHit === false && curledLine?.points?.length >= 2 && straightLine.points.length >= 2,
    `straightHit=${straightLine?.wallHit} curledHit=${curledLine?.wallHit} points=${curledLine?.points?.length}`);

  // 18e. A drawn free kick scores and is counted as a free kick goal.
  const goalEng = makeEngine();
  goalEng.phase = 'play';
  const gVictim = goalEng.activePlayer();
  gVictim.x = 8; gVictim.z = 3;
  const gFouler = goalEng.teams[1].outfield.find((q) => q.role === 'DEF');
  gFouler.x = 8; gFouler.z = 1.6;
  goalEng.teams[1].outfield.forEach((q) => { if (q !== gFouler) { q.x = -6; q.z = -10; } });
  goalEng.rng = () => 0.5;
  goalEng.commitFoul(gFouler, gVictim, 'slide');
  goalEng.drainEvents();
  const fkAim = { targetX: -3.2, targetY: 2.0, bend: 0, power: 0.95 };
  const fkPrev = goalEng.previewUserSetPiece(fkAim);
  const fkStruck = goalEng.strikeUserSetPiece(fkAim);
  const fkShot = goalEng.drainEvents().find((e) => e.type === 'shot');
  const fkGoalEvs = [];
  for (let i = 0; i < 300; i++) {
    goalEng.step(1 / 60, empty);
    fkGoalEvs.push(...goalEng.drainEvents());
    if (goalEng.phase !== 'play') break;
  }
  const fkGoal = fkGoalEvs.find((e) => e.type === 'goal');
  check('your drawn free kick scores and counts as a free kick goal',
    fkPrev?.points?.length >= 2 && fkStruck === true && fkShot?.setPiece === 'freekick'
    && fkGoal?.setPiece === 'freekick' && fkGoal?.scorerId === gVictim.id && gVictim.stats.freeKickGoals === 1,
    `struck=${fkStruck} goal=${!!fkGoal} fkGoals=${gVictim.stats.freeKickGoals}`);

  // 18f. A penalty waits for the drawn shot (never automatic) and a corner scores.
  const penEng = makeEngine();
  penEng.phase = 'play';
  const penVictim = penEng.teams[0].outfield.find((q) => q.role === 'FWD');
  penVictim.x = 0; penVictim.z = 28.2;
  const penFouler = penEng.teams[1].outfield.find((q) => q.role === 'DEF');
  penFouler.x = 0; penFouler.z = 29.4;
  penEng.teams[1].outfield.forEach((q) => { if (q !== penFouler) { q.x = -6; q.z = 10; } });
  penEng.rng = () => 0.7;
  const penFoul = penEng.commitFoul(penFouler, penVictim, 'slide');
  penEng.drainEvents();
  const penSp = penEng.setPiece;
  const penClock = penEng.elapsed;
  const penStart = new Map(penEng.players.filter((q) => q.id !== penSp?.takerId).map((q) => [q.id, { x: q.x, z: q.z }]));
  let penAuto = 0;
  for (let i = 0; i < 600; i++) {
    penEng.step(1 / 60, empty);
    penAuto += penEng.drainEvents().filter((e) => e.type === 'shot').length;
  }
  let penDrift = 0;
  for (const q of penEng.players) {
    if (q.id === penSp?.takerId || q.sentOff) continue;
    const s = penStart.get(q.id);
    penDrift = Math.max(penDrift, Math.hypot(q.x - s.x, q.z - s.z));
  }
  check('a penalty in the box waits for your drawn shot, never automatic',
    penFoul?.penalty === true && penSp?.type === 'penalty' && penSp.team === 0
    && penEng.isUserSetPiece() && penEng.activePlayer()?.id === penSp.takerId && penEng.ball.owner?.id === penSp.takerId
    && penAuto === 0 && penEng.setPiece?.type === 'penalty' && Math.abs(penEng.elapsed - penClock) < 1e-6 && penDrift < 0.05,
    `taker=${penEng.playersById[penSp?.takerId]?.name} auto=${penAuto} setPiece=${penEng.setPiece?.type} drift=${penDrift.toFixed(3)}`);
  const penTaker = penEng.playersById[penSp.takerId];
  const penAim = { targetX: 2.6, targetY: 1.2, bend: 0, power: 0.95 };
  const penPrev = penEng.previewUserSetPiece(penAim);
  const penStruck = penEng.strikeUserSetPiece(penAim);
  const penShot = penEng.drainEvents().find((e) => e.type === 'shot');
  const penEvs = [];
  for (let i = 0; i < 300; i++) {
    penEng.step(1 / 60, empty);
    penEvs.push(...penEng.drainEvents());
    if (penEng.phase !== 'play') break;
  }
  const penGoal = penEvs.find((e) => e.type === 'goal');
  check('your drawn penalty scores and counts as a penalty goal',
    penPrev?.points?.length >= 2 && penStruck === true && penShot?.setPiece === 'penalty'
    && penGoal?.setPiece === 'penalty' && penGoal?.scorerId === penTaker.id && penTaker.stats.penaltyGoals === 1,
    `struck=${penStruck} goal=${!!penGoal} penGoals=${penTaker.stats.penaltyGoals}`);

  // 18g. Career pro (midfielder): the free kick locks on your pro, never a team-mate.
  const proState = newMid(7);
  const proSetup = getCareerMatchSetup(proState);
  const proClub = CLUBS[proState.pro.clubId];
  const proOpp = CLUBS[proSetup.info.oppId];
  const proEng = new MatchEngine({
    userTeam: { clubId: proState.pro.clubId, name: proClub.name, code: proClub.code, shortName: proClub.shortName, styleId: proState.pro.styleId, style: getStyleEngine(proState.pro.styleId), players: proSetup.userLineup },
    oppTeam: { clubId: proSetup.info.oppId, name: proOpp.name, code: proOpp.code, shortName: proOpp.shortName, styleId: proOpp.playstyle, style: getStyleEngine(proOpp.playstyle), players: proSetup.oppLineup },
    minutes: 4, difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'authentic', userControl: 'pro', userIsHome: true, seed: 12, proPosLabel: 'Midfielder',
  });
  proEng.phase = 'play';
  const pro = proEng.proPlayer;
  pro.x = 8; pro.z = 3;
  const proFouler = proEng.teams[1].outfield.find((q) => q.role === 'DEF');
  proFouler.x = 8; proFouler.z = 1.6;
  proEng.teams[1].outfield.forEach((q) => { if (q !== proFouler) { q.x = -6; q.z = -10; } });
  proEng.rng = () => 0.5;
  proEng.commitFoul(proFouler, pro, 'slide');
  proEng.drainEvents();
  const proInfo = proEng.getSetPieceInfo();
  check('your midfielder pro takes and aims his own free kicks',
    proEng.userControl === 'pro' && pro?.role === 'MID' && Number.isFinite(pro.attrs.freeKick)
    && proEng.isUserSetPiece() && proInfo?.type === 'freekick' && proInfo.takerId === pro.id
    && proEng.activePlayer() === pro && proEng.setPiece.wall.length >= 2 && proInfo.freeKick === pro.attrs.freeKick,
    `pro=${pro?.name} role=${pro?.role} freeKick=${pro?.attrs.freeKick} active=${proEng.activePlayer()?.name}`);

  // 18h. Horror tackles: aggressive AI opponents foul often, giving free kicks and penalties.
  const runHorror = (oz) => {
    const eng = makeEngine();
    eng.phase = 'play';
    const owner = eng.teams[0].outfield.find((q) => q.role === 'FWD');
    const def = eng.teams[1].outfield.find((q) => q.role === 'DEF');
    eng.teams[1].outfield.forEach((q) => { if (q !== def) { q.x = -15; q.z = -20; } });
    eng.teams[0].outfield.forEach((q) => { if (q !== owner) { q.x = 12; q.z = 0; } });
    // In the box the defender dives in even while the attacker is still settling the ball.
    owner.x = 0; owner.z = oz; owner.vx = 0; owner.vz = 0; owner.dirX = 0; owner.dirZ = 1; owner.controlUntil = oz === 28.2 ? 5.4 : 0;
    def.x = 0; def.z = oz - 1.3; def.tackleCooldown = 0; def.stunTimer = 0; def.lungeTimer = 0; def.slideTimer = 0;
    const b = eng.ball;
    b.owner = owner; b.x = owner.x; b.z = owner.z + 0.6; b.y = 0.42; b.vx = 0; b.vy = 0; b.vz = 0; b.inPass = false; b.isShot = false;
    eng.setPiece = null; eng.time = 5; eng.foulCooldown = 0; eng.rng = () => 0.5;
    eng.resolveAITackles();
    const ev = eng.drainEvents().find((e) => e.type === 'foul');
    return { eng, ev };
  };
  const hIn = runHorror(28.2);
  const hOut = runHorror(18);
  check('AI horror tackles give penalties in the box and free kicks outside',
    hIn.ev?.kind === 'horror' && hIn.ev.penalty === true && hIn.ev.card == null && hIn.eng.setPiece?.type === 'penalty'
    && hIn.eng.setPiece.team === 0 && hIn.eng.isUserSetPiece()
    && hOut.ev?.kind === 'horror' && hOut.ev.penalty === false && hOut.eng.setPiece?.type === 'freekick'
    && hOut.eng.setPiece.team === 0 && hOut.eng.setPiece.wall.length >= 2 && hOut.eng.isUserSetPiece(),
    `inBox=${hIn.ev?.penalty}/${hIn.eng.setPiece?.type} outBox=${hOut.ev?.penalty}/${hOut.eng.setPiece?.type} wall=${hOut.eng.setPiece?.wall?.length}`);

  // 18i. Dead Ball PlayStyle boosts a drawn free kick.
  const kickSpeed = (styles) => {
    const eng = makeEngine();
    eng.phase = 'play';
    const taker = eng.activePlayer();
    taker.playstyles = styles;
    taker.x = 8; taker.z = 3;
    const fouler = eng.teams[1].outfield.find((q) => q.role === 'DEF');
    fouler.x = 8; fouler.z = 1.6;
    eng.teams[1].outfield.forEach((q) => { if (q !== fouler) { q.x = -6; q.z = -10; } });
    eng.rng = () => 0.5;
    eng.commitFoul(fouler, taker, 'slide');
    eng.drainEvents();
    eng.strikeUserSetPiece({ targetX: 2.8, targetY: 1.5, bend: 4, power: 0.9 });
    const b = eng.ball;
    return Math.hypot(b.vx, b.vy, b.vz);
  };
  const plainKick = kickSpeed([]);
  const deadKick = kickSpeed(['deadball']);
  check('Dead Ball makes a drawn free kick faster', deadKick > plainKick * 1.03, `plain=${plainKick.toFixed(2)} deadball=${deadKick.toFixed(2)}`);

  // 18j. Throw-ins still let the other players move (the freeze is only for free kicks and penalties).
  const throwEng = makeEngine();
  throwEng.phase = 'play';
  throwEng.restartThrowIn(0, 1);
  throwEng.updateActiveSelection(true);
  throwEng.drainEvents();
  const tStart = new Map(throwEng.players.map((q) => [q.id, { x: q.x, z: q.z }]));
  for (let i = 0; i < 30; i++) throwEng.step(1 / 60, empty);
  let tMoved = 0;
  for (const q of throwEng.players) {
    const s = tStart.get(q.id);
    if (Math.hypot(q.x - s.x, q.z - s.z) > 0.08) tMoved++;
  }
  check('a throw-in does not freeze the other players', throwEng.setPiece?.type === 'throwin' && tMoved >= 2, `setPiece=${throwEng.setPiece?.type} moved=${tMoved}`);

  // 18k. Free kicks only come from the opponent's half.
  const hOwn = runHorror(-12);
  const hOwnDeep = runHorror(-26);
  const fkGate = (() => {
    const eng = makeEngine();
    eng.phase = 'play'; eng.time = 5; eng.foulCooldown = 0; eng.rng = () => 0;
    const victim = eng.teams[0].outfield.find((q) => q.role === 'FWD');
    const def = eng.teams[1].outfield.find((q) => q.role === 'DEF');
    victim.x = 0; victim.z = -8; def.x = 0; def.z = -9.2;
    const own = eng.maybeFoul(def, victim, 'slide');
    const spOwn = eng.setPiece;
    victim.z = 8; def.z = 6.8;
    const opp = eng.maybeFoul(def, victim, 'slide');
    return { own, spOwn, opp, spOpp: eng.setPiece };
  })();
  // Goalkeeper control: you play for team 0 too, so the same own-half rule holds.
  const gkGate = (() => {
    const gkEng = new MatchEngine({
      userTeam: team('bayern'), oppTeam: team('man-utd'), minutes: 4,
      difficultyId: 'pro', difficulty: DIFFICULTIES.pro, preset: 'authentic',
      userControl: 'gk', userIsHome: true, seed: 12,
    });
    gkEng.phase = 'play'; gkEng.time = 5; gkEng.foulCooldown = 0; gkEng.rng = () => 0;
    const victim = gkEng.teams[0].outfield.find((q) => q.role === 'FWD');
    const def = gkEng.teams[1].outfield.find((q) => q.role === 'DEF');
    victim.x = 0; victim.z = -8; def.x = 0; def.z = -9.2;
    const own = gkEng.maybeFoul(def, victim, 'slide');
    const spOwn = gkEng.setPiece;
    victim.z = 8; def.z = 6.8;
    const opp = gkEng.maybeFoul(def, victim, 'slide');
    return { mode: gkEng.userControl, own, spOwn, opp, spOpp: gkEng.setPiece };
  })();
  check('AI tackles in your own half never give you a free kick',
    !hOwn.ev && !hOwn.eng.setPiece && hOwn.eng.phase === 'play'
    && !hOwnDeep.ev && !hOwnDeep.eng.setPiece && hOwnDeep.eng.phase === 'play'
    && hOwn.eng.isUserSetPiece() === false
    && fkGate.own === false && fkGate.spOwn == null && fkGate.opp === true && fkGate.spOpp?.type === 'freekick' && fkGate.spOpp.team === 0
    && gkGate.mode === 'gk' && gkGate.own === false && gkGate.spOwn == null && gkGate.opp === true && gkGate.spOpp?.type === 'freekick' && gkGate.spOpp.team === 0,
    `ownHalf=${hOwn.ev?.kind ?? 'none'}/${hOwn.eng.setPiece?.type ?? 'none'} deep=${hOwnDeep.ev?.kind ?? 'none'} gate=${fkGate.own}/${fkGate.opp}/${fkGate.spOpp?.type} gk=${gkGate.own}/${gkGate.opp}/${gkGate.spOpp?.type}/${gkGate.spOwn?.type ?? 'none'} oppHalf=${hOut.ev?.kind}/${hOut.eng.setPiece?.type} box=${hIn.ev?.kind}/${hIn.eng.setPiece?.type}`);

  // 18l. Dominant foot: stored on the pro and the look, switchable in the career.
  {
    const lookDefault = normalizeLook({});
    const lookLeft = normalizeLook({ foot: 'left' });
    const lookBad = normalizeLook({ foot: 'bogus' });
    check('dominant foot is normalized and defaults to right',
      normalizeFoot('Left') === 'left' && normalizeFoot('RIGHT') === 'right' && normalizeFoot(undefined) === 'right'
      && normalizeFoot('') === 'right' && lookDefault.foot === 'right' && lookLeft.foot === 'left' && lookBad.foot === 'right'
      && FOOT_LABELS.right === 'Right' && FOOT_LABELS.left === 'Left',
      `left=${normalizeFoot('Left')} default=${lookDefault.foot} bad=${lookBad.foot}`);
    const leftPro = buildProPlayer({ name: 'Luca Sinistro', position: 'CM', originId: 'dockyard', styleId: 'press', seedText: 'foot-test', foot: 'left' });
    const rightPro = buildProPlayer({ name: 'Luca Destro', position: 'CM', originId: 'dockyard', styleId: 'press', seedText: 'foot-test' });
    check('a created pro keeps the chosen dominant foot', leftPro.foot === 'left' && rightPro.foot === 'right', `left=${leftPro.foot} right=${rightPro.foot}`);
    const footState = createCareerState({ name: 'Luca Sinistro', position: 'CM', originId: 'dockyard', styleId: 'press', clubId: 'bayern', seed: 7, foot: 'left' });
    const footSetup = getCareerMatchSetup(footState);
    const footEntry = footSetup.userLineup.find((q) => q.isPro);
    const flip = setProFoot(footState, 'RIGHT');
    const flip2 = setProFoot(footState, 'left');
    const footState2 = createCareerState({ name: 'Luca Destro', position: 'CM', originId: 'dockyard', styleId: 'press', clubId: 'bayern', seed: 7 });
    check('a new career starts with the chosen foot and can change it later',
      footState.pro.foot === 'left' && footEntry?.foot === 'left' && flip.ok === true && flip2.ok === true
      && flip2.msg === 'Dominant foot: Left foot.' && footState.pro.foot === 'left'
      && footState2.pro.foot === 'right' && setProFoot(footState2, 'left').ok === true && footState2.pro.foot === 'left',
      `pro=${footState.pro.foot} lineup=${footEntry?.foot} flip1=${flip.msg} flip2=${flip2.msg} default=${footState2.pro.foot === 'left' ? 'switchable' : 'right'}`);
  }

  // 18m. Shot types from the drawn line and the dominant foot.
  {
    const cls = classifyFreeKickShot;
    check('free kick shot type follows the dominant foot and the drawn bend',
      cls({ foot: 'right', bend: 3 }) === 'outside' && cls({ foot: 'right', bend: -3 }) === 'inside'
      && cls({ foot: 'left', bend: 3 }) === 'inside' && cls({ foot: 'left', bend: -3 }) === 'outside'
      && cls({ foot: 'right', bend: 0.1 }) === 'normal' && cls({ foot: 'left', bend: 0 }) === 'normal'
      && cls({ foot: 'right', bend: 3, sCurve: true }) === 'knuckle' && cls({ foot: 'left', bend: -3, sCurve: true }) === 'knuckle'
      && cls({ foot: 'right', bend: 3, sCurve: true, overBar: true }) === 'knuckleDip'
      && cls({ foot: 'left', bend: 0, sCurve: true, targetY: FIELD.goalH + 0.8 }) === 'knuckleDip'
      && FREEKICK_SHOT_LABELS.normal === 'Normal shot' && FREEKICK_SHOT_LABELS.inside === 'Inside of the foot'
      && FREEKICK_SHOT_LABELS.outside === 'Outside of the foot' && FREEKICK_SHOT_LABELS.knuckle === 'Knuckleball'
      && FREEKICK_SHOT_LABELS.knuckleDip === 'Knuckleball dip',
      `r+3=${cls({ foot: 'right', bend: 3 })} r-3=${cls({ foot: 'right', bend: -3 })} l+3=${cls({ foot: 'left', bend: 3 })} l-3=${cls({ foot: 'left', bend: -3 })}`);

    const fkAt = (foot, x, z) => {
      const eng = makeEngine();
      eng.phase = 'play';
      const taker = eng.activePlayer();
      taker.foot = foot; taker.x = x; taker.z = z;
      const fouler = eng.teams[1].outfield.find((q) => q.role === 'DEF');
      fouler.x = x; fouler.z = z - 1.4;
      eng.teams[1].outfield.forEach((q) => { if (q !== fouler) { q.x = -6; q.z = -12; } });
      eng.rng = () => 0.5;
      eng.commitFoul(fouler, taker, 'slide');
      eng.drainEvents();
      return eng;
    };
    const prevEnd = (prev) => prev.points[prev.points.length - 1];

    // Foot on the set piece, and inside/outside/normal from the bend for each foot.
    const eRight = fkAt('right', 0, 14);
    const infoR = eRight.getSetPieceInfo();
    const pOut = eRight.previewUserSetPiece({ targetX: 2.4, targetY: 1.4, bend: 3, power: 0.9 });
    const pIn = eRight.previewUserSetPiece({ targetX: 1.6, targetY: 1.4, bend: -3, power: 0.9 });
    const pNorm = eRight.previewUserSetPiece({ targetX: 2.0, targetY: 1.4, bend: 0, power: 0.9 });
    const eLeft = fkAt('left', 0, 14);
    const infoL = eLeft.getSetPieceInfo();
    const pLOut = eLeft.previewUserSetPiece({ targetX: 1.6, targetY: 1.4, bend: -3, power: 0.9 });
    const pLIn = eLeft.previewUserSetPiece({ targetX: 2.4, targetY: 1.4, bend: 3, power: 0.9 });
    check('the taker foot sets right-foot inside/outside shots and left-foot mirrors them',
      infoR?.type === 'freekick' && infoR.foot === 'right' && infoL?.foot === 'left'
      && pOut.shotType === 'outside' && pOut.foot === 'right' && pIn.shotType === 'inside' && pNorm.shotType === 'normal'
      && pLOut.shotType === 'outside' && pLOut.foot === 'left' && pLIn.shotType === 'inside'
      && Math.abs(prevEnd(pOut).x - 2.4) < 0.05 && Math.abs(prevEnd(pIn).x - 1.6) < 0.05 && Math.abs(prevEnd(pNorm).x - 2.0) < 0.05,
      `right foot: +3=${pOut.shotType} -3=${pIn.shotType} 0=${pNorm.shotType}; left foot: -3=${pLOut.shotType} +3=${pLIn.shotType}; foot=${infoR?.foot}/${infoL?.foot}`);

    // Inside vs outside swing opposite ways around a central wall.
    const curlRun = (eng, aim) => {
      eng.previewUserSetPiece(aim);
      eng.rng = () => 0.5;
      eng.strikeUserSetPiece(aim);
      const shotEv = eng.drainEvents().find((e) => e.type === 'shot');
      const b = eng.ball;
      const launch = { vx: b.vx, curve: b.curve, curveLate: b.curveLate, dip: b.dip, knuckle: b.knuckle };
      const evs = [];
      for (let i = 0; i < 400; i++) {
        eng.step(1 / 60, empty);
        evs.push(...eng.drainEvents());
        if (eng.phase !== 'play') break;
      }
      return { shotEv, launch, evs };
    };
    const insideRun = curlRun(eRight, { targetX: 1.6, targetY: 1.4, bend: -3, power: 0.9 });
    const outsideRun = curlRun(fkAt('right', 0, 14), { targetX: 2.4, targetY: 1.4, bend: 3, power: 0.9 });
    // A right-footed taker bends his inside shot (line drawn right, bend -3)
    // toward +x and his outside shot (line drawn left, bend +3) toward -x.
    check('inside and outside of the foot curl opposite ways and report their kick type',
      insideRun.shotEv?.kickType === 'inside' && insideRun.launch.curve > 1 && insideRun.launch.curveLate === 0
      && outsideRun.shotEv?.kickType === 'outside' && outsideRun.launch.curve < -1 && outsideRun.launch.curveLate === 0
      && insideRun.launch.knuckle === false && outsideRun.launch.knuckle === false,
      `inside(curve=${insideRun.launch.curve.toFixed(1)}, late=${insideRun.launch.curveLate}, dip=${insideRun.launch.dip}); outside(curve=${outsideRun.launch.curve.toFixed(1)}, late=${outsideRun.launch.curveLate}, dip=${outsideRun.launch.dip}); kick=${insideRun.shotEv?.kickType}/${outsideRun.shotEv?.kickType}`);

    // S-shaped line: knuckleball, swings left then right around the wall.
    const kEng = fkAt('right', 0, 14);
    const kAim = { targetX: 2.2, targetY: 1.5, bendEarly: 3.0, bendLate: -3.0, sCurve: true, power: 0.9 };
    const kPrev = kEng.previewUserSetPiece(kAim);
    const kBx = kEng.ball.x; const kBz = kEng.ball.z;
    const kDx = kAim.targetX - kBx; const kDz = FIELD.halfL - kBz; const kD = Math.hypot(kDx, kDz);
    const kUx = kDx / kD; const kUz = kDz / kD;
    const perps = kPrev.points.map((pt) => {
      const rx = pt.x - kBx; const rz = pt.z - kBz;
      return { t: (rx * kUx + rz * kUz) / kD, perp: rx * kUz - rz * kUx };
    });
    const earlyPerp = Math.max(...perps.filter((q) => q.t > 0.1 && q.t < 0.45).map((q) => q.perp));
    const latePerp = Math.min(...perps.filter((q) => q.t > 0.6 && q.t < 0.95).map((q) => q.perp));
    kEng.rng = () => 0.5;
    const kStruck = kEng.strikeUserSetPiece(kAim);
    const kEv = kEng.drainEvents().find((e) => e.type === 'shot');
    const kb = kEng.ball;
    const kEvs = [];
    for (let i = 0; i < 400; i++) {
      kEng.step(1 / 60, empty);
      kEvs.push(...kEng.drainEvents());
      if (kEng.phase !== 'play') break;
    }
    check('an S-shaped line is a knuckleball: it swings both ways around the wall and scores',
      kPrev.shotType === 'knuckle' && kStruck === true && kEv?.kickType === 'knuckle' && kb.knuckle === true
      && kb.curve * kb.curveLate < 0 && Math.abs(kb.curve) > 10 && Math.abs(kb.curveLate) > 10
      && kPrev.wallHit === false && earlyPerp > 0.8 && latePerp < -0.8
      && Math.abs(prevEnd(kPrev).x - 2.2) < 0.05 && Math.abs(prevEnd(kPrev).y - 1.5) < 0.08
      && kEvs.some((e) => e.type === 'goal' && e.setPiece === 'freekick'),
      `early=${earlyPerp.toFixed(2)} late=${latePerp.toFixed(2)} wallHit=${kPrev.wallHit} curve=${kb.curve.toFixed(0)} late=${kb.curveLate.toFixed(0)} end=(${prevEnd(kPrev).x.toFixed(2)},${prevEnd(kPrev).y.toFixed(2)}) evs=${kEvs.map((e) => e.type).join(',')}`);

    // Knuckleball dip: S-shaped line that goes over the bar and drops in.
    const dEng = fkAt('right', 0, 14);
    const dAim = { targetX: -2.4, targetY: 1.6, bendEarly: -3.0, bendLate: 3.0, sCurve: true, overBar: true, power: 0.9 };
    const dPrev = dEng.previewUserSetPiece(dAim);
    const dEnd = prevEnd(dPrev);
    const dHigh = fkAt('left', 0, 16);
    const dPrevHigh = dHigh.previewUserSetPiece({ targetX: 3.0, targetY: FIELD.goalH + 1.3, bendEarly: -3.0, bendLate: 3.0, sCurve: true, power: 0.9 });
    const dHighEnd = prevEnd(dPrevHigh);
    dEng.rng = () => 0.5;
    const dStruck = dEng.strikeUserSetPiece(dAim);
    const dEv = dEng.drainEvents().find((e) => e.type === 'shot');
    const db = dEng.ball;
    const dEvs = [];
    for (let i = 0; i < 400; i++) {
      dEng.step(1 / 60, empty);
      dEvs.push(...dEng.drainEvents());
      if (dEng.phase !== 'play') break;
    }
    check('drawing over the bar and back down with an S-line is a knuckleball dip',
      dPrev.shotType === 'knuckleDip' && dPrevHigh.shotType === 'knuckleDip'
      && dPrev.apex >= FIELD.goalH + 0.4 && dEnd.y <= FIELD.goalH - 0.2 && Math.abs(dEnd.x + 2.4) < 0.06
      && dPrevHigh.apex >= FIELD.goalH + 0.35 && dHighEnd.y <= FIELD.goalH - 0.2 && Math.abs(dHighEnd.x - 3.0) < 0.08
      && dStruck === true && dEv?.kickType === 'knuckleDip' && db.knuckle === true && db.dip > 0 && db.curve * db.curveLate < 0
      && dEvs.some((e) => e.type === 'goal' && e.setPiece === 'freekick'),
      `overBar: type=${dPrev.shotType} apex=${dPrev.apex.toFixed(2)} end=(${dEnd.x.toFixed(2)},${dEnd.y.toFixed(2)}) dip=${db.dip}; aboveBarAim: type=${dPrevHigh.shotType} apex=${dPrevHigh.apex.toFixed(2)} end=(${dHighEnd.x.toFixed(2)},${dHighEnd.y.toFixed(2)}) evs=${dEvs.map((e) => e.type).join(',')}`);

    // Penalties ignore the drawn bend and the foot: always a normal shot.
    const pEng = fkAt('left', 0, 28.2);
    const pAim = { targetX: 2.6, targetY: 1.2, bend: 4, bendEarly: 3, bendLate: -3, sCurve: true, overBar: true, power: 0.9 };
    const pInfo = pEng.getSetPieceInfo();
    const pPrev = pEng.previewUserSetPiece(pAim);
    const pEnd = prevEnd(pPrev);
    const pStruck = pEng.strikeUserSetPiece(pAim);
    const pEv = pEng.drainEvents().find((e) => e.type === 'shot');
    const pb = pEng.ball;
    const pEvs = [];
    for (let i = 0; i < 300; i++) {
      pEng.step(1 / 60, empty);
      pEvs.push(...pEng.drainEvents());
      if (pEng.phase !== 'play') break;
    }
    check('a penalty ignores foot and S-curve: always a normal shot at the drawn target',
      pInfo?.type === 'penalty' && pPrev.shotType === 'normal' && pStruck === true && pEv?.setPiece === 'penalty' && pEv?.kickType === 'normal'
      && pb.curve === 0 && pb.curveLate === 0 && pb.dip === 0 && pb.knuckle === false
      && Math.abs(pEnd.x - 2.6) < 0.15 && Math.abs(pEnd.y - 1.2) < 0.15
      && pEvs.some((e) => e.type === 'goal' && e.setPiece === 'penalty'),
      `type=${pInfo?.type} shot=${pPrev.shotType}/${pEv?.kickType} curve=${pb.curve} late=${pb.curveLate} dip=${pb.dip} end=(${pEnd.x.toFixed(2)},${pEnd.y.toFixed(2)}) evs=${pEvs.map((e) => e.type).join(',')}`);
  }
}

console.log(failed ? `FAILED ${failed}` : 'ALL FEATURE CHECKS PASSED');
process.exit(failed ? 1 : 0);
