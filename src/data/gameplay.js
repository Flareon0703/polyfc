// FC-style gameplay presets. Authentic favours position-first AI and manual
// defending (used in Manager and Player Career). Competitive is faster and
// more direct for freeplay matches. Tuned to mirror the two FC 26 play styles.

export const TIMED_ZONE = { min: 0.68, max: 0.88 };

export const GAMEPLAY_PRESETS = {
  authentic: {
    id: 'authentic',
    name: 'Authentic',
    tagline: 'True-to-football',
    desc: 'Position-first AI, fewer automatic tackles and realistic keeper rebounds. Manager and Player Career always use this preset.',
    passSpeed: 0.96,
    aiAutoTackle: 0.68,
    aiPress: 0.96,
    aiIntercept: 0.96,
    manualTackle: 0.05,
    keeperCatch: 0.88,
    shotError: 1.0,
  },
  competitive: {
    id: 'competitive',
    name: 'Competitive',
    tagline: 'Fast and direct',
    desc: 'Faster passing, sharper keeper rebounds and direct control. Pick this for a quick head-to-head freeplay match.',
    passSpeed: 1.08,
    aiAutoTackle: 1.12,
    aiPress: 1.04,
    aiIntercept: 1.04,
    manualTackle: 0.0,
    keeperCatch: 1.06,
    shotError: 0.94,
  },
};

export const PRESET_ORDER = ['authentic', 'competitive'];

export function getPreset(id) {
  return GAMEPLAY_PRESETS[id] ?? GAMEPLAY_PRESETS.authentic;
}
