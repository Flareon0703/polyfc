// Local save handling. All progress lives in one localStorage entry.

import { NATIONS } from './data/nations.js';
import { CLUBS, CLUB_IDS, LEGACY_CLUB_MAP } from './data/clubs.js';
import { ATTRIBUTE_KEYS, GK_ATTRIBUTE_KEYS, ALL_ATTRIBUTE_KEYS, deriveGkAttrs, deriveFreeKick, computeOvr, getPlayerById, normalizeFoot } from './data/players.js';
import { WC_START_AP } from './engine/worldcup.js';
import { FAME_MAX as CAREER_FAME_MAX } from './engine/national.js';
import { normalizeCameraSettings } from './data/cameras.js';
import { normalizeLook } from './data/look.js';
import { normalizeTraits } from './data/traits.js';

export const SAVE_KEY = 'polyfc-save-v1';

const WC_GROUP_IDS = ['A', 'B', 'C', 'D'];
const WC_STAGES = ['group', 'qf', 'sf', 'final', 'done'];
const WC_ROLES = ['GK', 'DEF', 'MID', 'FWD'];
const WC_RECORD_KEYS = ['played', 'won', 'drawn', 'lost', 'gf', 'ga'];
const NAT_KINDS = ['worldcup', 'continental'];
const NAT_STAGES = ['group', 'qf', 'sf', 'final', 'done'];
const NAT_FINISHES = ['champion', 'runner-up', 'sf', 'qf', 'group'];
const NAT_RECORD_KEYS = ['played', 'won', 'drawn', 'lost', 'gf', 'ga'];
const NAT_PRO_KEYS = ['apps', 'goals', 'assists', 'motm', 'ratingSum'];

function clampNum(v, min, max, fallback) {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
}

// A saved career national tournament must be complete enough to render and
// play. Anything suspicious is dropped instead of breaking the career.
function isValidNationalTournament(t, nationId) {
  if (!t || typeof t !== 'object') return false;
  if (!NAT_KINDS.includes(t.kind) || !NAT_STAGES.includes(t.stage)) return false;
  if (t.status !== 'active' && t.status !== 'done') return false;
  if (t.nationId !== nationId || !NATIONS[t.nationId]) return false;
  if (typeof t.year !== 'number' || !Number.isFinite(t.year)) return false;
  if (typeof t.round !== 'number' || t.round < 1) return false;
  const groupIds = t.kind === 'worldcup' ? ['A', 'B', 'C', 'D'] : ['A', 'B'];
  if (!Array.isArray(t.groupIds) || t.groupIds.length !== groupIds.length || !groupIds.every((g) => t.groupIds.includes(g))) return false;
  if (!t.groups || typeof t.groups !== 'object') return false;
  for (const g of groupIds) {
    const ids = t.groups[g];
    if (!Array.isArray(ids) || ids.length !== 4 || !ids.every((id) => !!NATIONS[id])) return false;
  }
  if (!groupIds.includes(t.userGroup) || !t.groups[t.userGroup].includes(t.nationId)) return false;
  const minFixtures = t.kind === 'worldcup' ? 24 : 12;
  if (!Array.isArray(t.fixtures) || t.fixtures.length < minFixtures) return false;
  if (!t.fixtures.every((f) => f && typeof f.id === 'string' && typeof f.stage === 'string'
    && !!NATIONS[f.home] && !!NATIONS[f.away] && typeof f.played === 'boolean')) return false;
  if (!t.record || typeof t.record !== 'object') return false;
  if (!NAT_RECORD_KEYS.every((k) => typeof t.record[k] === 'number' && Number.isFinite(t.record[k]) && t.record[k] >= 0)) return false;
  if (!t.proStats || typeof t.proStats !== 'object') return false;
  if (!NAT_PRO_KEYS.every((k) => typeof t.proStats[k] === 'number' && Number.isFinite(t.proStats[k]) && t.proStats[k] >= 0)) return false;
  if (!t.scorers || typeof t.scorers !== 'object') return false;
  if (!Array.isArray(t.news)) return false;
  if (t.userFinish != null && !NAT_FINISHES.includes(t.userFinish)) return false;
  if (t.champion != null && !NATIONS[t.champion]) return false;
  return true;
}

// Repair and migrate a saved Player Career (0-100 reputation/fan love from
// older saves becomes the 0-4000 scale; national team fields get safe defaults).
function normalizeCareer(c) {
  if (!c || typeof c !== 'object') return null;
  if (!Array.isArray(c.fixtures) || !c.pro?.attrs || !c.ratings) return null;
  if (!c.fixtures.every((f) => f && CLUBS[f.home] && CLUBS[f.away])) return null;
  const r = c.ratings;
  const legacy = c.ratingsVersion !== 2;
  if (legacy) {
    // Version 1 stored reputation and fan love on a 0-100 scale.
    r.reputation = clampNum(r.reputation, 0, 100, 0) * 10;
    r.fans = clampNum(r.fans, 0, 100, 0) * 10;
    c.ratingsVersion = 2;
  }
  r.reputation = clampNum(r.reputation, 0, CAREER_FAME_MAX, 0);
  r.fans = clampNum(r.fans, 0, CAREER_FAME_MAX, 0);
  r.morale = clampNum(r.morale, 10, 100, 76);
  r.condition = clampNum(r.condition, 35, 100, 100);
  if (!NATIONS[c.nationId]) c.nationId = NATIONS[c.pro.nationId] ? c.pro.nationId : 'england';
  c.pro.nationId = c.nationId;
  c.pro.nation = NATIONS[c.nationId].name;
  if (!CLUBS[c.pro.clubId]) c.pro.clubId = 'liverpool';
  if (c.pro.previousClubId && !CLUBS[c.pro.previousClubId]) delete c.pro.previousClubId;
  // Older saves have no dominant foot: new pros start right-footed.
  c.pro.foot = normalizeFoot(c.pro.foot);
  c.ballonDors = Math.floor(clampNum(c.ballonDors, 0, 999, 0));
  if (!Array.isArray(c.ballonDorHistory)) c.ballonDorHistory = [];
  if (!Array.isArray(c.news)) c.news = [];
  if (!c.national || typeof c.national !== 'object') c.national = {};
  const nat = c.national;
  nat.caps = Math.floor(clampNum(nat.caps, 0, 99999, 0));
  nat.goals = Math.floor(clampNum(nat.goals, 0, 99999, 0));
  nat.assists = Math.floor(clampNum(nat.assists, 0, 99999, 0));
  nat.motm = Math.floor(clampNum(nat.motm, 0, 99999, 0));
  if (!Array.isArray(nat.history)) nat.history = [];
  nat.current = nat.current != null && isValidNationalTournament(nat.current, c.nationId) ? nat.current : null;
  const lc = nat.lastCallup;
  const okCallup = !!lc && typeof lc === 'object'
    && typeof lc.season === 'number' && Number.isFinite(lc.season) && lc.season >= 1
    && typeof lc.year === 'number' && Number.isFinite(lc.year) && lc.year >= 1
    && NAT_KINDS.includes(lc.kind)
    && typeof lc.name === 'string' && typeof lc.shortName === 'string'
    && typeof lc.calledUp === 'boolean';
  if (okCallup) {
    if (typeof lc.ovr !== 'number' || !Number.isFinite(lc.ovr)) lc.ovr = Math.round(clampNum(c.pro.ovr, 0, 99, 0));
  } else {
    nat.lastCallup = null;
  }
  // Older saves only have the six base attributes. Fill the Goalkeeper category
  // and keep the stored overall in line with the goalkeeper overall weights.
  const derivedGk = deriveGkAttrs(c.pro.attrs);
  for (const key of GK_ATTRIBUTE_KEYS) {
    const v = c.pro.attrs[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) c.pro.attrs[key] = derivedGk[key];
    else c.pro.attrs[key] = clampNum(v, 25, 99, derivedGk[key]);
  }
  // Older saves also lack the midfielder free kick accuracy attribute.
  const derivedFreeKick = deriveFreeKick(c.pro.attrs);
  const vFreeKick = c.pro.attrs.freeKick;
  if (typeof vFreeKick !== 'number' || !Number.isFinite(vFreeKick)) c.pro.attrs.freeKick = derivedFreeKick;
  else c.pro.attrs.freeKick = clampNum(vFreeKick, 25, 99, derivedFreeKick);
  for (const key of ALL_ATTRIBUTE_KEYS) {
    if (key === 'stamina') continue;
    c.pro.attrs[key] = clampNum(c.pro.attrs[key], 25, 99, 50);
  }
  if (c.pro.role) c.pro.ovr = Math.max(1, Math.round(computeOvr(c.pro.attrs, c.pro.role)));
  // Career title counters (free kick goals and penalty goals) are new too.
  for (const key of ['stats', 'careerTotals']) {
    const block = c[key];
    if (!block || typeof block !== 'object') continue;
    block.freeKickGoals = Math.floor(clampNum(block.freeKickGoals, 0, 99999, 0));
    block.penaltyGoals = Math.floor(clampNum(block.penaltyGoals, 0, 99999, 0));
  }
  return c;
}

// A saved World Cup must be complete enough to render and play without
// throwing. Anything suspicious is dropped instead of breaking the boot.
function isValidWorldCup(wc) {
  if (!wc || typeof wc !== 'object') return false;
  if (!NATIONS[wc.nationId]) return false;
  if (!WC_STAGES.includes(wc.stage) || (wc.status !== 'active' && wc.status !== 'done')) return false;
  if (typeof wc.ap !== 'number' || !Number.isFinite(wc.ap) || wc.ap < 0) return false;
  if (typeof wc.round !== 'number' || wc.round < 1) return false;
  const groups = wc.groups;
  if (!groups || typeof groups !== 'object') return false;
  for (const g of WC_GROUP_IDS) {
    const ids = groups[g];
    if (!Array.isArray(ids) || ids.length !== 4 || !ids.every((id) => !!NATIONS[id])) return false;
  }
  if (!WC_GROUP_IDS.includes(wc.userGroup) || !groups[wc.userGroup].includes(wc.nationId)) return false;
  if (!Array.isArray(wc.fixtures) || wc.fixtures.length < 24) return false;
  if (!wc.fixtures.every((f) => f && typeof f.id === 'string' && typeof f.stage === 'string'
    && !!NATIONS[f.home] && !!NATIONS[f.away] && typeof f.played === 'boolean')) return false;
  if (!Array.isArray(wc.squad) || wc.squad.length < 7 || wc.squad.length > 14) return false;
  // Only real national-squad players belong in a saved World Cup. Older saves
  // with fictional squad players are dropped instead of mixed with real ones.
  const squadPrefix = `nat-${wc.nationId}-`;
  const playerIds = new Set();
  for (const p of wc.squad) {
    if (!p || typeof p.id !== 'string' || !p.id.startsWith(squadPrefix) || playerIds.has(p.id) || typeof p.name !== 'string') return false;
    playerIds.add(p.id);
    if (!WC_ROLES.includes(p.role) || typeof p.ovr !== 'number' || !Number.isFinite(p.ovr)) return false;
    if (!p.attrs || typeof p.attrs !== 'object') return false;
    if (!ATTRIBUTE_KEYS.every((k) => typeof p.attrs[k] === 'number' && Number.isFinite(p.attrs[k]))) return false;
  }
  if (!wc.record || typeof wc.record !== 'object') return false;
  if (!WC_RECORD_KEYS.every((k) => typeof wc.record[k] === 'number' && Number.isFinite(wc.record[k]) && wc.record[k] >= 0)) return false;
  if (!Array.isArray(wc.news)) return false;
  if (wc.userFinish != null && !['champion', 'runner-up', 'sf', 'qf', 'group'].includes(wc.userFinish)) return false;
  if (wc.champion != null && !NATIONS[wc.champion]) return false;
  return true;
}

// Old saves used the fictional Poly League clubs. Rewrite club ids in the
// places that store them, so the same save keeps working.
const LEGACY_CLUB_KEYS = new Set(['clubId', 'home', 'away', 'oppId', 'previousClubId', 'championId', 'rivalClubId']);

function migrateLegacyClubIds(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return;
  if (Array.isArray(node)) {
    for (const item of node) migrateLegacyClubIds(item, depth + 1);
    return;
  }
  const mapped = typeof node.clubId === 'string' ? LEGACY_CLUB_MAP[node.clubId] : null;
  const mappedChampion = typeof node.championId === 'string' ? LEGACY_CLUB_MAP[node.championId] : null;
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (typeof value === 'string') {
      if (LEGACY_CLUB_KEYS.has(key) && LEGACY_CLUB_MAP[value]) node[key] = LEGACY_CLUB_MAP[value];
    } else if (value && typeof value === 'object') {
      migrateLegacyClubIds(value, depth + 1);
    }
  }
  if (mapped && typeof node.clubName === 'string') node.clubName = CLUBS[mapped].name;
  if (mappedChampion && typeof node.championName === 'string') node.championName = CLUBS[mappedChampion].name;
}

// Old saves can hold scorers or player form from the fictional player list.
// Drop those rows so the Golden Boot race only shows real players.
function pruneUnknownScorers(map) {
  if (!map || typeof map !== 'object') return {};
  const out = {};
  for (const [id, s] of Object.entries(map)) {
    if (id === 'pro' || getPlayerById(id)) out[id] = s;
  }
  return out;
}

function pruneUnknownPlayers(map) {
  if (!map || typeof map !== 'object') return {};
  const out = {};
  for (const [id, s] of Object.entries(map)) {
    if (getPlayerById(id)) out[id] = s;
  }
  return out;
}

export function defaultSave() {
  return {
    version: 1,
    manager: null,
    career: null,
    worldCup: null,
    settings: { sound: true, matchMinutes: 4, camera: normalizeCameraSettings() },
    look: normalizeLook(),
    // Your character's Personality and PlayStyles (one character per match).
    traits: normalizeTraits(),
    // Goalkeeper mode setup (standalone).
    gk: { clubId: 'liverpool', oppId: 'man-utd', minutes: 4, difficultyId: 'pro' },
    // Defender mode setup (standalone): the opponent is always stronger.
    def: { clubId: 'liverpool', oppId: 'man-utd', minutes: 4 },
    freeplay: {
      clubId: 'liverpool',
      oppId: 'man-utd',
      styleId: null,
      difficultyId: 'pro',
      minutes: 4,
      preset: 'competitive',
    },
    lastMode: null,
  };
}

export function loadSave() {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return base;
    migrateLegacyClubIds(data);
    const out = {
      ...base,
      ...data,
      settings: { ...base.settings, ...(data.settings ?? {}) },
      freeplay: { ...base.freeplay, ...(data.freeplay ?? {}) },
    };
    if (![2, 4, 6].includes(Number(out.settings.matchMinutes))) out.settings.matchMinutes = base.settings.matchMinutes;
    if (typeof out.settings.sound !== 'boolean') out.settings.sound = base.settings.sound;
    out.settings.camera = normalizeCameraSettings(out.settings.camera);
    out.look = normalizeLook(out.look);
    out.traits = normalizeTraits(out.traits);
    const gk = { ...base.gk, ...(data.gk && typeof data.gk === 'object' ? data.gk : {}) };
    if (!CLUBS[gk.clubId]) gk.clubId = base.gk.clubId;
    if (!CLUBS[gk.oppId] || gk.oppId === gk.clubId) gk.oppId = CLUB_IDS.find((id) => id !== gk.clubId) ?? base.gk.oppId;
    if (![2, 3, 4, 6].includes(Number(gk.minutes))) gk.minutes = base.gk.minutes;
    if (!['casual', 'pro', 'legend'].includes(gk.difficultyId)) gk.difficultyId = base.gk.difficultyId;
    out.gk = gk;
    const def = { ...base.def, ...(data.def && typeof data.def === 'object' ? data.def : {}) };
    if (!CLUBS[def.clubId]) def.clubId = base.def.clubId;
    if (!CLUBS[def.oppId] || def.oppId === def.clubId) def.oppId = CLUB_IDS.find((id) => id !== def.clubId) ?? base.def.oppId;
    if (![2, 3, 4, 6].includes(Number(def.minutes))) def.minutes = base.def.minutes;
    out.def = def;
    if (out.freeplay.styleId && typeof out.freeplay.styleId !== 'string') out.freeplay.styleId = null;
    if (![2, 3, 4, 6].includes(Number(out.freeplay.minutes))) out.freeplay.minutes = base.freeplay.minutes;
    if (!['casual', 'pro', 'legend'].includes(out.freeplay.difficultyId)) out.freeplay.difficultyId = base.freeplay.difficultyId;
    if (!['authentic', 'competitive'].includes(out.freeplay.preset)) out.freeplay.preset = base.freeplay.preset;
    if (!CLUBS[out.freeplay.clubId]) out.freeplay.clubId = base.freeplay.clubId;
    if (!CLUBS[out.freeplay.oppId] || out.freeplay.oppId === out.freeplay.clubId) {
      out.freeplay.oppId = CLUB_IDS.find((id) => id !== out.freeplay.clubId) ?? base.freeplay.oppId;
    }
    if (out.manager && (!Array.isArray(out.manager.fixtures) || !out.manager.ratings || typeof out.manager.ratings.board !== 'number'
      || !CLUBS[out.manager.clubId] || !out.manager.fixtures.every((f) => f && CLUBS[f.home] && CLUBS[f.away]))) out.manager = null;
    if (out.manager) {
      out.manager.scorers = pruneUnknownScorers(out.manager.scorers);
      out.manager.playerDyn = pruneUnknownPlayers(out.manager.playerDyn);
    }
    out.career = out.career ? normalizeCareer(out.career) : null;
    if (out.career) out.career.scorers = pruneUnknownScorers(out.career.scorers);
    if (out.worldCup) {
      if (!isValidWorldCup(out.worldCup)) {
        out.worldCup = null;
      } else {
        if (typeof out.worldCup.apEarned !== 'number' || !Number.isFinite(out.worldCup.apEarned) || out.worldCup.apEarned < 0) out.worldCup.apEarned = 0;
        if (out.worldCup.apVersion !== 2) {
          // Version 1 counted the starting AP inside apEarned.
          out.worldCup.apEarned = Math.max(0, out.worldCup.apEarned - WC_START_AP);
          out.worldCup.apVersion = 2;
        }
        if (!out.worldCup.scorers || typeof out.worldCup.scorers !== 'object') out.worldCup.scorers = {};
        if (!['casual', 'pro', 'legend'].includes(out.worldCup.difficultyId)) out.worldCup.difficultyId = 'pro';
      }
    }
    return out;
  } catch {
    return base;
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
