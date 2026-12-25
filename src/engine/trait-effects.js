// Pure effect helpers for your player's Personality and PlayStyles.
// Every function returns a multiplier or bonus and 1 / 0 when the player has
// none of the relevant PlayStyles, so other players are never changed. The
// live match engine calls these; the headless checks test them directly.

export function hasPS(p, id) {
  return !!p?.playstyles?.includes(id);
}

function cap(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Multiplier on shot error (lower is more accurate). */
export function shotErrorMul(p, c = {}) {
  let m = 1;
  const t = c.shotType || 'normal';
  if (c.setPiece && hasPS(p, 'deadball')) m *= 0.70;
  if (t === 'curve') {
    if (hasPS(p, 'finesse')) m *= 0.72;
    if (hasPS(p, 'trivela')) m *= 0.86;
  }
  if (t === 'power') {
    if (hasPS(p, 'power')) m *= 0.78;
    if (hasPS(p, 'lowdriven')) m *= 0.86;
  }
  if (t === 'normal' && hasPS(p, 'lowdriven')) m *= 0.86;
  if (t === 'chip' && hasPS(p, 'chip')) m *= 0.72;
  if ((c.dGoal ?? 0) >= 16 && hasPS(p, 'gamechanger')) m *= 0.76;
  if ((c.pressure ?? 0) >= 1) {
    if (hasPS(p, 'acrobatic')) m *= 0.82;
    if (hasPS(p, 'pressproven')) m *= 0.80;
  }
  if ((c.sinceReceive ?? 99) <= 0.9 && hasPS(p, 'firsttime')) m *= 0.68;
  if (p?.personality === 'maverick') m *= 0.94;
  return m;
}

export function shotSpeedMul(p, c = {}) {
  const t = c.shotType || 'normal';
  let m = 1;
  if (hasPS(p, 'gamechanger') && (c.dGoal ?? 0) >= 16) m *= 1.07;
  if (hasPS(p, 'power') && t === 'power') m *= 1.06;
  if (hasPS(p, 'lowdriven') && (t === 'normal' || t === 'power')) m *= 1.05;
  if (hasPS(p, 'trivela') && t === 'curve') m *= 1.05;
  if (c.setPiece && hasPS(p, 'deadball')) m *= 1.05;
  if (p?.personality === 'maverick') m *= 1.04;
  return m;
}

export function shotBendMul(p) {
  let m = 1;
  if (hasPS(p, 'finesse')) m *= 1.16;
  if (hasPS(p, 'trivela')) m *= 1.10;
  if (p?.personality === 'maverick') m *= 1.06;
  return m;
}

/** Low Driven Shot flattens normal and power shots. */
export function lowDrivenActive(p, shotType) {
  return hasPS(p, 'lowdriven') && (shotType === 'normal' || shotType === 'power');
}

// ---------------------------------------------------------------------------
// Passing
// ---------------------------------------------------------------------------

export function passErrorMul(p, c = {}) {
  let m = 1;
  if (c.through && hasPS(p, 'incisive')) m *= 0.65;
  if ((c.dist ?? 99) < 14 && !c.lofted && !c.cross && hasPS(p, 'tikitaka')) m *= 0.62;
  if (c.lofted && !c.cross && hasPS(p, 'longball')) m *= 0.66;
  if (c.cross && hasPS(p, 'whipped')) m *= 0.65;
  if ((c.pressure ?? 0) >= 1) {
    if (hasPS(p, 'inventive')) m *= 0.72;
    if (hasPS(p, 'pressproven')) m *= 0.80;
  }
  if (p?.personality === 'heartbeat') m *= 0.88;
  return m;
}

export function passSpeedMul(p, c = {}) {
  let m = 1;
  const ground = !c.lofted && !c.cross && !c.through;
  if (ground && hasPS(p, 'pinged')) m *= 1.12;
  if (c.through && hasPS(p, 'incisive')) m *= 1.05;
  if (c.lofted && !c.cross && hasPS(p, 'longball')) m *= 1.06;
  if (c.cross && hasPS(p, 'whipped')) m *= 1.06;
  if (c.throwin && hasPS(p, 'longthrow')) m *= 1.15;
  if (p?.personality === 'heartbeat') m *= 1.03;
  return m;
}

/** Throw-in taker preference: a Long Throw player takes his team's throw-ins. */
export function wantsThrowIn(p) {
  return hasPS(p, 'longthrow');
}

// ---------------------------------------------------------------------------
// Defending, physical, ball control
// ---------------------------------------------------------------------------

/** Extra steal chance for a tackle kind: 'lunge' (standing), 'slide', 'tackle' (auto). */
export function tackleChanceBonus(p, kind) {
  let b = 0;
  if ((kind === 'lunge' || kind === 'tackle') && hasPS(p, 'anticipate')) b += 0.10;
  if (kind === 'slide' && hasPS(p, 'slidetackle')) b += 0.12;
  if (hasPS(p, 'bruiser')) b += 0.08;
  if (hasPS(p, 'enforcer')) b += 0.04;
  return b;
}

/** Multiplier on how often this player gives away a foul. */
export function foulChanceMul(p, kind) {
  let m = 1;
  if (kind === 'slide' && hasPS(p, 'slidetackle')) m *= 0.6;
  if (hasPS(p, 'enforcer')) m *= 0.85;
  return m;
}

/** Multiplier on an opponent's chance to tackle this carrier. */
export function stealResistMul(p, pressure = 0) {
  let m = 1;
  if (hasPS(p, 'technical')) m *= 0.92;
  if (hasPS(p, 'trickster')) m *= 0.92;
  if (hasPS(p, 'strength')) m *= 0.88;
  if (hasPS(p, 'flair')) m *= 0.94;
  if (pressure >= 1 && hasPS(p, 'pressproven')) m *= 0.86;
  return m;
}

/** Movement speed multiplier (only changes numbers when the player has PlayStyles). */
export function moveSpeedMul(p, { hasBall = false, sprinting = false } = {}) {
  let m = 1;
  if (hasPS(p, 'quickstep')) m *= 1.04;
  if (hasPS(p, 'rapid') && hasBall) m *= 1.06;
  if (hasPS(p, 'technical') && hasBall) m *= 1.03;
  if (hasPS(p, 'flair') && hasBall) m *= 1.03;
  if (hasPS(p, 'trickster') && hasBall) m *= 1.03;
  if (hasPS(p, 'jockey') && !hasBall) m *= 1.05;
  if (p?.personality === 'virtuoso' && sprinting) m *= 1.04;
  return m;
}

/** Multiplier on stamina drain while sprinting. */
export function staminaDrainMul(p) {
  let m = 1;
  if (hasPS(p, 'relentless')) m *= 0.7;
  if (p?.personality === 'virtuoso') m *= 0.72;
  return m;
}

export function interceptRadiusBonus(p) {
  return hasPS(p, 'intercept') ? 0.45 : 0;
}

/** Extra reach to control a pass or a high ball. */
export function receiveReachBonus(p, { high = false, pass = false } = {}) {
  let b = 0;
  if (pass && hasPS(p, 'firsttouch')) b += 0.28;
  if (high) {
    if (hasPS(p, 'aerialfortress')) b += 0.5;
    if (hasPS(p, 'header')) b += 0.45;
  }
  return b;
}

/** Extra seconds of protected control after taking a pass. */
export function controlHoldBonus(p) {
  return hasPS(p, 'firsttouch') ? 0.15 : 0;
}

/** Probability that this defender blocks a shot that passes close to him. */
export function blockChance(p) {
  return hasPS(p, 'block') ? 0.55 : 0;
}

// ---------------------------------------------------------------------------
// Goalkeeping (only your player, when he keeps goal)
// ---------------------------------------------------------------------------

export function gkReachBonus(gk) {
  return hasPS(gk, 'farreach') ? 0.38 : 0;
}

export function gkStandingBonus(gk) {
  return hasPS(gk, 'footwork') ? 0.10 : 0;
}

export function gkDiveReachBonus(gk) {
  return (hasPS(gk, 'footwork') ? 0.18 : 0) + (hasPS(gk, 'rushout') ? 0.10 : 0);
}

export function gkDiveSpeedMul(gk) {
  let m = 1;
  if (hasPS(gk, 'rushout')) m *= 1.08;
  if (hasPS(gk, 'footwork')) m *= 1.06;
  return m;
}

export function gkMoveMul(gk) {
  let m = 1;
  if (hasPS(gk, 'footwork')) m *= 1.12;
  if (hasPS(gk, 'rushout')) m *= 1.05;
  return m;
}

export function gkPickupRadiusBonus(gk) {
  return hasPS(gk, 'crossclaimer') ? 0.6 : 0;
}

export function gkSaveChanceBonus(gk, { speed = 0, shotRange = 99 } = {}) {
  let b = 0;
  if (speed > 24 && hasPS(gk, 'deflector')) b += 0.06;
  if (shotRange < 11 && hasPS(gk, 'reflexes')) b += 0.08;
  return b;
}

/** Multiplier on how long the keeper holds the ball before distributing. */
export function gkHoldTimeMul(gk) {
  return hasPS(gk, 'farthrow') ? 0.55 : 1;
}

export function gkPassSpeedMul(gk) {
  return hasPS(gk, 'farthrow') ? 1.08 : 1;
}

// ---------------------------------------------------------------------------
// Personality helpers
// ---------------------------------------------------------------------------

export function goalRatingWeight(p) {
  return p?.personality === 'maverick' ? 1.25 : 1.05;
}

export function assistRatingWeight(p) {
  return p?.personality === 'heartbeat' ? 0.95 : 0.65;
}

export { cap };
