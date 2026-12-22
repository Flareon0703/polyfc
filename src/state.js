// Local save handling. All progress lives in one localStorage entry.

import { NATIONS } from './data/nations.js';

export const SAVE_KEY = 'polyfc-save-v1';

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
    const wc = out.worldCup;
    if (wc && (!NATIONS[wc.nationId] || !Array.isArray(wc.fixtures) || !Array.isArray(wc.squad)
      || !wc.groups || !Array.isArray(wc.groups[wc.userGroup]) || typeof wc.ap !== 'number'
      || !wc.record || typeof wc.record.played !== 'number')) {
      out.worldCup = null;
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
