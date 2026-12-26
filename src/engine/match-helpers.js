// Shared constants and geometry helpers for the live match engine.
// Coordinates: x = width (-halfW..halfW), z = length (-halfL..halfL), y = up.
// Team 0 always attacks +z; team 1 always attacks -z.

import { PERSONALITIES } from '../data/traits.js';
import { deriveGkAttrs, deriveFreeKick, normalizeFoot, GK_ATTRIBUTE_KEYS } from '../data/players.js';

export const FIELD = {
  halfW: 22,
  halfL: 32,
  goalHalfW: 3.7,
  goalH: 2.5,
  goalDepth: 1.9,
  boxHalfW: 11.5,
  boxDepth: 10,
  sixHalfW: 6.5,
  sixDepth: 4,
  circleR: 6.0,
  ballR: 0.42,
  postR: 0.12,
};

export const BASE_X = {
  GK: [0],
  DEF: [-6.6, 6.6],
  MID: [-5.4, 6.9],
  FWD: [-3.6, 7.4],
};

export const ROLE_KEYS = ['GK', 'DEF', 'MID', 'FWD'];

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist2(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

export function norm2(x, z) {
  const l = Math.hypot(x, z);
  if (l < 1e-6) return { x: 0, z: 1, len: 0 };
  return { x: x / l, z: z / l, len: l };
}

export function baseSpeed(p) {
  return 3.7 + (p.attrs.pace ?? 60) * 0.022;
}

export function staminaFactor(p) {
  return 0.82 + 0.18 * clamp(p.stamina / 100, 0, 1);
}

export const GK_ATTR_KEYS = GK_ATTRIBUTE_KEYS;

/** Derive a goalkeeper attribute from the six base attributes when it is missing. */
function deriveGkAttr(p, key) {
  const a = p?.attrs ?? {};
  return deriveGkAttrs({
    defending: a.defending ?? 70,
    physical: a.physical ?? 65,
    passing: a.passing ?? 65,
    pace: a.pace ?? 65,
  })[key] ?? 70;
}

/** Goalkeeper attribute (gkDiving, gkHandling, gkReflexes, gkKicking, gkPositioning). */
export function gkAttr(p, key) {
  const v = p?.attrs?.[key];
  if (Number.isFinite(v)) return v;
  return deriveGkAttr(p, key);
}

/** Free kick accuracy (midfielder set-piece attribute, derived when missing). */
export function freeKickAttr(p) {
  const v = p?.attrs?.freeKick;
  return Number.isFinite(v) ? v : deriveFreeKick(p?.attrs ?? {});
}

/** Names of the free kick shot types made by the drawn line. */
export const FREEKICK_SHOT_LABELS = {
  normal: 'Normal shot',
  inside: 'Inside of the foot',
  outside: 'Outside of the foot',
  knuckle: 'Knuckleball',
  knuckleDip: 'Knuckleball dip',
};

/**
 * Free kick shot type from the drawn line. `bend` is the sideways bow in
 * metres, positive toward the taker's left when he faces the goal (team 0
 * attacks +z, so positive = world +x). `bendEarly` and `bendLate` split the
 * bow into the first and second half of the flight for an S-shaped line.
 * `overBar` is true when the drag went above the crossbar height.
 */
export function classifyFreeKickShot({ foot = 'right', bend = 0, sCurve = false, overBar = false, targetY = 1 } = {}) {
  const f = normalizeFoot(foot);
  if (sCurve) {
    // An S-shaped line that goes over the bar and dips is a knuckleball dip.
    return (overBar || targetY > FIELD.goalH) ? 'knuckleDip' : 'knuckle';
  }
  if (Math.abs(bend) < 0.35) return 'normal';
  // A right-footed player: left = outside of the foot, right = inside. A
  // left-footed player is the mirror image.
  const left = bend > 0;
  if (f === 'right') return left ? 'outside' : 'inside';
  return left ? 'inside' : 'outside';
}

/** True when a ball path segment from a to b hits a wall defender. */
export function wallBlocksPath(px, pz, ax, ay, az, bx, by, bz) {
  const { d, t } = pointSegment(px, pz, ax, az, bx, bz);
  if (d > 0.62) return false;
  const y = ay + (by - ay) * t;
  // Jumping reach of a wall defender.
  return y >= 0 && y <= 2.3;
}

/** How well a keeper reads danger (0.3..1); better positioning and reflexes read more. */
export function keeperSkill(gk) {
  const a = gk?.attrs ?? {};
  if (Number.isFinite(a.gkPositioning) || Number.isFinite(a.gkReflexes)) {
    const avg = (gkAttr(gk, 'gkPositioning') + gkAttr(gk, 'gkReflexes')) / 2;
    return clamp((avg - 52) / 36, 0.3, 1);
  }
  return clamp(((a.defending ?? 70) - 58) / 32, 0.3, 1);
}

/** Closest distance from a point to a segment, plus the segment parameter t. */
export function pointSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const l2 = abx * abx + abz * abz;
  let t = l2 > 1e-6 ? ((px - ax) * abx + (pz - az) * abz) / l2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return { d: Math.hypot(px - cx, pz - cz), t };
}

/** Passing lane analysis: risk from defenders in the lane, openness of target. */
export function laneStats(fromX, fromZ, toX, toZ, opponents) {
  let risk = 0;
  let open = 12;
  for (const o of opponents) {
    const dGoal = Math.hypot(o.x - toX, o.z - toZ);
    if (dGoal < open) open = dGoal;
    const { d, t } = pointSegment(o.x, o.z, fromX, fromZ, toX, toZ);
    if (t > 0.08 && t < 0.97 && d < 2.25) {
      risk += (1 - d / 2.25) * (1.25 - Math.abs(t - 0.52));
    }
  }
  return { risk, open };
}

export function normalizeInput(raw = {}) {
  let mx = Number(raw.mx ?? 0);
  let mz = Number(raw.mz ?? 0);
  if (!Number.isFinite(mx)) mx = 0;
  if (!Number.isFinite(mz)) mz = 0;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  return {
    mx, mz,
    sprint: !!raw.sprint,
    pass: !!raw.pass,
    shootHeld: !!raw.shootHeld,
    shootDown: !!raw.shootDown,
    shootUp: !!raw.shootUp,
    switchPlayer: !!raw.switchPlayer,
    through: !!raw.through,
    shotType: raw.shotType || 'normal',
    // Goalkeeper mode: right stick / arrow keys set the dive direction.
    // x = stick right, y = stick up (screen space); wx/wz = the same in world axes.
    dive: {
      x: Number(raw.dive?.x ?? 0) || 0,
      y: Number(raw.dive?.y ?? 0) || 0,
      wx: Number(raw.dive?.wx ?? 0) || 0,
      wz: Number(raw.dive?.wz ?? 0) || 0,
      mag: Number(raw.dive?.mag ?? 0) || 0,
    },
  };
}

/** True for the one character that is "your player" in this match. */
export function isUserChar(p) {
  return !!p?.userChar;
}

const LIVE_ATTR_BASE = 78;
const LIVE_ATTR_SPREAD = 0.62;

export function makeRuntimePlayer(src, team, teamIndex, attackDir, slot) {
  // Live matches compress attribute gaps around the league average so that
  // squad-quality differences stay visible without turning games into blowouts.
  const attrs = {};
  for (const [key, value] of Object.entries(src.attrs)) {
    attrs[key] = Math.round(clamp(LIVE_ATTR_BASE + ((value ?? LIVE_ATTR_BASE) - LIVE_ATTR_BASE) * LIVE_ATTR_SPREAD, 25, 97));
  }
  // Goalkeeper attributes always exist at runtime, even for players from
  // older squads that only carry the six base attributes.
  for (const key of GK_ATTR_KEYS) {
    const raw = Number.isFinite(src.attrs?.[key]) ? src.attrs[key] : deriveGkAttr(src, key);
    attrs[key] = Math.round(clamp(LIVE_ATTR_BASE + (raw - LIVE_ATTR_BASE) * LIVE_ATTR_SPREAD, 25, 97));
  }
  // Free kick accuracy always exists at runtime too (stored value or derived).
  {
    const raw = Number.isFinite(src.attrs?.freeKick) ? src.attrs.freeKick : deriveFreeKick(src.attrs ?? {});
    attrs.freeKick = Math.round(clamp(LIVE_ATTR_BASE + (raw - LIVE_ATTR_BASE) * LIVE_ATTR_SPREAD, 25, 97));
  }
  let staminaMax = 100 + Math.round(src.staminaBonus ?? 0);
  const isGK = src.role === 'GK';
  // Personality bonuses apply to your one character after the league-average compression.
  const persona = PERSONALITIES[src.personality];
  if (persona?.bonuses) {
    for (const [k, v] of Object.entries(persona.bonuses)) attrs[k] = clamp((attrs[k] ?? LIVE_ATTR_BASE) + v, 25, 97);
  }
  if (persona?.staminaMax) staminaMax += persona.staminaMax;
  return {
    id: src.id,
    name: src.name,
    number: src.number,
    role: src.role,
    pos: src.pos ?? src.role,
    slot,
    team,
    teamIndex,
    attackDir,
    isGK,
    isPro: !!src.isPro,
    // Dominant foot used by drawn free kicks: 'right' or 'left'.
    foot: normalizeFoot(src.foot),
    // In modes without a career pro, the first forward of the user's team
    // wears the saved custom look ("your striker").
    userStar: teamIndex === 0 && !isGK && src.role === 'FWD' && slot === 0,
    // Goalkeeper mode: the user's keeper is your character.
    userKeeper: teamIndex === 0 && isGK && !!src.userKeeper,
    // Set by MatchCore once the whole team is known (the one character per match).
    userChar: false,
    // Your character's Personality and PlayStyles (see data/traits.js).
    playstyles: Array.isArray(src.playstyles) ? src.playstyles.slice() : [],
    personality: src.personality && PERSONALITIES[src.personality] ? src.personality : null,
    attrs,
    stamina: staminaMax,
    staminaMax,
    x: 0, z: 0, vx: 0, vz: 0,
    dirX: 0, dirZ: attackDir,
    sprinting: false,
    isActive: false,
    // action state
    lungeTimer: 0, slideTimer: 0, slideResolved: false, slideSucceeded: false,
    lungeDirX: 0, lungeDirZ: 0, slideDirX: 0, slideDirZ: 0,
    lungeResolved: false,
    stunTimer: 0, tackleCooldown: 0, kickTimer: 0, diveTimer: 0, diveDirX: 0,
    diveDirZ: 0, divePower: 0, diveUp: 0, diveCooldown: 0,
    saveTimer: 0, saveKind: null, saveDirX: 0, saveHigh: false,
    headerTimer: 0, aerialCooldown: 0,
    smotherReadyAt: 0, shotSeqSeen: null, shotReadTimer: 0,
    holdTimer: 0, decisionTimer: 0.3, controlUntil: 0, receivedAt: -10,
    outOfPosition: false, misTimer: 0, ratingTick: 0,
    // Free kick defensive wall
    inWall: false, wallX: 0, wallZ: 0,
    // Discipline
    yellow: 0, sentOff: false,
    runAmount: 0, runPhase: Math.random() * Math.PI * 2,
    celebrate: false, celebrateMode: null, celebrateTX: 0, celebrateTZ: 0, dejected: false,
    rating: 6.0,
    stats: {
      goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, passes: 0, passesCompleted: 0,
      keyPasses: 0, tackles: 0, interceptions: 0, saves: 0, blocks: 0, fouls: 0, touches: 0, misposition: 0,
      freeKickGoals: 0, penaltyGoals: 0,
    },
  };
}

export function makeTeamStats() {
  return {
    possession: 0, shots: 0, shotsOnTarget: 0, passes: 0, passesCompleted: 0,
    tackles: 0, interceptions: 0, saves: 0, corners: 0, fouls: 0, yellow: 0, red: 0,
  };
}

export function round1(v) {
  return Math.round(v * 10) / 10;
}
