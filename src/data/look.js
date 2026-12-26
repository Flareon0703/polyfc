// Your player's look: the options behind the character customisation menu.
// One source of truth for the player model, the live match view, the save
// loader and the headless checks. All functions here are pure.

export const LOOK_SKINS = [
  { name: 'Light', color: '#F7D9BC' },
  { name: 'Fair', color: '#F2C9A0' },
  { name: 'Warm', color: '#E3AC7E' },
  { name: 'Olive', color: '#C98E63' },
  { name: 'Tan', color: '#A06F4B' },
  { name: 'Brown', color: '#8A5A3C' },
  { name: 'Deep', color: '#77503A' },
  { name: 'Espresso', color: '#5C3B29' },
];

export const LOOK_HAIRS = [
  { name: 'Black', color: '#1B1512' },
  { name: 'Dark brown', color: '#2B1D14' },
  { name: 'Brown', color: '#3A2A1B' },
  { name: 'Raven', color: '#141414' },
  { name: 'Ginger', color: '#B5652A' },
  { name: 'Blond', color: '#C9A15C' },
  { name: 'Grey', color: '#9AA3A0' },
  { name: 'Bleached', color: '#E8DFC8' },
];

export const LOOK_STYLES = [
  { id: 'short', name: 'Short' },
  { id: 'buzz', name: 'Buzz' },
  { id: 'curly', name: 'Curly' },
  { id: 'long', name: 'Long' },
  { id: 'bald', name: 'Bald' },
];

export const LOOK_BOOTS = [
  { name: 'Black', color: '#0D1110' },
  { name: 'White', color: '#F2F4EF' },
  { name: 'Lime', color: '#D7FF3F' },
  { name: 'Coral', color: '#FF6A4A' },
  { name: 'Gold', color: '#F2B335' },
  { name: 'Cyan', color: '#68D8FF' },
  { name: 'Pink', color: '#FF7DB8' },
];

export const LOOK_ACCESSORIES = [
  { id: 'none', name: 'None' },
  { id: 'headband', name: 'Headband' },
  { id: 'wristbands', name: 'Wristbands' },
  { id: 'tape', name: 'Ankle tape' },
];

export const LOOK_NUMBER_MIN = 1;
export const LOOK_NUMBER_MAX = 99;

export function defaultLook() {
  return { skin: 1, hair: 1, style: 'short', boots: 0, accessory: 'none', number: null, foot: 'right' };
}

function pickIndex(v, list, fallback) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < list.length ? n : fallback;
}

function pickId(v, list, fallback) {
  return list.some((o) => o.id === v) ? v : fallback;
}

/** Clean a saved or user-edited look. Unknown values fall back to the defaults. */
export function normalizeLook(v) {
  const d = defaultLook();
  const src = v && typeof v === 'object' ? v : {};
  let number = d.number;
  if (src.number != null && src.number !== '') {
    const n = Math.round(Number(src.number));
    if (Number.isFinite(n)) number = Math.max(LOOK_NUMBER_MIN, Math.min(LOOK_NUMBER_MAX, n));
  }
  return {
    skin: pickIndex(src.skin, LOOK_SKINS, d.skin),
    hair: pickIndex(src.hair, LOOK_HAIRS, d.hair),
    style: pickId(src.style, LOOK_STYLES, d.style),
    boots: pickIndex(src.boots, LOOK_BOOTS, d.boots),
    accessory: pickId(src.accessory, LOOK_ACCESSORIES, d.accessory),
    number,
    // Your character's dominant foot: free kicks use it to pick the shot type.
    foot: src.foot === 'left' ? 'left' : 'right',
  };
}
