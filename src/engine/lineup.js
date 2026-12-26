// Squad selection, custom career pro creation and matchday lineups.

import { getSquad, getPlayerById, computeOvr, clamp, ALL_ATTRIBUTE_KEYS, GK_ATTRIBUTE_KEYS, FREEKICK_ATTRIBUTE_KEYS, deriveGkAttrs, deriveFreeKick, normalizeFoot } from '../data/players.js';
import { CLUBS } from '../data/clubs.js';
import { PLAYSTYLES, PLAYSTYLE_LIST } from '../data/playstyles.js';
import { POSITIONS, ORIGINS } from '../data/origins.js';
import { hashSeed } from './rng.js';

export const STYLE_LEVELS = [
  { level: 1, name: 'Rookie', minXP: 0, bonus: 0 },
  { level: 2, name: 'Familiar', minXP: 90, bonus: 1 },
  { level: 3, name: 'Adept', minXP: 220, bonus: 2 },
  { level: 4, name: 'Master', minXP: 420, bonus: 3 },
];

export function getStyleLevel(xp) {
  let current = STYLE_LEVELS[0];
  for (const lvl of STYLE_LEVELS) if (xp >= lvl.minXP) current = lvl;
  return current;
}

export function nextStyleLevel(xp) {
  return STYLE_LEVELS.find((lvl) => lvl.minXP > xp) ?? null;
}

const ROLE_LABELS = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };
export { ROLE_LABELS };

const PRO_NUMBER_POOL = {
  ST: [9, 19, 18, 27, 10],
  W: [11, 7, 17, 20, 30],
  CM: [8, 10, 14, 18, 21],
  DF: [4, 5, 3, 15, 24],
  GK: [1, 13, 22, 31, 40],
};

/** Build a full attribute set. Missing goalkeeper and free kick attributes are derived from the base six. */
function fillAttrs(src = {}, boosts = {}) {
  const derived = deriveGkAttrs(src);
  const derivedFreeKick = deriveFreeKick(src);
  const out = {};
  for (const key of ALL_ATTRIBUTE_KEYS) {
    const fallback = GK_ATTRIBUTE_KEYS.includes(key) ? derived[key] : FREEKICK_ATTRIBUTE_KEYS.includes(key) ? derivedFreeKick : 50;
    const raw = Number.isFinite(src[key]) ? src[key] : fallback;
    out[key] = Math.round(clamp(raw + (boosts[key] ?? 0), 25, 99));
  }
  return out;
}

/** Raise every player in a lineup by `delta` attribute points (live Goalkeeper career only). */
export function boostLineup(players, delta = 0) {
  if (!delta || !Array.isArray(players)) return players;
  const add = Object.fromEntries(ALL_ATTRIBUTE_KEYS.map((key) => [key, delta]));
  return players.map((p) => {
    const attrs = fillAttrs(p.attrs, add);
    return { ...p, attrs, ovr: computeOvr(attrs, p.role) };
  });
}

export function pickProNumber(clubId, position) {
  const used = new Set(getSquad(clubId).map((p) => p.number));
  const pool = PRO_NUMBER_POOL[position] ?? PRO_NUMBER_POOL.CM;
  return pool.find((n) => !used.has(n)) ?? (31 + used.size);
}

/** Build the custom career player from creation choices. */
export function buildProPlayer({ name, position, originId, styleId, seedText = '', foot = 'right' }) {
  const pos = POSITIONS[position] ?? POSITIONS.CM;
  const origin = ORIGINS[originId] ?? ORIGINS.dockyard;
  const style = PLAYSTYLES[styleId] ?? PLAYSTYLES.press;
  const attrs = {};
  for (const key of ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']) {
    attrs[key] = Math.round(clamp((pos.base[key] ?? 55) + (origin.bonuses[key] ?? 0), 25, 92));
  }
  // A small affinity nudge for the chosen playstyle.
  const boosts = style.boosts ?? [];
  boosts.forEach((key, i) => {
    attrs[key] = Math.round(clamp(attrs[key] + (i === 0 ? 2 : 1), 25, 92));
  });
  // Goalkeeper attribute category. A keeper blends the position's keeper base
  // with the derived values; outfield pros get the derived values.
  const derived = deriveGkAttrs(attrs);
  for (const key of GK_ATTRIBUTE_KEYS) {
    const raw = pos.role === 'GK' && Number.isFinite(pos.gkBase?.[key]) ? (pos.gkBase[key] + derived[key]) / 2 : derived[key];
    attrs[key] = Math.round(clamp(raw, 25, 92));
  }
  // Free kick accuracy: midfielders blend the position's set-piece base with
  // the derived value; other roles get the derived value.
  const derivedFreeKick = deriveFreeKick(attrs);
  const freeKickRaw = pos.role === 'MID' && Number.isFinite(pos.freeKickBase) ? (pos.freeKickBase + derivedFreeKick) / 2 : derivedFreeKick;
  attrs.freeKick = Math.round(clamp(freeKickRaw, 25, 92));
  const ovr = computeOvr(attrs, pos.role);
  const h = hashSeed(`${name}-${position}-${originId}`);
  const potential = clamp(84 + (h % 5) + (originId === 'academy' ? 2 : 0) + (position === 'ST' || position === 'W' ? 1 : 0), 84, 94);
  return {
    name: name.trim() || 'Alex Rookie',
    position,
    role: pos.role,
    posLabel: pos.label,
    originId,
    styleId,
    age: 18,
    nation: origin.label.split(' ').slice(-1)[0] === 'backstreets' ? 'England' : '',
    number: PRO_NUMBER_POOL[position]?.[0] ?? 18,
    preferredNumber: PRO_NUMBER_POOL[position]?.[0] ?? 18,
    attrs,
    ovr,
    potential,
    // Dominant foot: right-footed by default, or the foot picked at creation.
    foot: normalizeFoot(foot),
    trait: origin.trait,
    backstory: origin.chapters[0].text,
    isPro: true,
  };
}

/** Apply temporary style-mastery bonuses to the pro's attributes for a match. */
export function getProEffectiveAttrs(pro, styleLevelBonus = 0) {
  const out = { ...deriveGkAttrs(pro.attrs), ...pro.attrs };
  if (!Number.isFinite(out.freeKick)) out.freeKick = deriveFreeKick(pro.attrs);
  if (styleLevelBonus > 0) {
    const style = PLAYSTYLES[pro.styleId] ?? PLAYSTYLES.total;
    for (const key of style.boosts ?? []) out[key] = clamp((out[key] ?? 50) + styleLevelBonus, 30, 99);
  }
  return out;
}

function cloneForMatch(p, boosts = {}) {
  const attrs = fillAttrs(p.attrs, boosts);
  const staminaBonus = Math.round(boosts.stamina ?? 0);
  return {
    id: p.id,
    name: p.name,
    number: p.number,
    role: p.role,
    attrs,
    ovr: p.isPro ? computeOvr(attrs, p.role) : p.ovr,
    isPro: !!p.isPro,
    foot: normalizeFoot(p.foot),
    staminaBonus,
    source: p,
  };
}

/**
 * Build a 7-a-side lineup: 1 GK, 2 DEF, 2 MID, 2 FWD.
 * `pro` (optional) is inserted in place of the lowest-rated starter in their role.
 * `boosts` are added to every player's attributes (training, team talk, form).
 */
export function buildLineup(squad, { pro = null, boosts = {}, proAttrs = null, proStyleBonus = 0 } = {}) {
  const out = [];
  const roleConfig = [
    { role: 'GK', count: 1 },
    { role: 'DEF', count: 2 },
    { role: 'MID', count: 2 },
    { role: 'FWD', count: 2 },
  ];

  for (const { role, count } of roleConfig) {
    const list = squad
      .filter((p) => p.role === role)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, count)
      .map((p) => ({ ...p }));

    if (pro && pro.role === role && list.length > 0) {
      // Replace the lowest-rated starter in this role, keeping the other one.
      const replaceIndex = list.length - 1;
      const proCopy = {
        id: 'pro',
        name: pro.name,
        number: pro.number,
        role,
        attrs: proAttrs ?? pro.attrs,
        ovr: pro.ovr,
        isPro: true,
        foot: normalizeFoot(pro.foot),
        source: pro,
        preferredNumber: pro.preferredNumber,
      };
      list[replaceIndex] = proCopy;
      // Re-sort so the higher-rated player takes slot 0, pro gets the other slot.
      list.sort((a, b) => {
        if (a.isPro !== b.isPro) return a.isPro ? 1 : -1;
        return b.ovr - a.ovr;
      });
    }

    list.forEach((p, index) => {
      const cloned = cloneForMatch(p, boosts);
      if (p.isPro) {
        cloned.isPro = true;
        cloned.attrs = fillAttrs(p.attrs, boosts);
        if (proStyleBonus > 0) {
          const style = PLAYSTYLES[p.source?.styleId] ?? PLAYSTYLES.total;
          for (const key of style.boosts ?? []) {
            cloned.attrs[key] = Math.round(clamp((cloned.attrs[key] ?? 50) + proStyleBonus, 30, 99));
          }
        }
        cloned.ovr = computeOvr(cloned.attrs, role);
        cloned.staminaBonus = Math.round(boosts.stamina ?? 0) + proStyleBonus;
      }
      cloned.slot = index;
      cloned.pos = p.pos || posFromRole(role, index);
      out.push(cloned);
    });
  }
  return out;
}

function posFromRole(role, slot) {
  if (role === 'GK') return 'GK';
  if (role === 'FWD' && slot === 1) return 'W';
  if (role === 'FWD') return 'ST';
  return role;
}

/** Standard AI / club lineup using a style's boosts. */
export function buildClubLineup(clubId, { styleId = null, boosts = {}, formBoost = 0 } = {}) {
  const club = CLUBS[clubId];
  const style = PLAYSTYLES[styleId ?? club.playstyle];
  const mergedBoosts = { ...boosts };
  if (formBoost) {
    for (const key of ALL_ATTRIBUTE_KEYS) {
      mergedBoosts[key] = (mergedBoosts[key] ?? 0) + formBoost;
    }
  }
  return buildLineup(getSquad(clubId), { boosts: mergedBoosts });
}

/** Lineup for the user's club in career mode, including the custom pro. */
export function buildCareerLineup(career, extraBoosts = {}) {
  const squad = getSquad(career.pro.clubId);
  const styleLvl = getStyleLevel(career.development.styleXP ?? 0);
  const proForLineup = {
    ...career.pro,
    number: career.pro.number,
    isPro: true,
  };
  return buildLineup(squad, {
    pro: proForLineup,
    boosts: extraBoosts,
    proStyleBonus: styleLvl.bonus,
  });
}

/** Find the marquee rival of a career origin (always returns base data). */
export function getRivalForCareer(originId) {
  const origin = ORIGINS[originId] ?? ORIGINS.dockyard;
  const p = getPlayerById(origin.rivalPlayerId);
  return p;
}

export { PLAYSTYLE_LIST };
