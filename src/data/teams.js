// One lookup for every team that can appear in a match: the eight league
// clubs and the 16 World Cup nations.

import { CLUBS } from './clubs.js';
import { NATIONS } from './nations.js';

export const TEAMS = { ...CLUBS, ...NATIONS };

export function getTeam(id) {
  return TEAMS[id] ?? null;
}

export function isNation(id) {
  return !!NATIONS[id];
}
