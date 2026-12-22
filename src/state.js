// Local save handling. All progress lives in one localStorage entry.

import { NATIONS } from './data/nations.js';
import { ATTRIBUTE_KEYS } from './data/players.js';
import { WC_START_AP } from './engine/worldcup.js';

export const SAVE_KEY = 'polyfc-save-v1';

const WC_GROUP_IDS = ['A', 'B', 'C', 'D'];
const WC_STAGES = ['group', 'qf', 'sf', 'final', 'done'];
const WC_ROLES = ['GK', 'DEF', 'MID', 'FWD'];
const WC_RECORD_KEYS = ['played', 'won', 'drawn', 'lost', 'gf', 'ga'];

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
  const playerIds = new Set();
  for (const p of wc.squad) {
    if (!p || typeof p.id !== 'string' || !p.id || playerIds.has(p.id) || typeof p.name !== 'string') return false;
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

export function defaultSave() {
  return {
    version: 1,
    manager: null,
    career: null,
    worldCup: null,
    settings: { sound: true, matchMinutes: 4 },
    freeplay: {
      clubId: 'northbridge',
      oppId: 'kingsmoor',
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
    const out = {
      ...base,
      ...data,
      settings: { ...base.settings, ...(data.settings ?? {}) },
      freeplay: { ...base.freeplay, ...(data.freeplay ?? {}) },
    };
    if (![2, 4, 6].includes(Number(out.settings.matchMinutes))) out.settings.matchMinutes = base.settings.matchMinutes;
    if (typeof out.settings.sound !== 'boolean') out.settings.sound = base.settings.sound;
    if (out.freeplay.styleId && typeof out.freeplay.styleId !== 'string') out.freeplay.styleId = null;
    if (![2, 3, 4, 6].includes(Number(out.freeplay.minutes))) out.freeplay.minutes = base.freeplay.minutes;
    if (!['casual', 'pro', 'legend'].includes(out.freeplay.difficultyId)) out.freeplay.difficultyId = base.freeplay.difficultyId;
    if (!['authentic', 'competitive'].includes(out.freeplay.preset)) out.freeplay.preset = base.freeplay.preset;
    if (out.manager && (!Array.isArray(out.manager.fixtures) || !out.manager.ratings || typeof out.manager.ratings.board !== 'number')) out.manager = null;
    if (out.career && (!Array.isArray(out.career.fixtures) || !out.career.pro?.attrs || !out.career.ratings)) out.career = null;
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
